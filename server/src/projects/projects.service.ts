import { createHash } from 'node:crypto';
import { access, chmod, chown, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Injectable, Logger } from '@nestjs/common';
import type { CreateProjectRequest, Preview, Project, ProjectSuggestion } from 'swebpanel-shared';
import { conflict, notFound, validationFailed } from '../common/api-exception.js';
import { commandLine } from '../common/plan.js';
import { DatabaseService } from '../database/database.service.js';
import { DomainsService } from '../domains/domains.service.js';
import { FirewallService, portRanges } from '../firewall/firewall.service.js';
import { ProjectPorts } from '../firewall/project-ports.js';
import { JobsService } from '../jobs/jobs.service.js';
import type { JobStep } from '../jobs/jobs.service.js';
import { NginxService } from '../nginx/nginx.service.js';
import { CommandRunner } from '../system/command-runner.js';
import { LinuxAccounts } from '../system/linux-accounts.js';
import { Systemd, counter } from '../system/systemd.js';
import { readProject, readProjects, writeProject } from './project-record.js';
import type { ProjectRecord } from './project-record.js';
import { categoryOf, directoryOf, execStart, hasUnit, minecraftProperties, placeholderPage, renderPhpPool, renderUnit, unitName, workingDirectory } from './project-files.js';

const unitDirectory = '/etc/systemd/system';
const gitSsh = 'ssh -o StrictHostKeyChecking=accept-new';

function rangeFor(request: Pick<CreateProjectRequest, 'kind'>) {
	return categoryOf[request.kind] === 'game' ? portRanges[0] : portRanges[1];
}

@Injectable()
export class ProjectsService {
	private readonly logger = new Logger(ProjectsService.name);

	constructor(
		private readonly database: DatabaseService,
		private readonly runner: CommandRunner,
		private readonly accounts: LinuxAccounts,
		private readonly systemd: Systemd,
		private readonly jobs: JobsService,
		private readonly firewall: FirewallService,
		private readonly projectPorts: ProjectPorts,
		private readonly domains: DomainsService,
		private readonly nginx: NginxService,
	) {}

	async list(): Promise<Project[]> {
		const records = readProjects(this.database);
		const units = records.map((project) => project.unit).filter((unit): unit is string => unit !== null);
		const details = new Map((await this.systemd.show(units, ['ActiveState', 'CPUUsageNSec', 'MemoryCurrent'])).map((unit) => [unit.Id, unit]));
		return records.map((record) => {
			const unit = record.unit === null ? undefined : details.get(record.unit);
			const active = unit?.ActiveState;
			const memory = counter(unit?.MemoryCurrent);
			const cpu = counter(unit?.CPUUsageNSec);
			return {
				name: record.name,
				kind: record.kind,
				category: categoryOf[record.kind],
				title: record.title,
				state: record.unit === null ? 'static' : active === 'active' || active === 'activating' || active === 'reloading' ? 'running' : active === 'failed' ? 'failed' : 'stopped',
				user: record.user,
				directory: record.directory,
				unit: record.unit,
				ports: record.ports,
				domains: this.domains.domainsOf(record.name),
				repo: record.repo,
				branch: record.branch,
				lastDeploy: record.lastDeploy,
				resources: active === 'active' && memory !== undefined ? { cpuSeconds: (cpu ?? 0) / 1e9, memory } : null,
				createdAt: record.createdAt,
			};
		});
	}

	async suggestion(): Promise<ProjectSuggestion> {
		const { ranges } = await this.firewall.ports(await this.projectPorts.list());
		return {
			ports: { game: ranges[0].next, web: ranges[1].next, docker: ranges[1].next },
			installed: {
				node: this.runner.isInstalled('node'),
				php: (await this.phpVersion()) !== null,
				docker: this.runner.isInstalled('docker'),
				java: this.runner.isInstalled('java'),
				steamcmd: this.runner.isInstalled('steamcmd'),
				nginx: this.nginx.isInstalled(),
				git: this.runner.isInstalled('git'),
			},
		};
	}

	async preview(request: CreateProjectRequest): Promise<Preview> {
		return (await this.plan(request, true)).map((step) => ({ title: step.title, code: step.code }));
	}

