import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';

export interface PanelUser {
	login: string;
	totpSecret: string | null;
	totpConfiguredAt: string | null;
	totpLastStep: number;
	recoveryCodes: string[];
	createdAt: string;
}

interface PanelUserRow {
	login: string;
	totp_secret: string | null;
	totp_configured_at: string | null;
	totp_last_step: number;
	recovery_codes: string;
	created_at: string;
}

function toPanelUser(row: PanelUserRow): PanelUser {
	return {
		login: row.login,
		totpSecret: row.totp_secret,
		totpConfiguredAt: row.totp_configured_at,
		totpLastStep: row.totp_last_step,
		recoveryCodes: JSON.parse(row.recovery_codes) as string[],
		createdAt: row.created_at,
	};
}

// Linux accounts allowed into the panel ("panelAccess" on the Users page) with their TOTP data.
@Injectable()
export class PanelUsersRepository {
	constructor(private readonly database: DatabaseService) {}

	find(login: string): PanelUser | null {
		const row = this.database.get<PanelUserRow>('SELECT * FROM panel_users WHERE login = ?', login);
		return row ? toPanelUser(row) : null;
	}

	logins(): string[] {
		return this.database.all<{ login: string }>('SELECT login FROM panel_users ORDER BY login').map((row) => row.login);
	}

	count(): number {
		return this.database.get<{ count: number }>('SELECT count(*) AS count FROM panel_users')?.count ?? 0;
	}

	grant(login: string) {
		this.database.run('INSERT OR IGNORE INTO panel_users (login, created_at) VALUES (?, ?)', login, new Date().toISOString());
	}

	// Never leaves the panel without anyone who can sign in.
	revoke(login: string): 'ok' | 'last' {
		return this.database.transaction(() => {
			if (this.count() <= 1 && this.find(login) !== null) {
				return 'last';
			}
			this.database.run('DELETE FROM panel_users WHERE login = ?', login);
			this.database.run('DELETE FROM sessions WHERE login = ?', login);
			return 'ok';
		});
	}

	setTotp(login: string, secret: string, recoveryCodeHashes: string[], step: number) {
		this.database.run(
			'UPDATE panel_users SET totp_secret = ?, totp_configured_at = ?, totp_last_step = ?, recovery_codes = ? WHERE login = ?',
			secret,
			new Date().toISOString(),
			step,
			JSON.stringify(recoveryCodeHashes),
			login,
		);
	}

	// Remembers the last accepted time step, so the same code can't be used twice.
	// Conditional on the old value, so two requests racing with one code can't both pass.
	useStep(login: string, previous: number, step: number): boolean {
		const result = this.database.run('UPDATE panel_users SET totp_last_step = ? WHERE login = ? AND totp_last_step = ?', step, login, previous);
		return result.changes === 1;
	}

	setRecoveryCodes(login: string, hashes: string[]) {
		this.database.run('UPDATE panel_users SET recovery_codes = ? WHERE login = ?', JSON.stringify(hashes), login);
	}
}
