import type { IconType } from 'react-icons';
import { TbBrandDocker, TbBrandHtml5, TbBrandMinecraft, TbBrandNodejs, TbBrandPhp, TbCopy, TbDeviceGamepad2, TbDots, TbExternalLink, TbFolder, TbGitBranch, TbLogs, TbPlayerPlay, TbPlayerStop, TbPlus, TbRocket, TbRotateClockwise, TbSearch, TbTerminal2, TbUsers } from 'react-icons/tb';
import { Link } from 'react-router';

// Static mock data: the page is design-only for now, there is no backend connection yet.
// A project is anything hosted on the server: a site, an app, a game server or a container.
// Each one runs as its own Linux user, from its own directory, as a systemd service.
type ProjectStatus = 'running' | 'stopped' | 'failed';
type ProjectCategory = 'web' | 'game' | 'docker';

interface Project {
	name: string;
	category: ProjectCategory;
	runtime: { label: string; icon: IconType; tone: string };
	status: ProjectStatus;
	user: string;
	directory: string;
	service: string;
	ports: string[];
	address: { label: string; href?: string };
	resources?: { cpu: string; memory: string; disk: string };
	deploy?: { branch: string; commit: string; date: string };
	game?: { players: number; maxPlayers: number; map: string };
}

const runtimes = {
	php: { label: 'PHP 8.3', icon: TbBrandPhp, tone: 'bg-secondary/15 text-secondary' },
	node: { label: 'Node.js 22', icon: TbBrandNodejs, tone: 'bg-success/15 text-success' },
	static: { label: 'Статичний', icon: TbBrandHtml5, tone: 'bg-warning/15 text-warning' },
	docker: { label: 'Docker Compose', icon: TbBrandDocker, tone: 'bg-info/15 text-info' },
	cs2: { label: 'Counter-Strike 2', icon: TbDeviceGamepad2, tone: 'bg-accent/15 text-accent' },
	minecraft: { label: 'Minecraft Paper 1.21', icon: TbBrandMinecraft, tone: 'bg-success/15 text-success' },
};

const projects: Project[] = [
	{
		name: 'example.com',
		category: 'web',
		runtime: runtimes.php,
		status: 'running',
		user: 'deploy',
		directory: '/var/www/example.com',
		service: 'php8.3-fpm',
		ports: ['443'],
		address: { label: 'example.com', href: 'https://example.com' },
		resources: { cpu: '0.4%', memory: '142 МБ', disk: '1.8 ГБ' },
		deploy: { branch: 'main', commit: 'a1c9e42', date: '14.12 09:12' },
	},
	{
		name: 'example-api',
		category: 'web',
		runtime: runtimes.node,
		status: 'failed',
		user: 'deploy',
		directory: '/var/www/api.example.com',
		service: 'example-api',
		ports: ['4000'],
		address: { label: 'api.example.com', href: 'https://api.example.com' },
		deploy: { branch: 'main', commit: '7f3d0b1', date: '16.12 16:58' },
	},
	{
		name: 'cs2',
		category: 'game',
		runtime: runtimes.cs2,
		status: 'running',
		user: 'cs2',
		directory: '/srv/cs2',
		service: 'cs2-server',
		ports: ['27015/udp', '27015/tcp'],
		address: { label: '203.0.113.24:27015' },
		resources: { cpu: '38%', memory: '2.9 ГБ', disk: '38.6 ГБ' },
		game: { players: 8, maxPlayers: 16, map: 'de_dust2' },
	},
	{
		name: 'minecraft',
		category: 'game',
		runtime: runtimes.minecraft,
		status: 'stopped',
		user: 'minecraft',
		directory: '/srv/minecraft',
		service: 'minecraft',
		ports: ['25565/tcp'],
		address: { label: '203.0.113.24:25565' },
		resources: { cpu: '—', memory: '—', disk: '4.1 ГБ' },
		game: { players: 0, maxPlayers: 20, map: 'world' },
	},
	{
		name: 'monitoring',
		category: 'docker',
		runtime: runtimes.docker,
		status: 'running',
		user: 'deploy',
		directory: '/srv/monitoring',
		service: 'docker compose',
		ports: ['3001'],
		address: { label: 'grafana.example.com', href: 'https://grafana.example.com' },
		resources: { cpu: '1.1%', memory: '318 МБ', disk: '2.4 ГБ' },
	},
	{
		name: 'docs',
		category: 'web',
		runtime: runtimes.static,
		status: 'running',
		user: 'deploy',
		directory: '/var/www/docs.example.com',
		service: 'nginx',
		ports: ['443'],
		address: { label: 'docs.example.com', href: 'https://docs.example.com' },
		deploy: { branch: 'main', commit: '4b06f19', date: '02.12 11:05' },
	},
];

