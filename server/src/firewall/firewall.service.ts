import { readFile } from 'node:fs/promises';
import { Injectable } from '@nestjs/common';
import type { Banned, FirewallRule, FirewallRuleRequest, FirewallStatus, PortEntry, PortRange, Ports } from 'swebpanel-shared';
import { ApiException, conflict, notFound } from '../common/api-exception.js';
import { commandLine } from '../common/plan.js';
import { DatabaseService } from '../database/database.service.js';
import { CommandError, CommandRunner } from '../system/command-runner.js';
import { listListeningSockets } from '../system/listening.js';
import { LinuxAccounts } from '../system/linux-accounts.js';
import { coversPort, mergeFamilies, parseUserRules, ruleArgs, ruleId } from './ufw-rules.js';
import type { UfwRule } from './ufw-rules.js';

export const portRanges = [
	{ title: 'Ігрові сервери', from: 27000, to: 27099 },
	{ title: 'Веб-застосунки', from: 4000, to: 4999 },
	{ title: 'Внутрішні сервіси', from: 3000, to: 3999 },
];

type RuleSpec = Omit<FirewallRuleRequest, 'project' | 'isEnabled'>;

function readConfigValue(text: string, key: string): string | undefined {
	return new RegExp(`^${key}="?([^"\\n]*)"?`, 'm').exec(text)?.[1];
}

function policyLabel(policy: string | undefined): string {
	return policy === 'ACCEPT' ? 'allow' : policy === 'REJECT' ? 'reject' : 'deny';
}

function isLocalAddress(address: string): boolean {
	return address.startsWith('127.') || address === '::1';
}

@Injectable()
export class FirewallService {
	constructor(
		private readonly runner: CommandRunner,
		private readonly database: DatabaseService,
		private readonly accounts: LinuxAccounts,
	) {}

	async status(): Promise<FirewallStatus> {
		const isInstalled = this.runner.isInstalled('ufw');
		const [conf, defaults] = await Promise.all([
			readFile('/etc/ufw/ufw.conf', 'utf8').catch(() => ''),
			readFile('/etc/default/ufw', 'utf8').catch(() => ''),
		]);
		const active = isInstalled ? await this.activeRules() : [];
		const projects = new Map(this.database.all<{ id: string; project: string }>('SELECT id, project FROM firewall_projects').map((row) => [row.id, row.project]));
		const disabled = this.database.all<{ id: string; rule: string }>('SELECT id, rule FROM firewall_disabled ORDER BY created_at')
			.map((row) => ({ ...(JSON.parse(row.rule) as UfwRule), isEnabled: false }));
		const rules: FirewallRule[] = [...active.map((rule) => ({ ...rule, isEnabled: true })), ...disabled].map((rule) => {
			const id = ruleId(rule);
			return { id, ...rule, project: projects.get(id) };
		});
		const version = isInstalled ? (await this.runner.run('ufw', ['version']).catch(() => ({ stdout: '' }))).stdout.split('\n')[0] : '';
		return {
			isInstalled,
			isEnabled: readConfigValue(conf, 'ENABLED') === 'yes',
			defaultIncoming: policyLabel(readConfigValue(defaults, 'DEFAULT_INPUT_POLICY')),
			defaultOutgoing: policyLabel(readConfigValue(defaults, 'DEFAULT_OUTPUT_POLICY')),
			ipv6: readConfigValue(defaults, 'IPV6') === 'yes',
			version,
			rules,
		};
	}

	previewCommand(input: FirewallRuleRequest): string {
		return commandLine('ufw', ruleArgs(input, true));
	}

	async add(input: FirewallRuleRequest) {
		const id = ruleId(input);
		const existing = (await this.status()).rules.find((rule) => rule.id === id);
		if (existing) {
			throw new ApiException(422, 'VALIDATION_FAILED', 'Таке правило вже є', { port: `Правило для ${input.port} з цими умовами вже є (#${id})` });
		}
		if (input.isEnabled) {
			await this.ufw(ruleArgs(input, true));
		} else {
			this.saveDisabled(input);
		}
		this.setProject(id, input.project);
	}

	// ufw has no "edit": the old rule goes, the new one comes; if the new one fails, the old one is put back.
	async update(id: string, input: FirewallRuleRequest) {
		const old = await this.require(id);
		await this.remove(id, { isReplacing: true });
		try {
			await this.add(input);
		} catch (error) {
			await this.add({ ...old, project: old.project ?? '' }).catch(() => undefined);
			throw error;
		}
	}

