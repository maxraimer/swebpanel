import { resolve4, resolve6 } from 'node:dns/promises';
import { readFile } from 'node:fs/promises';
import { X509Certificate } from 'node:crypto';
import { networkInterfaces } from 'node:os';
import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { CreateDomainRequest, DnsCheck, Domain, Domains, Preview, WwwMode } from 'swebpanel-shared';
import { notFound, validationFailed } from '../common/api-exception.js';
import { DashboardService } from '../dashboard/dashboard.service.js';
import { DatabaseService } from '../database/database.service.js';
import { JobsService } from '../jobs/jobs.service.js';
import type { JobStep } from '../jobs/jobs.service.js';
import { renderSite } from '../nginx/nginx-config.js';
import type { SiteTarget } from '../nginx/nginx-config.js';
import { NginxService, sitesAvailable } from '../nginx/nginx.service.js';
import { NotifierService } from '../notifications/notifier.service.js';
import { readProject } from '../projects/project-record.js';
import { SettingsStore } from '../settings/settings.store.js';
import { CommandRunner } from '../system/command-runner.js';

interface DomainRow {
	name: string;
	project: string | null;
	port: number;
	www: WwwMode;
	https: number;
	hsts: number;
}

const live = (name: string) => `/etc/letsencrypt/live/${name}`;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
	return Promise.race([promise, new Promise<T>((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))]);
}

export function serverAddresses(): string[] {
	return Object.values(networkInterfaces()).flat()
		.filter((item) => item !== undefined && !item.internal && !item.address.startsWith('fe80'))
		.map((item) => item!.address);
}

@Injectable()
export class DomainsService implements OnModuleInit, OnModuleDestroy {
	private readonly logger = new Logger(DomainsService.name);
	private timer: NodeJS.Timeout | undefined;

	constructor(
		private readonly database: DatabaseService,
		private readonly nginx: NginxService,
		private readonly runner: CommandRunner,
		private readonly jobs: JobsService,
		private readonly settings: SettingsStore,
		private readonly notifier: NotifierService,
		private readonly dashboard: DashboardService,
	) {}

	onModuleInit() {
		this.dashboard.useCertificates(this);
		// Twice a day: certificates that will run out soon become notices.
		this.timer = setInterval(() => void this.notifyExpiring(), 12 * 3600_000);
		this.timer.unref();
	}

	onModuleDestroy() {
		clearInterval(this.timer);
	}

	async list(): Promise<Domains> {
		const rows = this.rows();
		const addresses = serverAddresses();
		const domains = await Promise.all(rows.map(async (row): Promise<Domain> => {
			const [certificate, dns] = await Promise.all([this.certificate(row.name), this.lookup(row.name, addresses)]);
			return {
				name: row.name,
				project: row.project,
				target: this.describeTarget(row),
				www: row.www,
				https: row.https === 1,
				hsts: row.hsts === 1,
				certificate,
				dns,
				nginxFile: this.fileOf(row.name),
			};
		}));
		return { domains, serverAddresses: addresses, isNginxInstalled: this.nginx.isInstalled(), isCertbotInstalled: this.runner.isInstalled('certbot') };
	}

	async expiring(days: number): Promise<{ domain: string; daysLeft: number }[]> {
		const result: { domain: string; daysLeft: number }[] = [];
		for (const row of this.rows().filter((item) => item.https === 1)) {
			const certificate = await this.certificate(row.name);
			if (certificate) {
				const daysLeft = Math.floor((Date.parse(certificate.expiresAt) - Date.now()) / 86_400_000);
				if (daysLeft <= days) {
					result.push({ domain: row.name, daysLeft });
				}
			}
		}
		return result;
	}

	async checkDns(name: string): Promise<DnsCheck> {
		const addresses = serverAddresses();
		const v4 = addresses.filter((address) => !address.includes(':'));
		const v6 = addresses.filter((address) => address.includes(':'));
		const [found4, found6] = await Promise.all([
			withTimeout(resolve4(name), 5000).catch(() => [] as string[]),
			withTimeout(resolve6(name), 5000).catch(() => [] as string[]),
		]);
		const records: DnsCheck['records'] = [];
		if (v4.length > 0) {
			records.push({ type: 'A', name, expected: v4[0], found: found4, ok: found4.some((address) => v4.includes(address)) });
		}
		if (v6.length > 0) {
			records.push({ type: 'AAAA', name, expected: v6[0], found: found6, ok: found6.some((address) => v6.includes(address)) });
		}
		return { records };
	}