const categories: { id: 'all' | ProjectCategory; title: string }[] = [
	{ id: 'all', title: 'Усі' },
	{ id: 'web', title: 'Сайти та застосунки' },
	{ id: 'game', title: 'Ігрові сервери' },
	{ id: 'docker', title: 'Docker' },
];

const statusView: Record<ProjectStatus, { label: string; status: string; badge: string }> = {
	running: { label: 'Працює', status: 'status-success', badge: 'badge-success' },
	stopped: { label: 'Зупинено', status: 'bg-base-content/30', badge: 'badge-ghost text-base-content/60' },
	failed: { label: 'Помилка', status: 'status-error', badge: 'badge-error' },
};

function RuntimeIcon({ icon: Icon }: { icon: IconType }) {
	return <Icon className="size-5" />;
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
	return (
		<div className="min-w-0">
			<dt className="text-xs text-base-content/40">{label}</dt>
			<dd className="font-mono text-xs text-base-content/80 truncate">{children}</dd>
		</div>
	);
}

function IconButton({ label, icon: Icon }: { label: string; icon: IconType }) {
	return (
		<button className="btn btn-neutral btn-xs btn-square" aria-label={label} title={label}>
			<Icon className="size-3.5" />
		</button>
	);
}

function ProjectCard({ project }: { project: Project }) {
	const status = statusView[project.status];
	const isRunning = project.status === 'running';

	return (
		<article className={`flex flex-col gap-4 p-4 rounded-box border bg-base-300 hover:border-base-content/25 ${project.status === 'failed' ? 'border-error/40' : 'border-base-content/10'}`}>
			<header className="flex items-start gap-3">
				<div className={`grid place-items-center size-10 shrink-0 rounded-field ${project.runtime.tone}`}>
					<RuntimeIcon icon={project.runtime.icon} />
				</div>
				<div className="flex-1 min-w-0">
					<h2 className="font-semibold truncate">{project.name}</h2>
					<div className="text-xs text-base-content/50">{project.runtime.label}</div>
				</div>
				<span className={`badge badge-soft badge-sm ${status.badge}`}>
					<span aria-hidden="true" className={`status ${status.status}`} />
					{status.label}
				</span>
			</header>

			<div className="flex items-center gap-2 px-3 py-2 rounded-field bg-base-200 text-sm">
				{project.address.href
					? (
							<a href={project.address.href} target="_blank" rel="noreferrer" className="flex flex-1 min-w-0 items-center gap-1 font-mono hover:text-primary">
								<span className="truncate">{project.address.label}</span>
								<TbExternalLink className="size-3.5 shrink-0" />
							</a>
						)
					: <span className="flex-1 min-w-0 truncate font-mono">{project.address.label}</span>}
				{project.game && (
					<span className="flex items-center gap-1 text-xs text-base-content/60 tabular-nums">
						<TbUsers className="size-3.5" />
						{project.game.players}
						/
						{project.game.maxPlayers}
					</span>
				)}
				<button className="btn btn-ghost btn-xs btn-square" aria-label={`Копіювати адресу ${project.address.label}`} title="Копіювати адресу">
					<TbCopy className="size-3.5" />
				</button>
			</div>

			<dl className="grid grid-cols-2 gap-x-4 gap-y-2">
				<Detail label="Користувач">{project.user}</Detail>
				<Detail label="Сервіс">{project.service}</Detail>
				<Detail label="Тека">{project.directory}</Detail>
				<Detail label="Порти">{project.ports.join(', ')}</Detail>
				{project.game && <Detail label="Мапа / світ">{project.game.map}</Detail>}
				{project.deploy && (
					<Detail label="Останній деплой">
						<span className="inline-flex items-center gap-1">
							<TbGitBranch className="size-3" />
							{project.deploy.branch}
							{' · '}
							{project.deploy.commit}
							{' · '}
							{project.deploy.date}
						</span>
					</Detail>
				)}
			</dl>

			{project.resources && (
				<div className="flex gap-4 text-xs text-base-content/60 tabular-nums">
					<span>
						{'CPU '}
						{project.resources.cpu}
					</span>
					<span>
						{'RAM '}
						{project.resources.memory}
					</span>
					<span className="ml-auto">
						{'Диск '}
						{project.resources.disk}
					</span>
				</div>
			)}

			<footer className="flex items-center gap-1 mt-auto pt-3 border-t border-base-content/10">
				<IconButton label={isRunning ? 'Зупинити' : 'Запустити'} icon={isRunning ? TbPlayerStop : TbPlayerPlay} />
				<IconButton label="Перезапустити" icon={TbRotateClockwise} />
				<div className="divider divider-horizontal mx-0.5" />
				<IconButton label={project.category === 'game' ? 'Консоль сервера' : 'Термінал'} icon={TbTerminal2} />
				<IconButton label="Файли" icon={TbFolder} />
				<IconButton label="Журнал" icon={TbLogs} />
				{project.deploy && (
					<button className="btn btn-neutral btn-xs ml-auto">
						<TbRocket className="size-3.5" />
						Деплой
					</button>
				)}
				<button className={`btn btn-ghost btn-xs btn-square ${project.deploy ? '' : 'ml-auto'}`} aria-label={`Інші дії для ${project.name}`} title="Інші дії">
					<TbDots className="size-4" />
				</button>
			</footer>
		</article>
	);
}