	async create(request: CreateProjectRequest): Promise<string> {
		await this.validate(request);
		const steps = await this.plan(request, false);
		const record = this.recordOf(request);
		writeProject(this.database, record);
		if (request.domain !== '') {
			this.domains.insertForProject(request.domain, request.name, request.https);
		}
		const jobSteps: JobStep[] = steps.map((step) => ({ title: step.title, run: step.run }));
		if (request.domain !== '') {
			jobSteps.push(...this.domains.steps(request.domain, true));
		}
		return this.jobs.start(jobSteps, {
			title: `Проект ${request.name}`,
			link: `/projects?q=${request.name}`,
			rollback: () => this.cleanup(record, true),
		});
	}

	async action(name: string, verb: 'start' | 'stop' | 'restart') {
		const project = this.require(name);
		if (project.unit === null) {
			throw conflict('У статичного сайту немає процесу: його обслуговує nginx');
		}
		await this.systemd.action(verb, project.unit);
	}

	deploy(name: string): string {
		const project = this.require(name);
		if (project.repo === null) {
			throw conflict('У проекту немає git-репозиторію: файли змінюються через файловий менеджер');
		}
		if (this.jobs.isRunning(`Деплой ${name}`)) {
			throw conflict('Деплой цього проекту вже йде');
		}
		const steps: JobStep[] = [
			{ title: 'Отримати код', run: () => this.fetchCode(project) },
			{ title: 'Зібрати', skip: () => project.buildCommand === '', run: () => this.build(project) },
			{
				title: 'Перезапустити',
				skip: () => project.unit === null,
				run: async () => {
					await this.systemd.action('restart', project.unit!);
					return `systemctl restart ${project.unit}`;
				},
			},
		];
		return this.jobs.start(steps, { title: `Деплой ${name}`, link: `/projects?q=${name}` });
	}

	// Public key the git host needs (GitHub → Deploy keys) for git@ repositories.
	async deployKey(name: string): Promise<string> {
		const project = this.require(name);
		const file = join(project.directory, '.ssh/id_ed25519');
		const exists = await access(file).then(() => true, () => false);
		if (!exists) {
			await mkdir(join(project.directory, '.ssh'), { recursive: true, mode: 0o700 });
			await this.runAs(project, 'ssh-keygen', ['-t', 'ed25519', '-N', '', '-C', `swebpanel-${name}`, '-f', file]).catch(async () => {
				await this.runner.run('ssh-keygen', ['-t', 'ed25519', '-N', '', '-C', `swebpanel-${name}`, '-f', file]);
			});
			await this.chownTree(project, join(project.directory, '.ssh'));
		}
		return (await readFile(`${file}.pub`, 'utf8')).trim();
	}

	removalPreview(name: string, removeFiles: boolean): Preview {
		const project = this.require(name);
		const steps: Preview = [];
		if (project.unit) {
			steps.push({ title: 'Зупинити й видалити сервіс', code: `systemctl disable --now ${project.unit}\nrm ${unitDirectory}/${project.unit}` });
		}
		if (project.kind === 'php') {
			steps.push({ title: 'Пул PHP-FPM', code: `rm /etc/php/*/fpm/pool.d/${name}.conf` });
		}
		const domains = this.domains.domainsOf(name);
		if (domains.length > 0) {
			steps.push({ title: 'Домени', code: domains.map((domain) => `# ${domain}: конфігурація nginx і сертифікат`).join('\n') });
		}
		steps.push({ title: 'Правила файрвола проекту', code: `# правила, прив'язані до ${name}` });
		steps.push({ title: 'Користувач Linux', code: commandLine('userdel', removeFiles ? ['--remove', project.user] : [project.user]) });
		if (removeFiles) {
			steps.push({ title: 'Файли', code: `rm -rf ${project.directory}` });
		}
		return steps;
	}

	async remove(name: string, removeFiles: boolean) {
		const project = this.require(name);
		await this.cleanup(project, removeFiles);
	}

	private require(name: string): ProjectRecord {
		const project = readProject(this.database, name);
		if (!project) {
			throw notFound(`Проект ${name} не знайдено`);
		}
		return project;
	}

