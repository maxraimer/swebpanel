import { readFile } from 'node:fs/promises';
import { Injectable } from '@nestjs/common';
import { CommandRunner } from './command-runner.js';

export interface LinuxAccount {
	login: string;
	uid: number;
	gid: number;
	name: string;
	home: string;
	shell: string;
}

export const loginPattern = /^[a-z_][a-z0-9_-]{0,31}$/;

const noLoginShells = new Set(['/usr/sbin/nologin', '/sbin/nologin', '/bin/false', '/usr/bin/false', '']);

function parsePasswdLine(line: string): LinuxAccount | null {
	const parts = line.split(':');
	if (parts.length < 7) {
		return null;
	}
	const [login, , uid, gid, gecos, home, shell] = parts;
	return { login, uid: Number(uid), gid: Number(gid), name: gecos.split(',')[0] ?? '', home, shell };
}

// Reads Linux accounts through NSS (getent), so LDAP/sssd users count too.
@Injectable()
export class LinuxAccounts {
	private uidMin: number | null = null;

	constructor(private readonly runner: CommandRunner) {}

	async list(): Promise<LinuxAccount[]> {
		const { stdout } = await this.runner.run('getent', ['passwd']);
		return stdout.split('\n').map(parsePasswdLine).filter((account) => account !== null);
	}

	async find(login: string): Promise<LinuxAccount | null> {
		if (!loginPattern.test(login)) {
			return null;
		}
		// getent answers 2 when the key is not found.
		const { stdout, exitCode } = await this.runner.run('getent', ['passwd', login], { okExitCodes: [2] });
		return exitCode === 0 ? parsePasswdLine(stdout.trim()) : null;
	}

	async groupsOf(login: string): Promise<string[]> {
		const { stdout } = await this.runner.run('id', ['-Gn', login]);
		return stdout.trim().split(/\s+/).filter(Boolean);
	}

	// login → its group names (primary first), from one `getent group` call.
	async groupMap(accounts: LinuxAccount[]): Promise<Map<string, string[]>> {
		const { stdout } = await this.runner.run('getent', ['group']);
		const byGid = new Map<number, string>();
		const members = new Map<string, string[]>();
		for (const line of stdout.split('\n')) {
			const [name, , gid, list] = line.split(':');
			if (!name) {
				continue;
			}
			byGid.set(Number(gid), name);
			for (const member of (list ?? '').split(',').filter(Boolean)) {
				members.set(member, [...(members.get(member) ?? []), name]);
			}
		}
		const result = new Map<string, string[]>();
		for (const account of accounts) {
			const primary = byGid.get(account.gid);
			const secondary = (members.get(account.login) ?? []).filter((group) => group !== primary);
			result.set(account.login, primary === undefined ? secondary : [primary, ...secondary]);
		}
		return result;
	}

	// First UID of regular (human) accounts, from /etc/login.defs; 1000 on Ubuntu.
	async firstHumanUid(): Promise<number> {
		if (this.uidMin === null) {
			const defs = await readFile('/etc/login.defs', 'utf8').catch(() => '');
			const match = /^\s*UID_MIN\s+(\d+)/m.exec(defs);
			this.uidMin = match ? Number(match[1]) : 1000;
		}
		return this.uidMin;
	}

	// Whether the account may ever sign in to the panel: a human account with a real shell, never root.
	// Locked and expired passwords are refused by PAM itself.
	async isHuman(account: LinuxAccount): Promise<boolean> {
		return account.uid !== 0
			&& account.uid >= await this.firstHumanUid()
			&& account.uid !== 65534
			&& !noLoginShells.has(account.shell);
	}

	// login → "locked" | "active", read from /etc/shadow when the panel runs as root; null otherwise.
	async passwordStates(): Promise<Map<string, 'locked' | 'active'> | null> {
		const shadow = await readFile('/etc/shadow', 'utf8').catch(() => null);
		if (shadow === null) {
			return null;
		}
		const states = new Map<string, 'locked' | 'active'>();
		for (const line of shadow.split('\n')) {
			const [login, hash] = line.split(':');
			if (login && hash !== undefined) {
				states.set(login, hash.startsWith('!') || hash === '*' ? 'locked' : 'active');
			}
		}
		return states;
	}
}
