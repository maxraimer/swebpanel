import { lstat, mkdir, readdir, readFile, readlink, rename, symlink, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Injectable } from '@nestjs/common';
import type { CreateSiteRequest, NginxSiteContent, NginxStatus, NginxTest, Preview } from 'swebpanel-shared';
import { siteFileSchema } from 'swebpanel-shared';
import { conflict, notFound, validationFailed } from '../common/api-exception.js';
import { CommandError, CommandRunner } from '../system/command-runner.js';
import { Systemd } from '../system/systemd.js';
import { acmeRoot, managedMarker, renderSite, serverNames } from './nginx-config.js';

export const sitesAvailable = '/etc/nginx/sites-available';
export const sitesEnabled = '/etc/nginx/sites-enabled';

interface SiteState {
	content: string | null;
	isEnabled: boolean;
}

@Injectable()
export class NginxService {
	constructor(private readonly runner: CommandRunner, private readonly systemd: Systemd) {}

	isInstalled(): boolean {
		return this.runner.isInstalled('nginx');
	}

	async status(): Promise<NginxStatus> {
		const isInstalled = this.isInstalled();
		if (!isInstalled) {
			return { isInstalled, isRunning: false, version: '', workers: 0, sites: [], directory: sitesAvailable };
		}
		const [unit] = await this.systemd.show(['nginx.service'], ['ActiveState']);
		const version = await this.runner.run('nginx', ['-v']).then((result) => /nginx\/(\S+)/.exec(result.stderr)?.[1] ?? '', () => '');
		const files = (await readdir(sitesAvailable).catch(() => [])).filter((file) => siteFileSchema.safeParse(file).success).sort();
		const sites = await Promise.all(files.map(async (file) => {
			const content = await readFile(join(sitesAvailable, file), 'utf8').catch(() => '');
			return { file, isEnabled: await this.isEnabled(file), domains: serverNames(content), isManaged: content.startsWith(managedMarker) };
		}));
		return { isInstalled, isRunning: unit?.ActiveState === 'active', version: version ? `nginx ${version}` : 'nginx', workers: await this.countWorkers(), sites, directory: sitesAvailable };
	}

	async read(file: string): Promise<NginxSiteContent> {
		const content = await readFile(join(sitesAvailable, this.checkFile(file)), 'utf8').catch(() => null);
		if (content === null) {
			throw notFound(`Файлу ${file} немає в ${sitesAvailable}`);
		}
		return { file, content, isEnabled: await this.isEnabled(file) };
	}

	// Writes the file, checks the whole configuration and reloads nginx. If the check fails,
	// the previous state comes back and the answer carries nginx's message.
	async save(file: string, content: string, isEnabled: boolean) {
		this.checkFile(file);
		const previous = await this.state(file);
		await this.apply(file, { content, isEnabled });
		const test = await this.test();
		if (!test.ok) {
			await this.apply(file, previous);
			throw validationFailed('nginx -t не пройшов: зміни не застосовано', { content: test.output });
		}
		await this.reload();
	}

	async remove(file: string) {
		this.checkFile(file);
		const previous = await this.state(file);
		if (previous.content === null) {
			return;
		}
		await this.apply(file, { content: null, isEnabled: false });
		const test = await this.test();
		if (!test.ok) {
			await this.apply(file, previous);
			throw conflict(`Без ${file} конфігурація nginx не проходить перевірку: ${test.output}`);
		}
		await this.reload();
	}

	async test(): Promise<NginxTest> {
		try {
			const result = await this.runner.run('nginx', ['-t', '-q']);
			return { ok: true, output: result.stderr.trim() || 'синтаксис коректний' };
		} catch (error) {
			if (error instanceof CommandError && error.exitCode !== null) {
				return { ok: false, output: error.stderr.trim() || error.message };
			}
			throw error;
		}
	}

	async reload() {
		const [unit] = await this.systemd.show(['nginx.service'], ['ActiveState']);
		await this.systemd.action(unit?.ActiveState === 'active' ? 'reload' : 'restart', 'nginx.service');
	}

	async ensureAcmeRoot() {
		await mkdir(acmeRoot, { recursive: true, mode: 0o755 });
	}

	fileFor(request: Pick<CreateSiteRequest, 'domains'>): string {
		return `${request.domains[0]}.conf`;
	}

	render(request: CreateSiteRequest): string {
		const target = request.kind === 'proxy'
			? { kind: 'proxy' as const, port: request.port, websocket: request.websocket }
			: request.kind === 'static'
				? { kind: 'static' as const, root: request.root }
				: { kind: 'php' as const, root: request.root, socket: '/run/php/php-fpm.sock' };
		return renderSite({ names: request.domains, redirectNames: [], target, certificate: null, forceHttps: request.https, hsts: false, maxBody: request.maxBody });
	}

	preview(request: CreateSiteRequest): Preview {
		const file = this.fileFor(request);
		return [
			{ title: `${sitesAvailable}/${file}`, code: this.render(request) },
			{ title: 'Перевірка й застосування', code: `nginx -t && systemctl reload nginx${request.https ? '\n# далі: сертифікат Let\'s Encrypt на сторінці «Домени»' : ''}` },
		];
	}

	async create(request: CreateSiteRequest) {
		const file = this.fileFor(request);
		if ((await this.state(file)).content !== null) {
			throw validationFailed('Такий сайт уже є', { domains: `Файл ${file} уже існує` });
		}
		await this.ensureAcmeRoot();
		await this.save(file, this.render(request), request.isEnabled);
	}

	private checkFile(file: string): string {
		if (!siteFileSchema.safeParse(file).success) {
			throw notFound('Невірна назва файлу');
		}
		return file;
	}

	private async isEnabled(file: string): Promise<boolean> {
		const link = await readlink(join(sitesEnabled, file)).catch(() => null);
		return link !== null;
	}

	private async state(file: string): Promise<SiteState> {
		return { content: await readFile(join(sitesAvailable, file), 'utf8').catch(() => null), isEnabled: await this.isEnabled(file) };
	}

	private async apply(file: string, state: SiteState) {
		const available = join(sitesAvailable, file);
		const enabled = join(sitesEnabled, file);
		if (state.content === null) {
			await unlink(available).catch(() => undefined);
		} else {
			await mkdir(sitesAvailable, { recursive: true });
			await writeFile(`${available}.swebpanel-tmp`, state.content, { mode: 0o644 });
			await rename(`${available}.swebpanel-tmp`, available);
		}
		const linkExists = await lstat(enabled).then(() => true, () => false);
		if (state.isEnabled && state.content !== null && !linkExists) {
			await mkdir(sitesEnabled, { recursive: true });
			await symlink(available, enabled);
		} else if ((!state.isEnabled || state.content === null) && linkExists) {
			await unlink(enabled);
		}
	}

	private async countWorkers(): Promise<number> {
		const pids = (await readdir('/proc')).filter((name) => /^\d+$/.test(name));
		const names = await Promise.all(pids.map((pid) => readFile(`/proc/${pid}/cmdline`, 'utf8').catch(() => '')));
		return names.filter((cmdline) => cmdline.startsWith('nginx: worker process')).length;
	}
}