	private recordOf(request: CreateProjectRequest): ProjectRecord {
		const directory = directoryOf(request.kind, request.name);
		const app = `${directory}/app`;
		let web: ProjectRecord['web'] = null;
		if (request.kind === 'static') {
			web = { kind: 'static', root: `${app}/public` };
		} else if (request.kind === 'php') {
			web = { kind: 'php', root: `${app}/public`, socket: `/run/php/${request.name}.sock` };
		} else if (categoryOf[request.kind] !== 'game') {
			web = { kind: 'proxy', port: request.port };
		}
		const isGame = categoryOf[request.kind] === 'game';
		const ports: ProjectRecord['ports'] = [];
		if (hasUnit(request.kind)) {
			ports.push({ port: request.port, protocol: 'tcp', isPublic: request.openFirewall });
			if (request.kind === 'cs2') {
				ports.push({ port: request.port, protocol: 'udp', isPublic: request.openFirewall });
			}
		}
		return {
			name: request.name,
			kind: request.kind,
			title: isGame && request.game.serverName ? request.game.serverName : request.domain || request.name,
			user: request.name,
			directory,
			appDirectory: workingDirectory(request.kind, directory),
			unit: hasUnit(request.kind) ? unitName(request.name) : null,
			ports,
			web,
			repo: request.repo || null,
			branch: request.branch,
			buildCommand: request.buildCommand,
			lastDeploy: null,
			createdAt: new Date().toISOString(),
		};
	}

	private async validate(request: CreateProjectRequest) {
		if (readProject(this.database, request.name)) {
			throw validationFailed('Такий проект уже є', { name: 'Проект з такою назвою вже існує' });
		}
		if (await this.accounts.find(request.name)) {
			throw validationFailed('Ім\'я зайняте', { name: `Користувач Linux ${request.name} уже існує: оберіть іншу назву` });
		}
		if (hasUnit(request.kind)) {
			const range = rangeFor(request);
			if (request.port < range.from || request.port > range.to) {
				throw validationFailed('Порт поза діапазоном', { port: `Для цього типу проектів — ${range.from}–${range.to}` });
			}
			const { ports } = await this.firewall.ports(await this.projectPorts.list());
			if (ports.some((entry) => entry.port === request.port && entry.exposure !== 'idle') || (await this.projectPorts.list()).some((item) => item.port === request.port)) {
				throw validationFailed('Порт зайнятий', { port: `Порт ${request.port} уже використовується` });
			}
		}
		if (request.domain !== '' && (await this.domains.list()).domains.some((domain) => domain.name === request.domain)) {
			throw validationFailed('Домен уже додано', { domain: 'Цей домен уже використовується' });
		}
		const missing = this.missingTools(request, await this.phpVersion());
		if (missing) {
			throw validationFailed(missing);
		}
	}

	private missingTools(request: CreateProjectRequest, php: string | null): string | null {
		if (request.repo !== '' && !this.runner.isInstalled('git')) {
			return 'Не встановлено git: apt install git';
		}
		if (request.kind === 'docker' && !this.runner.isInstalled('docker')) {
			return 'Не встановлено Docker: apt install docker.io docker-compose-v2';
		}
		if (request.kind === 'php' && php === null) {
			return 'Не встановлено PHP-FPM: apt install php-fpm';
		}
		if (request.kind === 'minecraft' && !this.runner.isInstalled('java')) {
			return 'Для Minecraft потрібна Java: apt install openjdk-21-jre-headless';
		}
		if (request.kind === 'cs2' && !this.runner.isInstalled('steamcmd')) {
			return 'Для CS2 потрібен SteamCMD: apt install steamcmd (з репозиторію multiverse)';
		}
		if ((request.kind === 'static' || request.kind === 'php' || request.domain !== '') && !this.nginx.isInstalled()) {
			return 'Не встановлено nginx: apt install nginx';
		}
		return null;
	}

