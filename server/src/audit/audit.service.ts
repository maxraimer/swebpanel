import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';

export interface AuditEntry {
	id: number;
	at: string;
	login: string;
	action: string;
	ok: boolean;
}

// Who did which privileged action and whether it worked (shown on the dashboard).
@Injectable()
export class AuditService {
	constructor(private readonly database: DatabaseService) {}

	record(login: string, action: string, ok: boolean, target = '') {
		this.database.run('INSERT INTO audit_log (at, login, action, target, ok) VALUES (?, ?, ?, ?, ?)', new Date().toISOString(), login, action, target, ok ? 1 : 0);
	}

	// Sign-ins are kept with their IP: "new IP" notices compare against them.
	recordSignIn(login: string, ip: string) {
		this.record(login, `Вхід у панель з ${ip}`, true, `ip:${ip}`);
	}

	hasSignedInFrom(login: string, ip: string): boolean {
		return this.database.get('SELECT 1 FROM audit_log WHERE login = ? AND target = ?', login, `ip:${ip}`) !== undefined;
	}

	recent(limit: number): AuditEntry[] {
		return this.database
			.all<{ id: number; at: string; login: string; action: string; ok: number }>('SELECT id, at, login, action, ok FROM audit_log ORDER BY id DESC LIMIT ?', limit)
			.map((row) => ({ ...row, ok: row.ok === 1 }));
	}
}
