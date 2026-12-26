import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { TerminalUsers } from 'swebpanel-shared';
import { forbidden, validationFailed } from '../common/api-exception.js';
import { LinuxAccounts } from '../system/linux-accounts.js';

const adminGroups = new Set(['sudo', 'admin', 'wheel']);
const noLoginShells = new Set(['/usr/sbin/nologin', '/sbin/nologin', '/bin/false', '/usr/bin/false', '']);
const ticketMs = 60_000;

// Who a terminal may be opened as. One's own account is always fine; another one (root
// included) only for a member of sudo/admin/wheel, after 2FA, through a one-minute ticket.
@Injectable()
export class TerminalAccess {
	private readonly tickets = new Map<string, { sessionId: string; as: string; expires: number }>();

	constructor(private readonly accounts: LinuxAccounts) {}

	async users(self: string): Promise<TerminalUsers> {
		const canSwitch = await this.isAdmin(self);
		const all = await this.accounts.list();
		const users = [];
		for (const account of all) {
			if (account.login === self || noLoginShells.has(account.shell)) {
				continue;
			}
			if (account.uid === 0 || await this.accounts.isHuman(account)) {
				users.push({ login: account.login, name: account.name, isAdmin: account.uid === 0 || await this.isAdmin(account.login) });
			}
		}
		return { self, canSwitch, users: canSwitch ? users : [] };
	}

	async issue(sessionId: string, self: string, as: string): Promise<string> {
		if (as !== self && !await this.isAdmin(self)) {
			throw forbidden('Відкрити термінал від імені іншого користувача може лише учасник групи sudo');
		}
		const account = await this.accounts.find(as);
		if (!account || noLoginShells.has(account.shell)) {
			throw validationFailed('У цього облікового запису немає оболонки для входу');
		}
		this.cleanup();
		const ticket = randomBytes(24).toString('base64url');
		this.tickets.set(ticket, { sessionId, as, expires: Date.now() + ticketMs });
		return ticket;
	}

	// Good for a minute, for the session that asked for it only (React may connect twice in development).
	redeem(ticket: string, sessionId: string): string | null {
		const entry = this.tickets.get(ticket);
		return entry && entry.sessionId === sessionId && entry.expires > Date.now() ? entry.as : null;
	}

	private async isAdmin(login: string): Promise<boolean> {
		const groups = await this.accounts.groupsOf(login).catch(() => []);
		return groups.some((group) => adminGroups.has(group));
	}

	private cleanup() {
		const now = Date.now();
		for (const [ticket, entry] of this.tickets) {
			if (entry.expires < now) {
				this.tickets.delete(ticket);
			}
		}
	}
}
