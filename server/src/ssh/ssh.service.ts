import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Injectable } from '@nestjs/common';
import type { AddSshKeyRequest, ParsedSshKey, SshConfig, SshConfigInfo, SshKey } from 'swebpanel-shared';
import { conflict, forbidden, notFound, validationFailed } from '../common/api-exception.js';
import { readAuthorizedKeys, writeAuthorizedKeys } from '../system/authorized-keys.js';
import { CommandRunner } from '../system/command-runner.js';
import { LinuxAccounts } from '../system/linux-accounts.js';
import type { LinuxAccount } from '../system/linux-accounts.js';
import { Systemd } from '../system/systemd.js';
import { parseKeyLine } from './ssh-key.js';

const configDir = '/etc/ssh/sshd_config.d';
const panelConfig = join(configDir, '10-swebpanel.conf');
const defaults: SshConfig = { passwordAuthentication: true, pubkeyAuthentication: true, permitRootLogin: 'prohibit-password', port: 22 };

// "PasswordAuthentication no" lines → settings. sshd takes the first value it meets, and the
// drop-in directory is included before the rest of sshd_config, so files are read in that order.
function applyLines(config: SshConfig, text: string, seen: Set<string>) {
	for (const raw of text.split('\n')) {
		const line = raw.trim();
		if (line === '' || line.startsWith('#')) {
			continue;
		}
		const [key, value] = line.split(/\s+/, 2);
		const name = key.toLowerCase();
		if (name === 'match') {
			// Settings after "Match" apply only to some connections.
			return;
		}
		if (seen.has(name) || value === undefined) {
			continue;
		}
		seen.add(name);
		if (name === 'passwordauthentication') config.passwordAuthentication = value === 'yes';
		if (name === 'pubkeyauthentication') config.pubkeyAuthentication = value === 'yes';
		if (name === 'permitrootlogin' && (value === 'yes' || value === 'no' || value === 'prohibit-password')) config.permitRootLogin = value;
		if (name === 'permitrootlogin' && value === 'without-password') config.permitRootLogin = 'prohibit-password';
		if (name === 'port' && /^\d+$/.test(value)) config.port = Number(value);
	}
}

@Injectable()
export class SshService {
	constructor(
		private readonly accounts: LinuxAccounts,
		private readonly runner: CommandRunner,
		private readonly systemd: Systemd,
	) {}

	async listKeys(login: string): Promise<SshKey[]> {
		const account = await this.requireAccount(login);
		const lastUsed = await this.lastUses(login);
		return (await readAuthorizedKeys(account)).map(parseKeyLine).filter((key) => key !== null).map((key) => ({
			fingerprint: key.fingerprint,
			type: key.type,
			bits: key.bits,
			comment: key.comment,
			options: key.options,
			lastUsed: lastUsed.get(key.fingerprint),
			isWeak: key.isWeak,
		}));
	}

	parse(key: string): ParsedSshKey {
		const parsed = parseKeyLine(key);
		if (parsed === null) {
			throw validationFailed('Це не публічний SSH-ключ', { key: 'Це не схоже на публічний SSH-ключ (ssh-ed25519 AAAA… коментар)' });
		}
		const { fingerprint, type, bits, comment, isWeak } = parsed;
		return { fingerprint, type, bits, comment, isWeak };
	}

	async addKey(input: AddSshKeyRequest) {
		const account = await this.requireAccount(input.user);
		if (/(nologin|false)$/.test(account.shell)) {
			throw forbidden(`У ${input.user} немає оболонки (nologin): SSH-ключ нічого не дасть`);
		}
		const parsed = parseKeyLine(input.key);
		if (parsed === null) {
			throw validationFailed('Це не публічний SSH-ключ', { key: 'Це не схоже на публічний SSH-ключ' });
		}
		const lines = await readAuthorizedKeys(account);
		if (lines.some((line) => parseKeyLine(line)?.fingerprint === parsed.fingerprint)) {
			throw validationFailed('Ключ уже додано', { key: `Цей ключ уже є в ${input.user}` });
		}
		const options: string[] = [];
		const from = input.from.split(',').map((item) => item.trim()).filter(Boolean);
		if (from.length > 0) {
			options.push(`from="${from.join(',')}"`);
		}
		if (input.noForwarding) {
			options.push('no-port-forwarding', 'no-agent-forwarding', 'no-X11-forwarding');
		}
		if (input.expiresAt !== '') {
			options.push(`expiry-time="${input.expiresAt.replaceAll('-', '')}"`);
		}
		const comment = input.name || parsed.comment;
		const line = [options.join(','), parsed.keyType, parsed.blob, comment].filter(Boolean).join(' ');
		await writeAuthorizedKeys(account, [...lines, line]);
	}

