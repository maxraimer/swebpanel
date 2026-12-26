import { delay, http, HttpResponse } from 'msw';
import { createDatabaseRequestSchema } from 'swebpanel-shared';
import type { Database, DbServer, Preview } from 'swebpanel-shared';
import { apiError } from '../apiError';
import { readJson } from '../readJson';
import { requireElevation, requireSession } from './auth';

const databases: Database[] = [
	{ engine: 'postgres', name: 'example_prod', owner: 'example_prod', project: 'example-com', size: 2.1e9, tables: null, connections: 12, file: null },
	{ engine: 'postgres', name: 'example_api', owner: 'example_api', project: 'example-api', size: 840e6, tables: null, connections: 0, file: null },
	{ engine: 'postgres', name: 'grafana', owner: 'grafana', project: 'monitoring', size: 96e6, tables: null, connections: 4, file: null },
	{ engine: 'mysql', name: 'legacy_shop', owner: 'legacy_shop', project: null, size: 1.4e9, tables: 87, connections: 0, file: null },
	{ engine: 'mongo', name: 'crm', owner: 'crm', project: null, size: 52e6, tables: 14, connections: null, file: null },
	{ engine: 'sqlite', name: 'luckperms-sqlite.db', owner: 'minecraft', project: 'minecraft', size: 2.4e6, tables: null, connections: null, file: '/srv/minecraft/app/plugins/LuckPerms/luckperms-sqlite.db' },
	{ engine: 'sqlite', name: 'search.db', owner: 'docs', project: 'docs', size: 18e6, tables: null, connections: null, file: '/var/www/docs/data/search.db' },
];

const servers: DbServer[] = [
	{ engine: 'postgres', title: 'PostgreSQL', isInstalled: true, isRunning: true, version: '18.1', port: 5432, unit: 'postgresql.service', note: '' },
	{ engine: 'mysql', title: 'MariaDB', isInstalled: true, isRunning: true, version: '11.8.3', port: 3306, unit: 'mariadb.service', note: '' },
	{ engine: 'mongo', title: 'MongoDB', isInstalled: true, isRunning: true, version: '8.0.29', port: 27017, unit: 'mongod.service', note: '' },
];

const url = (engine: string, name: string, password: string) => (engine === 'mongo' ? `mongodb://${name}:${password}@127.0.0.1:27017/${name}?authSource=${name}` : engine === 'postgres' ? `postgresql://${name}:${password}@127.0.0.1:5432/${name}` : `mysql://${name}:${password}@127.0.0.1:3306/${name}`);

export const databasesHandlers = [
	http.get('/api/databases', async () => {
		await delay(400);
		const running = new Set(servers.filter((server) => server.isRunning).map((server) => server.engine));
		return requireSession() ?? HttpResponse.json({ databases: databases.filter((item) => item.engine === 'sqlite' || running.has(item.engine)), servers });
	}),
	http.post('/api/databases/preview', async ({ request }) => {
		const body = createDatabaseRequestSchema.safeParse(await readJson(request));
		if (!body.success) {
			return HttpResponse.json([]);
		}
		const { engine, name, project } = body.data;
		const preview: Preview = [{ title: { postgres: 'PostgreSQL', mysql: 'MySQL', mongo: 'MongoDB' }[engine], code: engine === 'mongo' ? `db.getSiblingDB("${name}").createUser({ user: "${name}", pwd: "••••••••", roles: [{ role: "dbOwner", db: "${name}" }] })` : engine === 'postgres' ? `CREATE ROLE "${name}" LOGIN PASSWORD '••••••••';\nCREATE DATABASE "${name}" OWNER "${name}";` : `CREATE DATABASE \`${name}\`;\nCREATE USER '${name}'@'localhost' IDENTIFIED BY '••••••••';\nGRANT ALL PRIVILEGES ON \`${name}\`.* TO '${name}'@'localhost';` }];
		if (project) {
			preview.push({ title: `DATABASE_URL у .env проекту ${project}`, code: url(engine, name, '••••••••') });
		}
		return HttpResponse.json(preview);
	}),
	http.post('/api/databases', async ({ request }) => {
		const raw = await readJson(request) as { name?: string } | null;
		const denied = requireElevation(`Створити базу ${raw?.name ?? ''}`);
		if (denied) {
			return denied;
		}
		const body = createDatabaseRequestSchema.safeParse(raw);
		if (!body.success) {
			return apiError(422, 'VALIDATION_FAILED', 'Перевірте введені дані');
		}
		const { engine, name, project } = body.data;
		if (databases.some((item) => item.engine === engine && item.name === name)) {
			return apiError(422, 'VALIDATION_FAILED', 'Така база вже є', { name: 'База з такою назвою вже існує' });
		}
		await delay(700);
		databases.push({ engine, name, owner: name, project: project || null, size: 7_500_000, tables: engine === 'mysql' ? 0 : null, connections: 0, file: null });
		const password = 'Xk29qLmV7tRb04ZsPw81NcHd';
		return HttpResponse.json({ connectionString: url(engine, name, password), password, envFile: project ? `/var/www/${project}/.env` : null });
	}),
	http.put('/api/databases/servers/:engine', async ({ params, request }) => {
		const server = servers.find((item) => item.engine === params.engine);
		const body = await readJson(request) as { isRunning?: boolean } | null;
		const denied = requireElevation(`${body?.isRunning ? 'Запустити' : 'Зупинити'} ${server?.title ?? ''}`);
		if (denied) {
			return denied;
		}
		await delay(600);
		if (server) {
			server.isRunning = body?.isRunning === true;
		}
		return new HttpResponse(null, { status: 204 });
	}),
	http.put('/api/databases/:engine/:name/project', async ({ params, request }) => {
		const body = await readJson(request) as { project?: string } | null;
		const item = databases.find((database) => database.engine === params.engine && database.name === params.name);
		if (!item) {
			return apiError(404, 'NOT_FOUND', 'Базу не знайдено');
		}
		item.project = body?.project || null;
		return new HttpResponse(null, { status: 204 });
	}),
	http.delete('/api/databases/:engine/:name', async ({ params }) => {
		const denied = requireElevation(`Видалити базу ${String(params.name)}`);
		if (denied) {
			return denied;
		}
		await delay(500);
		const index = databases.findIndex((item) => item.engine === params.engine && item.name === params.name);
		if (index !== -1) {
			databases.splice(index, 1);
		}
		return new HttpResponse(null, { status: 204 });
	}),
];