export default function ProjectsPage() {
	return (
		<div className="bg-base-200 border-base-300 rounded-box h-full border p-4 flex flex-col min-h-0">
			<div className="flex flex-col flex-1 min-h-0 rounded-box border border-base-content/10 bg-base-300/40 overflow-hidden">
				<div className="flex items-center gap-2 p-2 bg-base-200/60">
					<div className="join">
						{categories.map((category) => (
							<button key={category.id} className={`btn btn-sm join-item ${category.id === 'all' ? 'btn-primary' : 'btn-neutral'}`} aria-pressed={category.id === 'all'}>
								{category.title}
								<span className="opacity-60 tabular-nums">{category.id === 'all' ? projects.length : projects.filter((project) => project.category === category.id).length}</span>
							</button>
						))}
					</div>

					<label className="input input-sm w-56 ml-auto bg-base-300">
						<TbSearch className="size-4 opacity-50" />
						<input type="search" placeholder="Пошук проекту" />
					</label>

					<Link to="/projects/new" className="btn btn-primary btn-sm">
						<TbPlus className="size-4" />
						Новий проект
					</Link>
				</div>

				<div className="flex-1 min-h-0 overflow-auto p-4">
					<div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-4">
						{projects.map((project) => <ProjectCard key={project.name} project={project} />)}
					</div>
				</div>

				<footer className="flex items-center gap-4 px-4 h-8 border-t border-base-content/10 text-xs text-base-content/60">
					<span>
						{projects.length}
						{' проектів'}
					</span>
					<span>
						{projects.filter((project) => project.status === 'running').length}
						{' працюють'}
					</span>
					<span className="text-error">
						{projects.filter((project) => project.status === 'failed').length}
						{' з помилкою'}
					</span>
				</footer>
			</div>
		</div>
	);
}