	// The same list is shown before creating and executed after: each step has its text and its action.
	private async plan(request: CreateProjectRequest, isPreview: boolean): Promise<(JobStep & { code: string })[]> {
		const record = this.recordOf(request);
		const { directory, user } = record;
		const app = `${directory}/app`;
		const isWebFiles = request.kind === 'static' || request.kind === 'php';
		const phpVersion = request.kind === 'php' ? await this.phpVersion() ?? '8.3' : '';
		const useraddArgs = ['--system', '--user-group', '--home-dir', directory, '--create-home', '--shell', '/usr/sbin/nologin', ...(request.kind === 'docker' ? ['--groups', 'docker'] : []), user];
		const steps: (JobStep & { code: string })[] = [];

		steps.push({
			title: `Користувач Linux ${user}`,
			code: commandLine('useradd', useraddArgs),
			run: async () => {
				await this.runner.run('useradd', useraddArgs);
			},
		});

		steps.push({
			title: `Тека ${directory}`,
			code: `mkdir -p ${app}${isWebFiles ? `/public` : ''}${categoryOf[request.kind] === 'game' ? ` ${directory}/server` : ''}\nchown -R ${user}:${user} ${directory}\nchmod ${isWebFiles ? '755' : '750'} ${directory}`,
			run: async () => {
				await mkdir(isWebFiles ? `${app}/public` : app, { recursive: true });
				if (categoryOf[request.kind] === 'game') {
					await mkdir(`${directory}/server`, { recursive: true });
				}
				await chmod(directory, isWebFiles ? 0o755 : 0o750);
				await this.chownTree(record, directory);
			},
		});

		if (request.repo !== '') {
			const isSsh = request.repo.startsWith('git@');
			steps.push({
				title: isSsh ? 'Ключ для git (deploy key)' : 'Код з git',
				code: isSsh
					? `ssh-keygen -t ed25519 -f ${directory}/.ssh/id_ed25519\n# додайте відкритий ключ у репозиторій (Deploy keys), потім натисніть «Деплой»`
					: `runuser -u ${user} -- git clone --branch ${request.branch} ${request.repo} ${app}`,
				run: async () => {
					if (isSsh) {
						return `Додайте цей ключ у Deploy keys репозиторію й натисніть «Деплой»:\n${await this.deployKey(request.name)}`;
					}
					await rm(app, { recursive: true, force: true });
					await this.runAs(record, 'git', ['clone', '--branch', request.branch, '--depth', '50', '--', request.repo, app], { timeoutMs: 600_000 });
					return this.recordDeploy(record);
				},
			});
			if (request.buildCommand !== '' && !isSsh) {
				steps.push({ title: 'Зібрати', code: `cd ${app} && runuser -u ${user} -- ${request.buildCommand}`, run: () => this.build(record) });
			}
		} else if (request.kind === 'static' || request.kind === 'php') {
			steps.push({
				title: 'Сторінка-заглушка',
				code: `${app}/public/index.html`,
				run: async () => {
					await this.writeOwned(record, `${app}/public/index.html`, placeholderPage);
				},
			});
		} else if (request.kind === 'docker') {
			steps.push({
				title: 'compose.yaml',
				code: request.compose,
				run: async () => {
					await this.writeOwned(record, `${app}/compose.yaml`, request.compose);
				},
			});
		}

		if (request.kind === 'minecraft') {
			steps.push({
				title: 'Сервер Minecraft (Paper)',
				code: `# остання збірка з api.papermc.io → ${directory}/server/paper.jar\necho eula=true > ${directory}/server/eula.txt\n${minecraftProperties(request).trim().split('\n').map((line) => `# ${line}`).join('\n')}`,
				run: (log) => this.installPaper(record, request, log),
			});
		}
		if (request.kind === 'cs2') {
			const args = ['+force_install_dir', `${directory}/server`, '+login', 'anonymous', '+app_update', '730', 'validate', '+quit'];
			steps.push({
				title: 'Сервер CS2 через SteamCMD (~60 ГБ, довго)',
				code: `runuser -u ${user} -- ${commandLine('steamcmd', args)}`,
				run: async () => {
					await this.runAs(record, 'steamcmd', args, { timeoutMs: 6 * 3600_000 });
					await mkdir(`${directory}/server/game/csgo/cfg`, { recursive: true });
					await this.writeOwned(record, `${directory}/server/game/csgo/cfg/server.cfg`, `hostname "${request.game.serverName || request.name}"\n`);
					return 'Встановлено';
				},
			});
		}

		if (request.kind === 'php') {
			const pool = `/etc/php/${phpVersion}/fpm/pool.d/${request.name}.conf`;
			steps.push({
				title: `Пул PHP-FPM ${phpVersion} від імені ${user}`,
				code: `${pool}\n${renderPhpPool(request.name, phpVersion)}systemctl reload php${phpVersion}-fpm`,
				run: async () => {
					await writeFile(pool, renderPhpPool(request.name, phpVersion), { mode: 0o644 });
					await this.systemd.action('reload', `php${phpVersion}-fpm.service`);
				},
			});
		}

		if (record.unit) {
			const command = execStart(request, directory);
			const content = renderUnit({ name: request.name, kind: request.kind, directory, port: request.port, start: command.start, stop: command.stop, memoryMb: request.memoryMb, cpuPercent: request.cpuPercent });
			const unit = record.unit;
			steps.push({
				title: `Сервіс systemd ${unit}`,
				code: `${unitDirectory}/${unit}\n${content}\nsystemctl daemon-reload${request.autostart ? `\nsystemctl enable ${unit}` : ''}`,
				run: async () => {
					await writeFile(`${unitDirectory}/${unit}`, content, { mode: 0o644 });
					await this.systemd.action('daemon-reload');
					if (request.autostart) {
						await this.systemd.action('enable', unit);
					}
				},
			});
			const canStart = request.kind !== 'docker' || request.compose.trim() !== '' || (request.repo !== '' && !request.repo.startsWith('git@'));
			const hasCode = (request.kind !== 'node' && request.kind !== 'custom') || (request.repo !== '' && !request.repo.startsWith('git@'));
			steps.push({
				title: 'Запустити',
				code: canStart && hasCode ? `systemctl start ${unit}` : '# запуститься після першого деплою або завантаження файлів',
				skip: () => !(canStart && hasCode),
				run: async () => {
					await this.systemd.action('start', unit);
				},
			});
		}

		if (request.openFirewall && record.ports.length > 0) {
			const protocol = request.kind === 'cs2' ? 'any' : 'tcp';
			steps.push({
				title: `Відкрити порт ${request.port} у файрволі`,
				code: `ufw allow in${protocol === 'any' ? '' : ' proto tcp'} from any to any port ${request.port} comment '${request.name}'`,
				run: async () => {
					await this.firewall.add({ action: 'allow', direction: 'in', port: String(request.port), protocol, source: 'any', comment: request.name, project: request.name, isEnabled: true });
				},
			});
		}

		if (isPreview && request.domain !== '') {
			steps.push({ title: `Домен ${request.domain}`, code: `# nginx: ${request.domain} → ${record.web?.kind === 'proxy' ? `127.0.0.1:${request.port}` : `${app}/public`}${request.https ? '\n# сертифікат Let\'s Encrypt і переадресація на https://' : ''}`, run: () => Promise.resolve() });
		}
		return steps;
	}