	async removeKey(login: string, fingerprint: string) {
		const account = await this.requireAccount(login);
		const lines = await readAuthorizedKeys(account);
		const rest = lines.filter((line) => parseKeyLine(line)?.fingerprint !== fingerprint);
		if (rest.length === lines.length) {
			throw notFound('Ключ не знайдено: можливо, його вже видалили');
		}
		await writeAuthorizedKeys(account, rest);
	}

	async readConfig(): Promise<SshConfigInfo> {
		const config = { ...defaults };
		const seen = new Set<string>();
		const files = (await readdir(configDir).catch(() => [])).filter((name) => name.endsWith('.conf')).sort();
		for (const file of files) {
			applyLines(config, await readFile(join(configDir, file), 'utf8').catch(() => ''), seen);
		}
		applyLines(config, await readFile('/etc/ssh/sshd_config', 'utf8').catch(() => ''), seen);
		const { stderr } = await this.runner.run('sshd', ['-V'], { okExitCodes: [1] }).catch(() => ({ stderr: '' }));
		const version = /OpenSSH_([\w.]+)/.exec(stderr)?.[1];
		return { config, version: version ? `OpenSSH ${version}` : 'OpenSSH', file: panelConfig };
	}

	// Writes the panel's drop-in, checks the whole config with `sshd -t` and restarts sshd.
	// A config sshd refuses is rolled back, so SSH access is never lost to a typo.
	async writeConfig(config: SshConfig) {
		const previous = await readFile(panelConfig, 'utf8').catch(() => null);
		const text = [
			'# Managed by swebpanel (Налаштування SSH-сервера). Changes here are overwritten.',
			`Port ${config.port}`,
			`PasswordAuthentication ${config.passwordAuthentication ? 'yes' : 'no'}`,
			`KbdInteractiveAuthentication ${config.passwordAuthentication ? 'yes' : 'no'}`,
			`PubkeyAuthentication ${config.pubkeyAuthentication ? 'yes' : 'no'}`,
			`PermitRootLogin ${config.permitRootLogin}`,
			'',
		].join('\n');
		await writeFile(panelConfig, text, { mode: 0o644 });
		try {
			await this.runner.run('sshd', ['-t']);
		} catch (error) {
			await (previous === null ? writeFile(panelConfig, '') : writeFile(panelConfig, previous));
			throw conflict(`sshd не прийняв налаштування, їх відкочено: ${error instanceof Error ? error.message : ''}`);
		}
		// Ubuntu 24.04+ starts sshd from ssh.socket, which takes the port from the config through a generator.
		const [socket] = await this.systemd.show(['ssh.socket'], ['ActiveState']);
		if (socket?.ActiveState === 'active') {
			await this.systemd.action('daemon-reload');
			await this.systemd.action('restart', 'ssh.socket');
		} else {
			await this.systemd.action('restart', 'ssh.service');
		}
	}

	private async requireAccount(login: string): Promise<LinuxAccount> {
		const account = await this.accounts.find(login);
		if (account === null) {
			throw notFound(`Користувача ${login} не знайдено`);
		}
		return account;
	}

	// fingerprint → when sshd last accepted it for this user (journal, last 90 days).
	private async lastUses(login: string): Promise<Map<string, string>> {
		const result = new Map<string, string>();
		const output = await this.runner.run('journalctl', [
			'--no-pager',
			'--output=json',
			'--since=-90d',
			'--reverse',
			'--identifier=sshd',
			'--identifier=sshd-session',
			`--grep=^Accepted publickey for ${login} from`,
		], { okExitCodes: [1], timeoutMs: 15_000 }).catch(() => ({ stdout: '' }));
		for (const line of output.stdout.split('\n')) {
			if (line === '') {
				continue;
			}
			const entry = JSON.parse(line) as { MESSAGE?: string; __REALTIME_TIMESTAMP?: string };
			const fingerprint = /(SHA256:[A-Za-z0-9+/]+)/.exec(entry.MESSAGE ?? '')?.[1];
			if (fingerprint && !result.has(fingerprint) && entry.__REALTIME_TIMESTAMP) {
				result.set(fingerprint, new Date(Number(entry.__REALTIME_TIMESTAMP) / 1000).toISOString());
			}
		}
		return result;
	}
}