	preview(request: CreateDomainRequest): Preview {
		const names = this.names(request.name, request.www);
		const preview: Preview = [{ title: `${sitesAvailable}/${this.fileOf(request.name)}`, code: renderSite({ ...this.siteOptions(request.name, request.www, request.hsts, this.targetOf(request)), certificate: null }) }];
		if (request.https) {
			preview.push({ title: 'Сертифікат Let\'s Encrypt', code: `certbot ${this.certbotArgs(names).join(' ')}` });
			preview.push({ title: 'Після сертифіката', code: '# nginx переходить на 443 з переадресацією з http://\nnginx -t && systemctl reload nginx' });
		}
		return preview;
	}

	create(request: CreateDomainRequest): string {
		if (this.rows().some((row) => row.name === request.name)) {
			throw validationFailed('Такий домен уже є', { name: 'Цей домен уже додано' });
		}
		if (request.project !== '' && !readProject(this.database, request.project)) {
			throw validationFailed('Немає такого проекту', { project: 'Проект не знайдено' });
		}
		this.targetOf(request);
		this.database.run(
			'INSERT INTO domains (name, project, port, www, https, hsts, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
			request.name,
			request.project || null,
			request.port,
			request.www,
			request.https ? 1 : 0,
			request.hsts ? 1 : 0,
			new Date().toISOString(),
		);
		return this.jobs.start(this.steps(request.name, true), {
			title: `Домен ${request.name}`,
			link: '/domains',
			// Without a working nginx config the domain isn't added at all; a failed certificate leaves an HTTP site.
			rollback: async () => {
				if ((await this.nginx.status()).sites.every((site) => site.file !== this.fileOf(request.name))) {
					this.database.run('DELETE FROM domains WHERE name = ?', request.name);
				}
			},
		});
	}

	// Steps used by projects: the domain row must exist already.
	steps(name: string, withHttpStep: boolean): JobStep[] {
		const row = () => this.require(name);
		const steps: JobStep[] = [];
		if (withHttpStep) {
			steps.push({
				title: 'Конфігурація nginx',
				run: async () => {
					await this.nginx.ensureAcmeRoot();
					await this.writeConfig(row());
					return `${sitesAvailable}/${this.fileOf(name)}`;
				},
			});
		}
		steps.push({
			title: 'Сертифікат Let\'s Encrypt',
			skip: () => row().https !== 1,
			run: async () => {
				if (!this.runner.isInstalled('certbot')) {
					throw new Error('certbot не встановлено: apt install certbot');
				}
				const { stdout, stderr } = await this.runner.run('certbot', this.certbotArgs(this.names(name, row().www)), { timeoutMs: 300_000 });
				return (stdout || stderr).split('\n').filter(Boolean).slice(-4).join('\n');
			},
		});
		steps.push({
			title: 'HTTPS у nginx',
			skip: () => row().https !== 1,
			run: async () => {
				await this.writeConfig(row());
				return 'nginx -t: OK, перезавантажено';
			},
		});
		return steps;
	}

	issueCertificate(name: string): string {
		const row = this.require(name);
		this.database.run('UPDATE domains SET https = 1 WHERE name = ?', row.name);
		return this.jobs.start(this.steps(name, false), { title: `Сертифікат ${name}`, link: '/domains' });
	}

	async remove(name: string) {
		const row = this.require(name);
		await this.nginx.remove(this.fileOf(row.name));
		if (await this.certificate(row.name) !== null) {
			await this.runner.run('certbot', ['delete', '--non-interactive', '--cert-name', row.name]).catch(() => undefined);
		}
		this.database.run('DELETE FROM domains WHERE name = ?', row.name);
	}

	// When a project's target changes (or after a deploy), its domains get fresh configs.
	async refreshProject(project: string) {
		for (const row of this.rows().filter((item) => item.project === project)) {
			await this.writeConfig(row);
		}
	}

	async removeProjectDomains(project: string) {
		for (const row of this.rows().filter((item) => item.project === project)) {
			await this.remove(row.name).catch((error: unknown) => this.logger.warn(`Домен ${row.name} не видалено: ${String(error)}`));
		}
	}

	insertForProject(name: string, project: string, https: boolean) {
		this.database.run('INSERT INTO domains (name, project, port, www, https, hsts, created_at) VALUES (?, ?, 0, ?, ?, 0, ?)', name, project, 'none', https ? 1 : 0, new Date().toISOString());
	}