	private async installPaper(record: ProjectRecord, request: CreateProjectRequest, log: (line: string) => void): Promise<string> {
		const api = 'https://api.papermc.io/v2/projects/paper';
		const project = await (await fetch(api, { signal: AbortSignal.timeout(20_000) })).json() as { versions: string[] };
		const version = project.versions.at(-1)!;
		const builds = await (await fetch(`${api}/versions/${version}/builds`, { signal: AbortSignal.timeout(20_000) })).json() as { builds: { build: number; channel: string; downloads: { application: { name: string; sha256: string } } }[] };
		const build = builds.builds.filter((item) => item.channel === 'default').at(-1) ?? builds.builds.at(-1)!;
		log(`Paper ${version}, збірка ${build.build}`);
		const response = await fetch(`${api}/versions/${version}/builds/${build.build}/downloads/${build.downloads.application.name}`, { signal: AbortSignal.timeout(300_000) });
		const jar = Buffer.from(await response.arrayBuffer());
		if (createHash('sha256').update(jar).digest('hex') !== build.downloads.application.sha256) {
			throw new Error('Контрольна сума paper.jar не збігається');
		}
		const server = `${record.directory}/server`;
		await this.writeOwned(record, `${server}/paper.jar`, jar);
		await this.writeOwned(record, `${server}/eula.txt`, 'eula=true\n');
		await this.writeOwned(record, `${server}/server.properties`, minecraftProperties(request));
		return `paper.jar ${Math.round(jar.length / 1e6)} МБ`;
	}

	private async fetchCode(project: ProjectRecord): Promise<string> {
		const app = project.kind === 'minecraft' || project.kind === 'cs2' ? `${project.directory}/app` : project.appDirectory;
		const hasGit = await access(join(app, '.git')).then(() => true, () => false);
		if (hasGit) {
			await this.runAs(project, 'git', ['-C', app, 'fetch', '--depth', '50', 'origin', project.branch], { timeoutMs: 600_000 });
			await this.runAs(project, 'git', ['-C', app, 'reset', '--hard', `origin/${project.branch}`]);
		} else {
			const leftovers = await readdir(app).catch(() => []);
			if (leftovers.length > 0) {
				throw new Error(`Тека ${app} не порожня й не є git-репозиторієм: перенесіть файли й повторіть`);
			}
			await rm(app, { recursive: true, force: true });
			await this.runAs(project, 'git', ['clone', '--branch', project.branch, '--depth', '50', '--', project.repo!, app], { timeoutMs: 600_000 });
		}
		return this.recordDeploy(project);
	}

