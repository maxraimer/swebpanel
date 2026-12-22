import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';
import { hashToken } from './totp.js';

export type SessionState = 'totp' | 'totp-setup' | 'active';

export interface Session {
	id: string;
	login: string;
	state: SessionState;
	pendingSecret: string | null;
	createdAt: string;
	lastSeenAt: string;
	expiresAt: string;
	elevatedUntil: string | null;
	ip: string;
}

interface SessionRow {
	token_hash: string;
	login: string;
	state: SessionState;
	pending_secret: string | null;
	created_at: string;
	last_seen_at: string;
	expires_at: string;
	elevated_until: string | null;
	ip: string;
}

function toSession(row: SessionRow): Session {
	return {
		id: row.token_hash,
		login: row.login,
		state: row.state,
		pendingSecret: row.pending_secret,
		createdAt: row.created_at,
		lastSeenAt: row.last_seen_at,
		expiresAt: row.expires_at,
		elevatedUntil: row.elevated_until,
		ip: row.ip,
	};
}

// Sessions live in SQLite; the cookie holds a random token, the table only its SHA-256.
@Injectable()
export class SessionsRepository {
	constructor(private readonly database: DatabaseService) {}

	create(login: string, state: SessionState, ttlMs: number, ip: string, userAgent: string): { token: string; session: Session } {
		const token = randomBytes(32).toString('base64url');
		const now = new Date();
		const row: SessionRow = {
			token_hash: hashToken(token),
			login,
			state,
			pending_secret: null,
			created_at: now.toISOString(),
			last_seen_at: now.toISOString(),
			expires_at: new Date(now.getTime() + ttlMs).toISOString(),
			elevated_until: null,
			ip,
		};
		this.database.run(
			'INSERT INTO sessions (token_hash, login, state, created_at, last_seen_at, expires_at, ip, user_agent) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
			row.token_hash,
			login,
			state,
			row.created_at,
			row.last_seen_at,
			row.expires_at,
			ip,
			userAgent.slice(0, 200),
		);
		return { token, session: toSession(row) };
	}

	findByToken(token: string): Session | null {
		const row = this.database.get<SessionRow>('SELECT * FROM sessions WHERE token_hash = ?', hashToken(token));
		if (!row) {
			return null;
		}
		if (new Date(row.expires_at).getTime() <= Date.now()) {
			this.delete(row.token_hash);
			return null;
		}
		return toSession(row);
	}

	// Sliding expiry: every request moves the end of an idle session forward.
	touch(id: string, ttlMs: number) {
		const now = Date.now();
		this.database.run('UPDATE sessions SET last_seen_at = ?, expires_at = ? WHERE token_hash = ?', new Date(now).toISOString(), new Date(now + ttlMs).toISOString(), id);
	}

	update(id: string, fields: { state?: SessionState; pendingSecret?: string | null; elevatedUntil?: string | null }) {
		if (fields.state !== undefined) {
			this.database.run('UPDATE sessions SET state = ? WHERE token_hash = ?', fields.state, id);
		}
		if (fields.pendingSecret !== undefined) {
			this.database.run('UPDATE sessions SET pending_secret = ? WHERE token_hash = ?', fields.pendingSecret, id);
		}
		if (fields.elevatedUntil !== undefined) {
			this.database.run('UPDATE sessions SET elevated_until = ? WHERE token_hash = ?', fields.elevatedUntil, id);
		}
	}

	delete(id: string) {
		this.database.run('DELETE FROM sessions WHERE token_hash = ?', id);
	}

	exists(id: string): boolean {
		return this.database.get('SELECT 1 FROM sessions WHERE token_hash = ? AND expires_at > ?', id, new Date().toISOString()) !== undefined;
	}

	deleteForLogin(login: string) {
		this.database.run('DELETE FROM sessions WHERE login = ?', login);
	}

	deleteExpired() {
		this.database.run('DELETE FROM sessions WHERE expires_at <= ?', new Date().toISOString());
	}

	// Whether this login has signed in from this IP before (for "new IP" notifications).
	knownIp(login: string, ip: string, exceptId: string): boolean {
		return this.database.get('SELECT 1 FROM sessions WHERE login = ? AND ip = ? AND token_hash != ?', login, ip, exceptId) !== undefined;
	}
}
