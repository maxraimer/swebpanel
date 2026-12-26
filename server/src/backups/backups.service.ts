import type { ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync } from 'node:fs';
import { chmod, mkdir, readdir, rm, stat, statfs } from 'node:fs/promises';
import { join } from 'node:path';
import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Backup, BackupSchedule, Backups, CreateBackupRequest } from 'swebpanel-shared';
import { backupScheduleSchema } from 'swebpanel-shared';
import { conflict, notFound } from '../common/api-exception.js';
import type { Env } from '../config/env.js';
import { DatabaseService } from '../database/database.service.js';
import { DatabasesService } from '../databases/databases.service.js';
import { JobsService } from '../jobs/jobs.service.js';
import type { JobStep } from '../jobs/jobs.service.js';
import { NotifierService } from '../notifications/notifier.service.js';
import { CommandError, CommandRunner } from '../system/command-runner.js';

interface BackupRow {
	id: string;
	started_at: string;
	finished_at: string | null;
	size: number | null;
	includes_files: number;
	includes_databases: number;
	is_scheduled: number;
	state: 'running' | 'done' | 'failed';
	error: string | null;
}

const defaultSchedule: BackupSchedule = { isEnabled: false, time: '03:00', keepDays: 14, includeFiles: true, includeDatabases: true };

// What a copy holds, relative to /. Project trees, web server and certificates, panel's units.
const fileRoots = ['var/www', 'srv', 'etc/nginx', 'etc/letsencrypt', 'etc/php'];
// Rebuilt by a deploy, not worth the space.
const excludes = ['node_modules', '.cache', '.npm', 'steamapps/downloading'];
const dumpsFolder = 'swebpanel-dumps';
const tokenMs = 60_000;

// Ends when the process does; its stdout goes to a file (dumps can be bigger than memory).
function toFile(child: ChildProcess, path: string): Promise<void> {
	return new Promise((resolve, reject) => {
		const out = createWriteStream(path, { mode: 0o600 });
		let stderr = '';
		child.stdout?.pipe(out);
		child.stderr?.on('data', (chunk: Buffer) => {
			stderr = (stderr + chunk.toString()).slice(-2000);
		});
		child.on('error', reject);
		child.on('close', (code) => {
			out.close();
			if (code === 0) {
				resolve();
			} else {
				reject(new Error(stderr.trim() || `код виходу ${code}`));
			}
		});
	});
}

// The other way round: a file goes to the process's stdin. The dump is read by the panel (root),
// so the program can run as another user (postgres) that may not open the backup folder itself.
function fromFile(child: ChildProcess, path: string): Promise<void> {
	return new Promise((resolve, reject) => {
		let stderr = '';
		child.stderr?.on('data', (chunk: Buffer) => {
			stderr = (stderr + chunk.toString()).slice(-2000);
		});
		child.stdout?.resume();
		child.on('error', reject);
		child.on('close', (code) => {
			if (code === 0) {
				resolve();
			} else {
				reject(new Error(stderr.trim() || `код виходу ${code}`));
			}
		});
		if (child.stdin) {
			createReadStream(path).on('error', reject).pipe(child.stdin);
		}
	});
}

function idFor(date: Date): string {
	return date.toISOString().slice(0, 19).replace(/:/g, '-');
}

@Injectable()
export class BackupsService implements OnModuleInit, OnModuleDestroy {
	private readonly logger = new Logger(BackupsService.name);
	private readonly directory: string;
	private readonly jobIds = new Map<string, string>();
	private readonly tokens = new Map<string, { id: string; expires: number }>();
	private timer: NodeJS.Timeout | null = null;

	constructor(
		config: ConfigService<Env, true>,
		private readonly database: DatabaseService,
		private readonly databases: DatabasesService,
		private readonly jobs: JobsService,
		private readonly runner: CommandRunner,
		private readonly notifier: NotifierService,
	) {
		this.directory = config.get('BACKUP_DIR', { infer: true });
	}

	async onModuleInit() {
		await mkdir(this.directory, { recursive: true, mode: 0o700 }).catch((error: unknown) => this.logger.warn(`Тека копій ${this.directory} недоступна: ${String(error)}`));
		// Copies cut short by a restart.
		this.database.run('UPDATE backups SET state = \'failed\', error = ? WHERE state = \'running\'', 'Панель перезапустилася під час копіювання');
		this.timer = setInterval(() => void this.tick(), 60_000);
		this.timer.unref();
	}

