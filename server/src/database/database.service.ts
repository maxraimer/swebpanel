import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { SQLInputValue } from 'node:sqlite';
import { Injectable } from '@nestjs/common';
import type { OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';
import { migrations } from './migrations.js';

export type Row = Record<string, SQLInputValue>;

// The panel's own state in one SQLite file (node:sqlite, no native dependencies).
// Linux itself stays the source of truth for users, services and the rest; this holds only
// what Linux has no place for: who may use the panel, TOTP secrets, sessions, settings, projects.
@Injectable()
export class DatabaseService implements OnModuleDestroy {
	readonly db: DatabaseSync;

	constructor(config: ConfigService<Env, true>) {
		const dataDir = config.get('DATA_DIR', { infer: true });
		const path = dataDir === ':memory:' ? ':memory:' : join(dataDir, 'panel.db');
		if (path !== ':memory:') {
			mkdirSync(dataDir, { recursive: true, mode: 0o700 });
		}
		this.db = new DatabaseSync(path);
		this.db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
		this.migrate();
	}

	private migrate() {
		const { user_version: version } = this.db.prepare('PRAGMA user_version').get() as { user_version: number };
		for (let index = version; index < migrations.length; index++) {
			this.transaction(() => {
				this.db.exec(migrations[index]);
				this.db.exec(`PRAGMA user_version = ${index + 1}`);
			});
		}
	}

	get<T>(sql: string, ...params: SQLInputValue[]): T | undefined {
		return this.db.prepare(sql).get(...params) as T | undefined;
	}

	all<T>(sql: string, ...params: SQLInputValue[]): T[] {
		return this.db.prepare(sql).all(...params) as T[];
	}

	run(sql: string, ...params: SQLInputValue[]) {
		return this.db.prepare(sql).run(...params);
	}

	transaction<T>(fn: () => T): T {
		this.db.exec('BEGIN IMMEDIATE');
		try {
			const result = fn();
			this.db.exec('COMMIT');
			return result;
		} catch (error) {
			this.db.exec('ROLLBACK');
			throw error;
		}
	}

	onModuleDestroy() {
		this.db.close();
	}
}