	private async recordDeploy(project: ProjectRecord): Promise<string> {
		const { stdout } = await this.runAs(project, 'git', ['-C', project.appDirectory, 'log', '-1', '--format=%h %s']);
		const commit = stdout.trim().split(' ')[0] ?? '';
		const fresh = readProject(this.database, project.name);
		if (fresh) {
			writeProject(this.database, { ...fresh, lastDeploy: { commit, at: new Date().toISOString() } });
		}
		return stdout.trim();
	}

	private async build(project: ProjectRecord): Promise<string> {
		const [program, ...args] = project.buildCommand.split(/\s+/);
		const { stdout, stderr } = await this.runner.run('runuser', ['-u', project.user, '--', program, ...args], { cwd: project.appDirectory, env: { HOME: project.directory }, timeoutMs: 1800_000, maxBuffer: 64 * 1024 * 1024 });
		return `${stdout}${stderr}`.split('\n').filter(Boolean).slice(-6).join('\n');
	}

	// A program run as the project's user, with its home and git over SSH that trusts a new host once.
	private runAs(project: Pick<ProjectRecord, 'user' | 'directory'>, program: 'git' | 'steamcmd' | 'ssh-keygen', args: string[], options: { timeoutMs?: number } = {}) {
		return this.runner.run('runuser', ['-u', project.user, '--', program, ...args], { env: { HOME: project.directory, GIT_SSH_COMMAND: gitSsh }, timeoutMs: options.timeoutMs ?? 120_000, maxBuffer: 64 * 1024 * 1024 });
	}

	private async writeOwned(project: Pick<ProjectRecord, 'user'>, file: string, content: string | Buffer) {
		await writeFile(file, content, { mode: 0o644 });
		const account = await this.accounts.find(project.user);
		if (account) {
			await chown(file, account.uid, account.gid);
		}
	}

	private async chownTree(project: Pick<ProjectRecord, 'user'>, path: string) {
		const account = await this.accounts.find(project.user);
		if (!account) {
			return;
		}
		await chown(path, account.uid, account.gid);
		for (const entry of await readdir(path, { withFileTypes: true, recursive: true })) {
			await chown(join(entry.parentPath, entry.name), account.uid, account.gid).catch(() => undefined);
		}
	}

	private async phpVersion(): Promise<string | null> {
		const versions = (await readdir('/etc/php').catch(() => [])).filter((version) => /^\d+\.\d+$/.test(version));
		for (const version of versions.sort().reverse()) {
			if (await access(`/etc/php/${version}/fpm/pool.d`).then(() => true, () => false)) {
				return version;
			}
		}
		return null;
	}

	// Removes what a project consists of; each part separately, so one failure doesn't leave the rest.
	private async cleanup(project: ProjectRecord, removeFiles: boolean) {
		const attempt = async (what: string, action: () => Promise<unknown>) => {
			await action().catch((error: unknown) => this.logger.warn(`${project.name}: ${what}: ${String(error)}`));
		};
		if (project.unit) {
			const unit = project.unit;
			await attempt('зупинка сервісу', () => this.runner.run('systemctl', ['disable', '--now', '--', unit], { timeoutMs: 90_000 }));
			await attempt('файл сервісу', () => rm(`${unitDirectory}/${unit}`, { force: true }));
			await attempt('daemon-reload', () => this.systemd.action('daemon-reload'));
		}
		if (project.kind === 'php') {
			const version = await this.phpVersion();
			if (version) {
				await attempt('пул PHP', () => rm(`/etc/php/${version}/fpm/pool.d/${project.name}.conf`, { force: true }));
				await attempt('reload php-fpm', () => this.systemd.action('reload', `php${version}-fpm.service`));
			}
		}
		await attempt('домени', () => this.domains.removeProjectDomains(project.name));
		await attempt('файрвол', () => this.firewall.removeProjectRules(project.name));
		if (await this.accounts.find(project.user)) {
			await attempt('користувач', () => this.runner.run('userdel', removeFiles ? ['--remove', project.user] : [project.user]));
		}
		if (removeFiles) {
			await attempt('тека', () => rm(project.directory, { recursive: true, force: true }));
		}
		this.database.run('DELETE FROM domains WHERE project = ?', project.name);
		this.database.run('DELETE FROM projects WHERE name = ?', project.name);
	}
}