	onModuleDestroy() {
		if (this.timer) {
			clearInterval(this.timer);
		}
	}

	async list(): Promise<Backups> {
		const rows = this.database.all<BackupRow>('SELECT * FROM backups ORDER BY started_at DESC');
		const disk = await statfs(this.directory).then((info) => ({ free: info.bavail * info.bsize, total: info.blocks * info.bsize }), () => null);
		const schedule = this.schedule();
		return {
			backups: rows.map((row) => this.toBackup(row)),
			schedule,
			nextRun: schedule.isEnabled ? this.nextRun(schedule).toISOString() : null,
			directory: this.directory,
			disk,
			paths: [...fileRoots.map((root) => `/${root}`), 'дампи PostgreSQL і MySQL', 'база панелі'],
		};
	}

	schedule(): BackupSchedule {
		const row = this.database.get<{ value: string }>('SELECT value FROM settings WHERE key = ?', 'backup-schedule');
		const parsed = backupScheduleSchema.safeParse({ ...defaultSchedule, ...(row ? JSON.parse(row.value) as object : {}) });
		return parsed.success ? parsed.data : defaultSchedule;
	}

	saveSchedule(schedule: BackupSchedule) {
		this.database.run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', 'backup-schedule', JSON.stringify(schedule));
	}

	start(request: CreateBackupRequest, isScheduled = false): string {
		if (this.database.get('SELECT id FROM backups WHERE state = \'running\'')) {
			throw conflict('Копія вже створюється: дочекайтеся її завершення');
		}
		const startedAt = new Date();
		const id = idFor(startedAt);
		const file = this.fileOf(id);
		const staging = join(this.directory, `.staging-${id}`);
		const dumps = join(staging, dumpsFolder);
		this.database.run(
			'INSERT INTO backups (id, started_at, includes_files, includes_databases, is_scheduled, state) VALUES (?, ?, ?, ?, ?, \'running\')',
			id,
			startedAt.toISOString(),
			Number(request.includeFiles),
			Number(request.includeDatabases),
			Number(isScheduled),
		);

		const steps: JobStep[] = [
			{
				title: 'Підготувати теку',
				run: async () => {
					await mkdir(dumps, { recursive: true, mode: 0o700 });
					await chmod(this.directory, 0o700);
				},
			},
			{
				title: 'Дамп PostgreSQL',
				skip: () => !request.includeDatabases,
				run: async () => {
					if (!await this.isRunning('postgres')) {
						return 'PostgreSQL не працює або не встановлено: пропущено';
					}
					await toFile(this.runner.spawn('runuser', ['-u', 'postgres', '--', 'pg_dumpall', '--clean', '--if-exists']), join(dumps, 'postgres.sql'));
				},
			},
			{
				title: 'Дамп MySQL',
				skip: () => !request.includeDatabases,
				run: async () => {
					if (!await this.isRunning('mysql')) {
						return 'MySQL не працює або не встановлено: пропущено';
					}
					await toFile(this.runner.spawn('mysqldump', ['--all-databases', '--single-transaction', '--routines', '--events', '--add-drop-database']), join(dumps, 'mysql.sql'));
				},
			},
			{
				title: 'База панелі',
				run: () => {
					this.database.run('VACUUM INTO ?', join(dumps, 'panel.db'));
					return Promise.resolve();
				},
			},
			{
				title: 'Архів',
				run: async () => {
					const roots = request.includeFiles ? fileRoots.filter((root) => existsSync(`/${root}`)) : [];
					const units = request.includeFiles ? (await readdir('/etc/systemd/system').catch(() => [])).filter((name) => name.startsWith('swebpanel-')).map((name) => `etc/systemd/system/${name}`) : [];
					const args = ['--create', '--gzip', '--file', file, '--ignore-failed-read', ...excludes.map((pattern) => `--exclude=${pattern}`), '-C', '/', ...roots, ...units, '-C', staging, dumpsFolder];
					// Large trees: no timeout; tar answers 1 when files changed while it read them.
					await this.runner.run('tar', args, { timeoutMs: 0, okExitCodes: [1] });
					await chmod(file, 0o600);
					return roots.length > 0 ? `Теки: ${roots.map((root) => `/${root}`).join(', ')}` : undefined;
				},
			},
			{
				title: 'Прибрати старі копії',
				run: () => this.prune(),
			},
		];

		const jobId = this.jobs.start(steps, {
			title: 'Резервна копія',
			link: '/backups',
			rollback: async () => {
				await rm(file, { force: true });
				await rm(staging, { recursive: true, force: true });
				const job = this.jobs.get(jobId);
				const failed = job.steps.find((step) => step.state === 'failed');
				this.database.run('UPDATE backups SET state = \'failed\', finished_at = ?, error = ? WHERE id = ?', new Date().toISOString(), failed ? `${failed.title}: ${failed.output}` : null, id);
				await this.notifier.notify({ event: 'backup-failed', title: 'Резервна копія не вдалася', message: failed ? `${failed.title}: ${failed.output}` : '' }).catch(() => undefined);
			},
			onDone: () => {
				void (async () => {
					await rm(staging, { recursive: true, force: true });
					const size = await stat(file).then((info) => info.size, () => null);
					this.database.run('UPDATE backups SET state = \'done\', finished_at = ?, size = ? WHERE id = ?', new Date().toISOString(), size, id);
				})();
			},
		});
		this.jobIds.set(id, jobId);
		return jobId;
	}