	async setEnabled(id: string, isEnabled: boolean) {
		const rule = await this.require(id);
		if (rule.isEnabled === isEnabled) {
			return;
		}
		if (isEnabled) {
			await this.ufw(ruleArgs(rule, true));
			this.database.run('DELETE FROM firewall_disabled WHERE id = ?', id);
		} else {
			await this.assertNotLastSshRule(rule);
			await this.ufw(['delete', ...ruleArgs(rule, false)]);
			this.saveDisabled(rule);
		}
	}

	async remove(id: string, { isReplacing = false } = {}) {
		const rule = await this.require(id);
		if (rule.isEnabled) {
			if (!isReplacing) {
				await this.assertNotLastSshRule(rule);
			}
			await this.ufw(['delete', ...ruleArgs(rule, false)]);
		}
		this.database.run('DELETE FROM firewall_disabled WHERE id = ?', id);
		this.database.run('DELETE FROM firewall_projects WHERE id = ?', id);
	}

	// Rules created for a project, removed together with it.
	async removeProjectRules(project: string) {
		const rows = this.database.all<{ id: string }>('SELECT id FROM firewall_projects WHERE project = ?', project);
		for (const row of rows) {
			await this.remove(row.id).catch(() => undefined);
		}
	}

	async setFirewallEnabled(isEnabled: boolean) {
		if (isEnabled) {
			const sshPort = await this.sshPort();
			const rules = await this.activeRules();
			const sshOpen = rules.some((rule) => rule.direction === 'in' && (rule.action === 'allow' || rule.action === 'limit') && rule.source === 'any' && rule.protocol !== 'udp' && coversPort(rule.port, sshPort));
			if (!sshOpen) {
				throw conflict(`Немає правила, що дозволяє SSH (порт ${sshPort}): після ввімкнення ви втратите доступ до сервера. Спершу додайте його.`);
			}
		}
		await this.ufw(isEnabled ? ['--force', 'enable'] : ['disable']);
	}

	async ports(projectPorts: { port: number; protocol: 'tcp' | 'udp'; project: string; user: string }[] = []): Promise<Ports> {
		// Without root the rules can't be read: the ports are still worth showing.
		const unknownRules = { isEnabled: false, rules: [] as FirewallRule[] };
		const [sockets, status, accounts] = await Promise.all([listListeningSockets(), this.status().catch(() => unknownRules), this.accounts.list()]);
		const rulesKnown = status !== unknownRules;
		const userByUid = new Map(accounts.map((account) => [account.uid, account.login]));
		const allowRules = status.rules.filter((rule) => rule.isEnabled && rule.direction === 'in' && (rule.action === 'allow' || rule.action === 'limit'));
		const ruleFor = (port: number, protocol: 'tcp' | 'udp') => allowRules.filter((rule) => (rule.protocol === 'any' || rule.protocol === protocol) && coversPort(rule.port, port));

		const entries: PortEntry[] = [];
		const listening = new Set<string>();
		for (const socket of sockets) {
			// A port open on both 0.0.0.0 and :: is one row.
			if (socket.address === '::' && sockets.some((other) => other.address === '0.0.0.0' && other.port === socket.port && other.protocol === socket.protocol)) {
				continue;
			}
			listening.add(`${socket.port}/${socket.protocol}`);
			const project = projectPorts.find((item) => item.port === socket.port && item.protocol === socket.protocol);
			let exposure: PortEntry['exposure'];
			let note: string | undefined;
			const rules = ruleFor(socket.port, socket.protocol);
			if (isLocalAddress(socket.address)) {
				exposure = 'local';
			} else if (!status.isEnabled) {
				exposure = 'open';
				note = rulesKnown ? 'файрвол вимкнено' : 'правила файрвола недоступні без root';
			} else if (rules.some((rule) => rule.source === 'any')) {
				exposure = 'open';
				note = rules.some((rule) => rule.action === 'limit') ? 'з обмеженням спроб' : undefined;
			} else if (rules.length > 0) {
				exposure = 'restricted';
				note = `лише ${rules.map((rule) => rule.source).join(', ')}`;
			} else {
				exposure = 'blocked';
			}
			entries.push({
				port: socket.port,
				protocol: socket.protocol,
				address: socket.address,
				process: socket.process,
				project: project?.project,
				user: userByUid.get(socket.uid) ?? String(socket.uid),
				exposure,
				note,
			});
		}
		// Opened by the firewall or reserved by a project, but nothing listens.
		for (const item of projectPorts) {
			if (!listening.has(`${item.port}/${item.protocol}`)) {
				listening.add(`${item.port}/${item.protocol}`);
				entries.push({ port: item.port, protocol: item.protocol, address: '—', project: item.project, user: item.user, exposure: 'idle', note: 'процес не запущений' });
			}
		}
		for (const rule of allowRules) {
			const single = Number(rule.port);
			if (!Number.isInteger(single) || rule.protocol === 'any') {
				continue;
			}
			if (!listening.has(`${single}/${rule.protocol}`)) {
				listening.add(`${single}/${rule.protocol}`);
				entries.push({ port: single, protocol: rule.protocol, address: '—', user: '—', exposure: 'idle', note: rule.comment || undefined });
			}
		}
		entries.sort((a, b) => a.port - b.port || a.protocol.localeCompare(b.protocol));

		const used = new Set([...entries.map((entry) => entry.port), ...projectPorts.map((item) => item.port)]);
		const ranges: PortRange[] = portRanges.map((range) => {
			let count = 0;
			let next: number | null = null;
			for (let port = range.from; port <= range.to; port++) {
				if (used.has(port)) {
					count++;
				} else {
					next ??= port;
				}
			}
			return { ...range, used: count, next };
		});
		return { ports: entries, ranges };
	}