	domainsOf(project: string): string[] {
		return this.rows().filter((row) => row.project === project).map((row) => row.name);
	}

	private rows(): DomainRow[] {
		return this.database.all<DomainRow>('SELECT name, project, port, www, https, hsts FROM domains ORDER BY name');
	}

	private require(name: string): DomainRow {
		const row = this.rows().find((item) => item.name === name);
		if (!row) {
			throw notFound(`Домен ${name} не знайдено`);
		}
		return row;
	}

	private fileOf(name: string): string {
		return `swebpanel-${name}.conf`;
	}

	private names(name: string, www: WwwMode): string[] {
		return www === 'none' ? [name] : [name, `www.${name}`];
	}

	private certbotArgs(names: string[]): string[] {
		const email = this.settings.get().notifyEmail;
		return [
			'certonly',
			'--webroot',
			'-w',
			'/var/www/letsencrypt',
			'--non-interactive',
			'--agree-tos',
			...(email ? ['--email', email] : ['--register-unsafely-without-email']),
			'--cert-name',
			names[0],
			'--deploy-hook',
			'systemctl reload nginx',
			...names.flatMap((item) => ['-d', item]),
		];
	}

	private targetOf(request: Pick<CreateDomainRequest, 'project' | 'port'>): SiteTarget {
		if (request.project === '') {
			return { kind: 'proxy', port: request.port, websocket: true };
		}
		const project = readProject(this.database, request.project);
		if (!project?.web) {
			throw validationFailed('Проект без веб-частини', { project: 'У цього проекту немає порту чи теки для сайту' });
		}
		return project.web.kind === 'proxy' ? { kind: 'proxy', port: project.web.port, websocket: true } : project.web;
	}

	private describeTarget(row: DomainRow): string {
		try {
			const target = this.targetOf({ project: row.project ?? '', port: row.port });
			return target.kind === 'proxy' ? `порт ${target.port}` : target.root;
		} catch {
			return 'проект видалено';
		}
	}

	private siteOptions(name: string, www: WwwMode, hsts: boolean, target: SiteTarget) {
		return {
			names: www === 'alias' ? [name, `www.${name}`] : [name],
			redirectNames: www === 'redirect' ? [`www.${name}`] : [],
			target,
			forceHttps: true,
			hsts,
			maxBody: '100m',
		};
	}

	private async writeConfig(row: DomainRow) {
		const target = this.targetOf({ project: row.project ?? '', port: row.port });
		const hasCertificate = row.https === 1 && await this.certificate(row.name) !== null;
		const certificate = hasCertificate ? { fullchain: `${live(row.name)}/fullchain.pem`, key: `${live(row.name)}/privkey.pem` } : null;
		const content = renderSite({ ...this.siteOptions(row.name, row.www, row.hsts === 1, target), certificate });
		await this.nginx.save(this.fileOf(row.name), content, true);
	}

	private async certificate(name: string): Promise<Domain['certificate']> {
		const pem = await readFile(`${live(name)}/cert.pem`).catch(() => null);
		if (pem === null) {
			return null;
		}
		const certificate = new X509Certificate(pem);
		return {
			expiresAt: new Date(certificate.validTo).toISOString(),
			issuer: /O=([^\n]+)/.exec(certificate.issuer)?.[1] ?? certificate.issuer,
			names: (certificate.subjectAltName ?? '').split(', ').map((item) => item.replace(/^DNS:/, '')).filter(Boolean),
		};
	}

	private async lookup(name: string, addresses: string[]): Promise<Domain['dns']> {
		try {
			const found = (await Promise.all([withTimeout(resolve4(name), 4000).catch(() => []), withTimeout(resolve6(name), 4000).catch(() => [])])).flat();
			return { addresses: found, pointsHere: found.some((address) => addresses.includes(address)) };
		} catch {
			return null;
		}
	}

	private async notifyExpiring() {
		for (const item of await this.expiring(14).catch(() => [])) {
			await this.notifier.notify({ event: 'ssl-expiring', title: `SSL для ${item.domain} закінчується через ${item.daysLeft} дн.`, message: 'certbot мав оновити його автоматично: перевірте systemctl status certbot.timer і журнал certbot.' }, `ssl:${item.domain}`, 24 * 3600_000);
		}
	}
}