	restore(id: string): string {
		const row = this.row(id);
		if (row.state !== 'done') {
			throw conflict('Відновити можна лише успішну копію');
		}
		const file = this.fileOf(id);
		const staging = join(this.directory, `.restore-${id}`);
		const steps: JobStep[] = [
			{
				title: 'Файли',
				skip: () => row.includes_files === 0,
				// Back to where they were; the dumps folder goes to a separate place.
				run: () => this.runner.run('tar', ['--extract', '--gzip', '--file', file, '--same-owner', '--same-permissions', `--exclude=${dumpsFolder}`, '-C', '/'], { timeoutMs: 0 }).then(() => undefined),
			},
			{
				title: 'Розпакувати дампи',
				skip: () => row.includes_databases === 0,
				run: async () => {
					await mkdir(staging, { recursive: true, mode: 0o700 });
					await this.runner.run('tar', ['--extract', '--gzip', '--file', file, '-C', staging, dumpsFolder], { timeoutMs: 0 });
				},
			},
			{
				title: 'PostgreSQL',
				skip: () => row.includes_databases === 0 || !existsSync(join(staging, dumpsFolder, 'postgres.sql')),
				// The dump drops and recreates databases (pg_dumpall --clean); "role already exists" and the
				// like are expected and don't stop psql.
				run: () => fromFile(this.runner.spawnWithInput('runuser', ['-u', 'postgres', '--', 'psql', '-X', '-q', '-d', 'postgres']), join(staging, dumpsFolder, 'postgres.sql')),
			},
			{
				title: 'MySQL',
				skip: () => row.includes_databases === 0 || !existsSync(join(staging, dumpsFolder, 'mysql.sql')),
				run: () => fromFile(this.runner.spawnWithInput('mysql', []), join(staging, dumpsFolder, 'mysql.sql')),
			},
			{
				title: 'Перезавантажити nginx',
				skip: () => row.includes_files === 0 || !this.runner.isInstalled('nginx'),
				run: async () => {
					await this.runner.run('nginx', ['-t']);
					await this.runner.run('systemctl', ['reload', 'nginx']);
					await this.runner.run('systemctl', ['daemon-reload']);
				},
			},
		];
		const cleanup = () => rm(staging, { recursive: true, force: true });
		return this.jobs.start(steps, { title: `Відновлення копії ${id}`, link: '/backups', rollback: cleanup, onDone: () => void cleanup() });
	}

	async remove(id: string) {
		const row = this.row(id);
		if (row.state === 'running') {
			throw conflict('Копія ще створюється');
		}
		await rm(this.fileOf(id), { force: true });
		this.database.run('DELETE FROM backups WHERE id = ?', id);
	}