	async banned(): Promise<Banned> {
		if (!this.runner.isInstalled('fail2ban-client')) {
			return { isInstalled: false, items: [] };
		}
		// "[{'sshd': ['1.2.3.4']}, {'nginx-botsearch': []}]" — a Python literal; quotes are the only difference from JSON here.
		const { stdout } = await this.runner.run('fail2ban-client', ['banned']);
		const jails = JSON.parse(stdout.trim().replaceAll('\'', '"') || '[]') as Record<string, string[]>[];
		const items = jails.flatMap((jail) => Object.entries(jail).flatMap(([name, ips]) => ips.map((ip) => ({ ip, jail: name }))));
		return { isInstalled: true, items };
	}

	async unban(ip: string) {
		await this.runner.run('fail2ban-client', ['unban', ip]);
	}

	private async activeRules(): Promise<UfwRule[]> {
		const read = async (file: string) => {
			try {
				return await readFile(file, 'utf8');
			} catch (error) {
				if ((error as NodeJS.ErrnoException).code === 'EACCES') {
					throw new CommandError('ufw', 'Процес панелі не має прав root, щоб читати правила файрвола', null, '');
				}
				return '';
			}
		};
		const [v4, v6] = await Promise.all([read('/etc/ufw/user.rules'), read('/etc/ufw/user6.rules')]);
		return mergeFamilies(parseUserRules(v4, false), parseUserRules(v6, true));
	}

	private async require(id: string): Promise<FirewallRule> {
		const rule = (await this.status()).rules.find((item) => item.id === id);
		if (!rule) {
			throw notFound('Правило не знайдено: можливо, його вже видалили');
		}
		return rule;
	}

	private saveDisabled(rule: RuleSpec & { ipv6?: boolean }) {
		const stored: UfwRule = { action: rule.action, direction: rule.direction, port: rule.port, protocol: rule.protocol, source: rule.source, comment: rule.comment, ipv6: rule.ipv6 ?? rule.source === 'any' };
		this.database.run('INSERT OR REPLACE INTO firewall_disabled (id, rule, created_at) VALUES (?, ?, ?)', ruleId(stored), JSON.stringify(stored), new Date().toISOString());
	}

	private setProject(id: string, project: string) {
		if (project === '') {
			this.database.run('DELETE FROM firewall_projects WHERE id = ?', id);
		} else {
			this.database.run('INSERT OR REPLACE INTO firewall_projects (id, project) VALUES (?, ?)', id, project);
		}
	}

	private async sshPort(): Promise<number> {
		const texts = await Promise.all(['/etc/ssh/sshd_config.d/10-swebpanel.conf', '/etc/ssh/sshd_config'].map((file) => readFile(file, 'utf8').catch(() => '')));
		for (const text of texts) {
			const port = /^\s*Port\s+(\d+)/mi.exec(text)?.[1];
			if (port) {
				return Number(port);
			}
		}
		return 22;
	}

	// While the firewall is on, the last rule that lets SSH in can't go: that locks everyone out.
	private async assertNotLastSshRule(rule: FirewallRule) {
		const status = await this.status();
		if (!status.isEnabled) {
			return;
		}
		const sshPort = await this.sshPort();
		const opensSsh = (item: FirewallRule) => item.isEnabled && item.direction === 'in' && (item.action === 'allow' || item.action === 'limit') && item.source === 'any' && item.protocol !== 'udp' && coversPort(item.port, sshPort);
		if (opensSsh(rule) && status.rules.filter(opensSsh).length === 1) {
			throw conflict(`Це останнє правило, що пускає SSH (порт ${sshPort}): без нього ви втратите доступ до сервера`);
		}
	}

	private async ufw(args: string[]) {
		await this.runner.run('ufw', args);
	}
}
