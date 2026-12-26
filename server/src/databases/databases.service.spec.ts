import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';
import { DatabasesService } from './databases.service.js';

const header = Buffer.concat([Buffer.from('SQLite format 3\0', 'latin1'), Buffer.alloc(84)]);

function service(roots: string[]) {
	const config = { get: (key: string) => (key === 'SQLITE_ROOTS' ? roots : undefined) } as unknown as ConfigService<Env, true>;
	const database = { all: () => [] };
	const accounts = { list: () => Promise.resolve([]) };
	return new DatabasesService({} as never, {} as never, database as never, accounts as never, config);
}

describe('DatabasesService SQLite search', () => {
	let root: string;

	beforeEach(async () => {
		root = await mkdtemp(join(tmpdir(), 'swebpanel-sqlite-'));
		await mkdir(join(root, 'app', 'data'), { recursive: true });
		await writeFile(join(root, 'app', 'data', 'app.db'), header);
		await writeFile(join(root, 'app', 'notes.db'), 'not a sqlite file');
	});

	afterEach(() => rm(root, { recursive: true, force: true }));

	it('finds SQLite files in the folders from SQLITE_ROOTS and skips other .db files', async () => {
		const found = await (service([root]) as unknown as { listSqlite(): Promise<{ name: string; file: string }[]> }).listSqlite();
		expect(found.map((item) => item.file)).toEqual([join(root, 'app', 'data', 'app.db')]);
	});

	it('does not look outside the default folders without SQLITE_ROOTS', async () => {
		const found = await (service([]) as unknown as { listSqlite(): Promise<{ file: string }[]> }).listSqlite();
		expect(found.some((item) => item.file.startsWith(root))).toBe(false);
	});
});

describe('DatabasesService.setProject', () => {
	function withProjects(runs: unknown[][] = []) {
		const database = {
			all: (sql: string) => (sql.includes('FROM projects') ? [{ name: 'crm-back', data: '{}', created_at: '' }] : []),
			run: (...args: unknown[]) => runs.push(args),
		};
		// One MySQL database, "shop": the row listMysql reads (name, size, tables, connections).
		const runner = { run: () => Promise.resolve({ stdout: 'shop\t1000\t3\t0\n' }) };
		const config = { get: () => [] } as unknown as ConfigService<Env, true>;
		return new DatabasesService(runner as never, {} as never, database as never, { list: () => Promise.resolve([]) } as never, config);
	}

	it('links an existing database to a project and unlinks it with an empty name', async () => {
		const runs: unknown[][] = [];
		await withProjects(runs).setProject('mysql', 'shop', 'crm-back');
		await withProjects(runs).setProject('mysql', 'shop', '');
		expect(runs.map((args) => args.slice(1, 4))).toEqual([['mysql', 'shop', 'crm-back'], ['mysql', 'shop', null]]);
	});

	it('refuses an unknown project and an unknown database', async () => {
		await expect(withProjects().setProject('mysql', 'shop', 'nope')).rejects.toThrow();
		await expect(withProjects().setProject('mysql', 'ghost', 'crm-back')).rejects.toThrow();
	});
});