	// A short-lived link: the download itself is a plain GET the browser makes.
	downloadToken(id: string): string {
		const row = this.row(id);
		if (row.state !== 'done') {
			throw conflict('Копія ще не готова');
		}
		const token = randomBytes(24).toString('base64url');
		this.tokens.set(token, { id, expires: Date.now() + tokenMs });
		return `/api/backups/${id}/download?token=${token}`;
	}

	fileForToken(id: string, token: string): string {
		const entry = this.tokens.get(token);
		this.tokens.delete(token);
		if (!entry || entry.id !== id || entry.expires < Date.now()) {
			throw notFound('Посилання застаріло: натисніть «Завантажити» ще раз');
		}
		return this.fileOf(id);
	}

	private fileOf(id: string): string {
		return join(this.directory, `swebpanel-${id}.tar.gz`);
	}

	private row(id: string): BackupRow {
		const row = this.database.get<BackupRow>('SELECT * FROM backups WHERE id = ?', id);
		if (!row) {
			throw notFound('Копію не знайдено');
		}
		return row;
	}

	private toBackup(row: BackupRow): Backup {
		const jobId = this.jobIds.get(row.id) ?? null;
		return {
			id: row.id,
			startedAt: row.started_at,
			duration: row.finished_at && row.state === 'done' ? Math.round((Date.parse(row.finished_at) - Date.parse(row.started_at)) / 1000) : null,
			size: row.size,
			includesFiles: row.includes_files === 1,
			includesDatabases: row.includes_databases === 1,
			isScheduled: row.is_scheduled === 1,
			state: row.state,
			error: row.error,
			jobId: jobId && this.jobExists(jobId) ? jobId : null,
		};
	}

	private jobExists(id: string): boolean {
		try {
			this.jobs.get(id);
			return true;
		} catch {
			return false;
		}
	}

	private async isRunning(engine: 'postgres' | 'mysql'): Promise<boolean> {
		const servers = await this.databases.servers().catch(() => []);
		return servers.some((server) => server.engine === engine && server.isRunning);
	}

	// Older than keepDays goes, but the newest good copy always stays.
	private async prune(): Promise<string | undefined> {
		const keepDays = this.schedule().keepDays;
		const border = new Date(Date.now() - keepDays * 86_400_000).toISOString();
		const newest = this.database.get<{ id: string }>('SELECT id FROM backups WHERE state = \'done\' ORDER BY started_at DESC LIMIT 1');
		const old = this.database.all<{ id: string }>('SELECT id FROM backups WHERE started_at < ? AND state != \'running\'', border).filter((row) => row.id !== newest?.id);
		for (const { id } of old) {
			await rm(this.fileOf(id), { force: true });
			this.database.run('DELETE FROM backups WHERE id = ?', id);
		}
		return old.length > 0 ? `Видалено старих копій: ${old.length}` : undefined;
	}

	// Today's time if it is still ahead, otherwise tomorrow's (server's local time).
	private nextRun(schedule: BackupSchedule, now = new Date()): Date {
		const [hours, minutes] = schedule.time.split(':').map(Number);
		const next = new Date(now);
		next.setHours(hours, minutes, 0, 0);
		if (next <= now || this.ranToday(now)) {
			next.setDate(next.getDate() + 1);
		}
		return next;
	}

	private ranToday(now: Date): boolean {
		const midnight = new Date(now);
		midnight.setHours(0, 0, 0, 0);
		return this.database.get('SELECT id FROM backups WHERE is_scheduled = 1 AND started_at >= ?', midnight.toISOString()) !== undefined;
	}

	private tick() {
		const schedule = this.schedule();
		if (!schedule.isEnabled) {
			return;
		}
		const now = new Date();
		const [hours, minutes] = schedule.time.split(':').map(Number);
		const isDue = now.getHours() > hours || (now.getHours() === hours && now.getMinutes() >= minutes);
		if (!isDue || this.ranToday(now)) {
			return;
		}
		try {
			this.start({ includeFiles: schedule.includeFiles, includeDatabases: schedule.includeDatabases }, true);
		} catch (error) {
			this.logger.warn(`Копія за розкладом не почалася: ${error instanceof CommandError || error instanceof Error ? error.message : String(error)}`);
		}
	}
}
