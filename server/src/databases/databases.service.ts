import type { ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { chown, mkdtemp, open, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CreateDatabaseRequest, CreatedDatabase, Database, Databases, DbEngine, DbServer, Preview } from 'swebpanel-shared';
import { dbNameSchema } from 'swebpanel-shared';
import { conflict, notFound, validationFailed } from '../common/api-exception.js';
import type { Env } from '../config/env.js';
import { DatabaseService } from '../database/database.service.js';
import { readProject, readProjects } from '../projects/project-record.js';
import { CommandRunner } from '../system/command-runner.js';
import { LinuxAccounts } from '../system/linux-accounts.js';
import { Systemd } from '../system/systemd.js';
import { MongoAdmin } from './mongo-admin.js';

const systemDatabases = new Set(['information_schema', 'mysql', 'performance_schema', 'sys', 'postgres', 'admin', 'config', 'local']);
const defaultSqliteRoots = ['/var/www', '/srv'];
const engineTitles: Record<DbEngine, string> = { postgres: 'PostgreSQL', mysql: 'MySQL', mongo: 'MongoDB' };
const sqliteExtensions = /\.(db|sqlite|sqlite3)$/;
const installHints: Record<DbEngine, string> = { postgres: 'apt install postgresql', mysql: 'apt install mariadb-server', mongo: 'apt install mongodb-org' };

// Letters and digits only: the password goes inside a SQL string literal.
function generatePassword(): string {
	return randomBytes(24).toString('base64').replace(/[^A-Za-z0-9]/g, '').slice(0, 24);
}

function checkName(name: string): string {
	if (!dbNameSchema.safeParse(name).success) {
		throw notFound('Невірна назва бази');
	}
	return name;
}

function rows(output: string): string[][] {
	return output.split('\n').filter(Boolean).map((line) => line.split('\t'));
}

@Injectable()
export class DatabasesService {
	private readonly mongo: MongoAdmin;
	private readonly sqliteRoots: string[];

	constructor(
		private readonly runner: CommandRunner,
		private readonly systemd: Systemd,
		private readonly database: DatabaseService,
		private readonly accounts: LinuxAccounts,
		config: ConfigService<Env, true>,
	) {
		this.mongo = new MongoAdmin(config.get('MONGO_URI', { infer: true }));
		this.sqliteRoots = [...new Set([...defaultSqliteRoots, ...config.get('SQLITE_ROOTS', { infer: true })])];
	}

	async list(): Promise<Databases> {
		const servers = await this.servers();
		const projects = new Map(this.database.all<{ engine: string; name: string; project: string | null }>('SELECT engine, name, project FROM databases').map((row) => [`${row.engine}/${row.name}`, row.project]));
		const lists = await Promise.all(servers.filter((server) => server.isRunning && server.note === '').map((server) => this.listEngine(server.engine).catch(() => [])));
		const databases = lists.flat().map((item) => ({ ...item, project: projects.get(`${item.engine}/${item.name}`) ?? null }));
		return { databases: [...databases, ...await this.listSqlite()], servers };
	}

	preview(request: CreateDatabaseRequest): Preview {
		const password = '••••••••';
		const steps: Preview = [{ title: engineTitles[request.engine], code: this.createSql(request.engine, request.name, password).join('\n') }];
		if (request.project) {
			steps.push({ title: `DATABASE_URL у .env проекту ${request.project}`, code: `${this.connectionString(request.engine, request.name, password)}\n# сервіс проекту перезапуститься` });
		}
		return steps;
	}

	async create(request: CreateDatabaseRequest): Promise<CreatedDatabase> {
		const server = (await this.servers()).find((item) => item.engine === request.engine);
		if (!server?.isInstalled) {
			throw validationFailed(`${engineTitles[request.engine]} не встановлено: ${installHints[request.engine]}`);
		}
		if (!server.isRunning) {
			throw validationFailed(`${server.title} зупинено: запустіть його праворуч`);
		}
		if (server.note !== '') {
			throw validationFailed(server.note);
		}
		const project = request.project ? readProject(this.database, request.project) : null;
		if (request.project && !project) {
			throw validationFailed('Проект не знайдено', { project: 'Проект не знайдено' });
		}
		const existing = await this.listEngine(request.engine);
		if (existing.some((item) => item.name === request.name)) {
			throw validationFailed('Така база вже є', { name: 'База з такою назвою вже існує' });
		}
		const password = generatePassword();
		if (request.engine === 'mongo') {
			await this.mongo.create(request.name, password);
		} else {
			for (const sql of this.createSql(request.engine, request.name, password)) {
				await this.query(request.engine, sql);
			}
		}
		this.database.run('INSERT OR REPLACE INTO databases (engine, name, project, created_at) VALUES (?, ?, ?, ?)', request.engine, request.name, request.project || null, new Date().toISOString());
		const connectionString = this.connectionString(request.engine, request.name, password);
		let envFile: string | null = null;
		if (project) {
			envFile = join(project.directory, '.env');
			await this.setEnv(envFile, project.user, 'DATABASE_URL', connectionString);
			if (project.unit) {
				await this.systemd.action('restart', project.unit).catch(() => undefined);
			}
		}
		return { connectionString, password, envFile };
	}

	// For databases that existed before the panel (it only learns of a project when it creates the database itself).
	async setProject(engine: DbEngine, name: string, project: string) {
		checkName(name);
		if (project !== '' && !readProject(this.database, project)) {
			throw validationFailed('Проект не знайдено', { project: 'Проект не знайдено' });
		}
		if (!(await this.listEngine(engine).catch(() => [])).some((item) => item.name === name)) {
			throw notFound('Базу не знайдено');
		}
		this.database.run('INSERT INTO databases (engine, name, project, created_at) VALUES (?, ?, ?, ?) ON CONFLICT (engine, name) DO UPDATE SET project = excluded.project', engine, name, project || null, new Date().toISOString());
	}

	async remove(engine: DbEngine, name: string) {
		checkName(name);
		if (systemDatabases.has(name)) {
			throw conflict('Системну базу видаляти не можна');
		}
		if (engine === 'mongo') {
			await this.mongo.remove(name);
		} else if (engine === 'postgres') {
			await this.query(engine, `DROP DATABASE "${name}" WITH (FORCE);`);
			await this.query(engine, `DROP ROLE IF EXISTS "${name}";`).catch(() => undefined);
		} else {
			await this.query(engine, `DROP DATABASE \`${name}\`;`);
			await this.query(engine, `DROP USER IF EXISTS '${name}'@'localhost';`).catch(() => undefined);
		}
		this.database.run('DELETE FROM databases WHERE engine = ? AND name = ?', engine, name);
	}

	// A process writing the dump to stdout; the controller streams it to the browser.
	async dump(engine: DbEngine, name: string): Promise<{ child: ChildProcess; extension: string; type: string }> {
		checkName(name);
		if (engine === 'mongo') {
			return { child: await this.mongoDump(name), extension: 'archive.gz', type: 'application/gzip' };
		}
		const child = engine === 'postgres'
			? this.runner.spawn('runuser', ['-u', 'postgres', '--', 'pg_dump', '--no-owner', '--', name])
			: this.runner.spawn('mysqldump', ['--single-transaction', '--routines', '--', name]);
		return { child, extension: 'sql', type: 'application/sql' };
	}

	async sqliteFile(file: string): Promise<string> {
		const known = await this.listSqlite();
		if (!known.some((item) => item.file === file)) {
			throw notFound('Файл бази не знайдено');
		}
		return file;
	}

	async setServerRunning(engine: DbEngine, isRunning: boolean) {
		const server = (await this.servers()).find((item) => item.engine === engine);
		if (!server?.isInstalled) {
			throw notFound('СУБД не встановлено');
		}
		await this.systemd.action(isRunning ? 'start' : 'stop', server.unit);
	}

	async servers(): Promise<DbServer[]> {
		const units = await this.systemd.show(['postgresql.service', 'mariadb.service', 'mysql.service', 'mongod.service'], ['LoadState', 'ActiveState']);
		const state = (unit: string) => units.find((item) => item.Id === unit);
		const mysqlUnit = state('mariadb.service')?.LoadState === 'loaded' ? 'mariadb.service' : 'mysql.service';
		const postgres = state('postgresql.service');
		const mysql = state(mysqlUnit);
		const mongo = state('mongod.service');
		const postgresRunning = postgres?.ActiveState === 'active';
		const mysqlRunning = mysql?.ActiveState === 'active';
		const mongoRunning = mongo?.ActiveState === 'active';
		const mongoInstalled = mongo?.LoadState === 'loaded';
		return [
			{
				engine: 'postgres',
				title: 'PostgreSQL',
				isInstalled: postgres?.LoadState === 'loaded' && this.runner.isInstalled('psql'),
				isRunning: postgresRunning,
				version: postgresRunning ? await this.query('postgres', 'SHOW server_version;').then((out) => out.trim().split(' ')[0], () => '') : '',
				port: 5432,
				unit: 'postgresql.service',
				note: '',
			},
			{
				engine: 'mysql',
				title: mysqlUnit === 'mariadb.service' ? 'MariaDB' : 'MySQL',
				isInstalled: mysql?.LoadState === 'loaded' && this.runner.isInstalled('mysql'),
				isRunning: mysqlRunning,
				version: mysqlRunning ? await this.query('mysql', 'SELECT VERSION();').then((out) => out.trim().split('-')[0], () => '') : '',
				port: 3306,
				unit: mysqlUnit,
				note: '',
			},
			{
				engine: 'mongo',
				title: 'MongoDB',
				isInstalled: mongoInstalled,
				isRunning: mongoRunning,
				version: mongoRunning && this.mongo.isConfigured ? await this.mongo.version().catch(() => '') : '',
				port: 27017,
				unit: 'mongod.service',
				note: mongoInstalled && !this.mongo.isConfigured ? 'Вкажіть MONGO_URI (користувач із правами адміністратора) у /etc/swebpanel/swebpanel.env і перезапустіть панель' : '',
			},
		];
	}

	private createSql(engine: DbEngine, name: string, password: string): string[] {
		checkName(name);
		if (engine === 'mongo') {
			return [`db.getSiblingDB("${name}").createUser({ user: "${name}", pwd: "${password}", roles: [{ role: "dbOwner", db: "${name}" }] })`];
		}
		return engine === 'postgres'
			? [`CREATE ROLE "${name}" LOGIN PASSWORD '${password}';`, `CREATE DATABASE "${name}" OWNER "${name}";`]
			: [`CREATE DATABASE \`${name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`, `CREATE USER '${name}'@'localhost' IDENTIFIED BY '${password}';`, `GRANT ALL PRIVILEGES ON \`${name}\`.* TO '${name}'@'localhost';`];
	}

	private connectionString(engine: DbEngine, name: string, password: string): string {
		if (engine === 'mongo') {
			return `mongodb://${name}:${password}@127.0.0.1:27017/${name}?authSource=${name}`;
		}
		return engine === 'postgres' ? `postgresql://${name}:${password}@127.0.0.1:5432/${name}` : `mysql://${name}:${password}@127.0.0.1:3306/${name}`;
	}

	// SQL built here from checked names and generated passwords, run as the server's admin
	// (postgres over its socket, root over MySQL's unix-socket auth). No shell anywhere.
	private async query(engine: 'postgres' | 'mysql', sql: string): Promise<string> {
		const { stdout } = engine === 'postgres'
			? await this.runner.run('runuser', ['-u', 'postgres', '--', 'psql', '-X', '-q', '-A', '-t', '-F', '\t', '-v', 'ON_ERROR_STOP=1', '-c', sql])
			: await this.runner.run('mysql', ['--batch', '--skip-column-names', '-e', sql]);
		return stdout;
	}

	private async listEngine(engine: DbEngine): Promise<Omit<Database, 'project'>[]> {
		if (engine === 'mongo') {
			return this.listMongo();
		}
		return engine === 'postgres' ? this.listPostgres() : this.listMysql();
	}

	// A database made here has no data yet, and MongoDB doesn't list empty databases: the ones the panel created still show up.
	private async listMongo(): Promise<Omit<Database, 'project'>[]> {
		const found = await this.mongo.list();
		const created = this.database.all<{ name: string }>('SELECT name FROM databases WHERE engine = ?', 'mongo').filter((row) => !found.some((item) => item.name === row.name));
		return [...found, ...created.map((row) => ({ engine: 'mongo' as const, name: row.name, owner: row.name, size: 0, tables: 0, connections: null, file: null }))]
			.filter((item) => !systemDatabases.has(item.name));
	}

	private async mongoDump(name: string): Promise<ChildProcess> {
		if (!this.mongo.isConfigured) {
			throw validationFailed('Вкажіть MONGO_URI у налаштуваннях панелі');
		}
		if (!this.runner.isInstalled('mongodump')) {
			throw validationFailed('Немає mongodump: apt install mongodb-database-tools');
		}
		// The admin password goes through a 0600 file in a private folder, not through the arguments.
		const directory = await mkdtemp(join(tmpdir(), 'swebpanel-dump-'));
		const config = join(directory, 'mongodump.yml');
		await writeFile(config, `uri: ${JSON.stringify(this.mongo.dumpUri)}\n`, { mode: 0o600 });
		const child = this.runner.spawn('mongodump', ['--archive', '--gzip', `--config=${config}`, `--db=${name}`]);
		child.on('close', () => void rm(directory, { recursive: true, force: true }));
		return child;
	}

	private async listPostgres(): Promise<Omit<Database, 'project'>[]> {
		const sql = 'SELECT d.datname, pg_get_userbyid(d.datdba), pg_database_size(d.datname), (SELECT count(*) FROM pg_stat_activity a WHERE a.datname = d.datname) FROM pg_database d WHERE NOT d.datistemplate ORDER BY 1;';
		return rows(await this.query('postgres', sql))
			.filter(([name]) => !systemDatabases.has(name))
			.map(([name, owner, size, connections]) => ({ engine: 'postgres', name, owner, size: Number(size), tables: null, connections: Number(connections), file: null }));
	}

	private async listMysql(): Promise<Omit<Database, 'project'>[]> {
		const sql = 'SELECT s.SCHEMA_NAME, COALESCE(SUM(t.DATA_LENGTH + t.INDEX_LENGTH), 0), COUNT(t.TABLE_NAME), (SELECT COUNT(*) FROM information_schema.PROCESSLIST p WHERE p.DB = s.SCHEMA_NAME) FROM information_schema.SCHEMATA s LEFT JOIN information_schema.TABLES t ON t.TABLE_SCHEMA = s.SCHEMA_NAME GROUP BY s.SCHEMA_NAME ORDER BY 1;';
		return rows(await this.query('mysql', sql))
			.filter(([name]) => !systemDatabases.has(name))
			.map(([name, size, tables, connections]) => ({ engine: 'mysql', name, owner: name, size: Number(size), tables: Number(tables), connections: Number(connections), file: null }));
	}

	// SQLite files inside project directories and SQLITE_ROOTS (up to 5 levels, at most 200).
	private async listSqlite(): Promise<Database[]> {
		const found: string[] = [];
		const walk = async (dir: string, depth: number) => {
			if (depth > 5 || found.length >= 200) {
				return;
			}
			const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
			for (const entry of entries) {
				const path = join(dir, entry.name);
				if (entry.isDirectory() && entry.name !== 'node_modules' && !entry.name.startsWith('.')) {
					await walk(path, depth + 1);
				} else if (entry.isFile() && sqliteExtensions.test(entry.name)) {
					found.push(path);
				}
			}
		};
		for (const root of this.sqliteRoots) {
			await walk(root, 0);
		}
		const projects = readProjects(this.database);
		const accounts = new Map((await this.accounts.list()).map((account) => [account.uid, account.login]));
		const result: Database[] = [];
		for (const file of found) {
			const header = Buffer.alloc(16);
			const handle = await open(file, 'r').catch(() => null);
			if (!handle) {
				continue;
			}
			await handle.read(header, 0, 16, 0).finally(() => handle.close());
			if (header.toString('latin1') !== 'SQLite format 3\0') {
				continue;
			}
			const info = await stat(file);
			result.push({
				engine: 'sqlite',
				name: file.split('/').at(-1)!,
				owner: accounts.get(info.uid) ?? String(info.uid),
				project: projects.find((project) => file.startsWith(`${project.directory}/`))?.name ?? null,
				size: info.size,
				tables: null,
				connections: null,
				file,
			});
		}
		return result;
	}

	// KEY=value in a project's .env, replacing an earlier value; readable by the project's user only.
	private async setEnv(file: string, user: string, key: string, value: string) {
		const current = await readFile(file, 'utf8').catch(() => '');
		const lines = current.split('\n').filter((line) => line !== '' && !line.startsWith(`${key}=`));
		lines.push(`${key}=${value}`);
		await writeFile(file, `${lines.join('\n')}\n`, { mode: 0o600 });
		const account = await this.accounts.find(user);
		if (account) {
			await chown(file, account.uid, account.gid);
		}
	}
}
