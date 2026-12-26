import type { IconType } from 'react-icons';
import { TbAppWindow, TbBrandDocker, TbBrandHtml5, TbBrandMinecraft, TbBrandNodejs, TbBrandPhp, TbCopy, TbDeviceGamepad2, TbExternalLink, TbFolder, TbGitBranch, TbKey, TbLogs, TbPlayerPlay, TbPlayerStop, TbPlus, TbRocket, TbRotateClockwise, TbSearch, TbTerminal2, TbTrash, TbTrashX, TbWorldPlus } from 'react-icons/tb';
import { Link, useNavigate } from 'react-router';
import type { Project, ProjectKind, ProjectState } from 'swebpanel-shared';
import { useDeployKey, useDeployProject, useProjectAction, useProjects, useRemoveProject } from '../../api/projects';
import ActionsMenu from '../../components/ActionsMenu';
import type { MenuEntry } from '../../components/ActionsMenu';
import { useConfirm } from '../../components/confirm/context';
import { useNotify } from '../../components/notifications/context';
import EmptyState from '../../components/states/EmptyState';
import ErrorState from '../../components/states/ErrorState';
import SkeletonCards from '../../components/states/SkeletonCards';
import { useSearchParam } from '../../hooks/useSearchParam';
import { formatBytes, formatDateTime } from '../../utils/format';

// A project is anything hosted on the server: a site, an app, a game server or a container.
// Each one runs as its own Linux user, from its own directory, as a systemd service.
const runtimes: Record<ProjectKind, { label: string; icon: IconType; tone: string }> = {
	php: { label: 'PHP', icon: TbBrandPhp, tone: 'bg-secondary/15 text-secondary' },
	node: { label: 'Node.js', icon: TbBrandNodejs, tone: 'bg-success/15 text-success' },
	static: { label: 'Статичний', icon: TbBrandHtml5, tone: 'bg-warning/15 text-warning' },
	custom: { label: 'Застосунок', icon: TbAppWindow, tone: 'bg-primary/15 text-primary' },
	docker: { label: 'Docker Compose', icon: TbBrandDocker, tone: 'bg-info/15 text-info' },
	cs2: { label: 'Counter-Strike 2', icon: TbDeviceGamepad2, tone: 'bg-accent/15 text-accent' },
	minecraft: { label: 'Minecraft (Paper)', icon: TbBrandMinecraft, tone: 'bg-success/15 text-success' },
};

const categoryValues = ['all', 'web', 'game', 'docker'] as const;

const categories: { id: typeof categoryValues[number]; title: string }[] = [
	{ id: 'all', title: 'Усі' },
	{ id: 'web', title: 'Сайти та застосунки' },
	{ id: 'game', title: 'Ігрові сервери' },
	{ id: 'docker', title: 'Docker' },
];

const statusView: Record<ProjectState, { label: string; status: string; badge: string }> = {
	running: { label: 'Працює', status: 'status-success', badge: 'badge-success' },
	stopped: { label: 'Зупинено', status: 'bg-base-content/30', badge: 'badge-ghost text-base-content/60' },
	failed: { label: 'Помилка', status: 'status-error', badge: 'badge-error' },
	static: { label: 'Через nginx', status: 'status-info', badge: 'badge-info' },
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

function IconButton({ label, icon: Icon, onClick, to, isDisabled = false }: { label: string; icon: IconType; onClick?: () => void; to?: string; isDisabled?: boolean }) {
	if (to) {
		return (
			<Link to={to} className="btn btn-neutral btn-xs btn-square" aria-label={label} title={label}>
				<Icon className="size-3.5" />
			</Link>
		);
	}
	return (
		<button className="btn btn-neutral btn-xs btn-square" aria-label={label} title={label} disabled={isDisabled} onClick={onClick}>
			<Icon className="size-3.5" />
		</button>
	);
}

function address(project: Project): { label: string; href?: string } {
	if (project.domains.length > 0) {
		return { label: project.domains[0], href: `https://${project.domains[0]}` };
	}
	const publicPort = project.ports.find((port) => port.isPublic);
	if (publicPort) {
		return { label: `${window.location.hostname}:${publicPort.port}` };
	}
	const port = project.ports[0];
	return { label: port ? `127.0.0.1:${port.port}` : project.directory };
}

function ProjectCard({ project }: { project: Project }) {
	const runtime = runtimes[project.kind];
	const status = statusView[project.state];
	const isRunning = project.state === 'running';
	const target = address(project);
	const action = useProjectAction();
	const deploy = useDeployProject();
	const deployKey = useDeployKey();
	const remove = useRemoveProject();
	const confirm = useConfirm();
	const notify = useNotify();
	const navigate = useNavigate();

	function act(verb: 'start' | 'stop' | 'restart') {
		const titles = { start: 'запущено', stop: 'зупинено', restart: 'перезапущено' };
		action.mutate({ name: project.name, action: verb }, { onSuccess: () => notify({ type: 'success', title: `Проект ${project.name} ${titles[verb]}` }) });
	}

	function copyAddress() {
		void navigator.clipboard.writeText(target.label).then(() => notify({ type: 'info', title: 'Адресу скопійовано', message: target.label }));
	}

	function showDeployKey() {
		deployKey.mutate(project.name, {
			onSuccess: ({ publicKey }) => {
				void navigator.clipboard.writeText(publicKey).catch(() => undefined);
				notify({ type: 'info', title: 'Ключ скопійовано: додайте його в Deploy keys репозиторію', message: publicKey });
			},
		});
	}

	async function handleRemove(removeFiles: boolean) {
		const message = removeFiles
			? `Буде видалено сервіс, домени, правила файрвола, користувача ${project.user} і всі файли в ${project.directory}. Цього не скасувати.`
			: `Буде видалено сервіс, домени, правила файрвола й користувача ${project.user}. Файли в ${project.directory} залишаться.`;
		if (await confirm({ title: `Видалити проект ${project.name}?`, message, typeToConfirm: project.name, confirmLabel: 'Видалити' })) {
			remove.mutateAsync({ name: project.name, removeFiles }).then(() => notify({ type: 'success', title: `Проект ${project.name} видалено` }), () => undefined);
		}
	}

	const menuItems: MenuEntry[] = [
		{ label: 'Додати домен', icon: TbWorldPlus, to: `/domains/new?project=${project.name}`, isDisabled: project.category === 'game' },
		{ label: 'Ключ для git (deploy key)', icon: TbKey, onSelect: showDeployKey, isDisabled: project.repo === null },
		null,
		{ label: 'Видалити (залишити файли)', icon: TbTrash, isDanger: true, onSelect: () => void handleRemove(false) },
		{ label: 'Видалити разом з файлами', icon: TbTrashX, isDanger: true, onSelect: () => void handleRemove(true) },
	];

	return (
		<article className={`flex flex-col gap-4 p-4 rounded-box border bg-base-300 hover:border-base-content/25 ${project.state === 'failed' ? 'border-error/40' : 'border-base-content/10'}`}>
			<header className="flex items-start gap-3">
				<div className={`grid place-items-center size-10 shrink-0 rounded-field ${runtime.tone}`}>
					<RuntimeIcon icon={runtime.icon} />
				</div>
				<div className="flex-1 min-w-0">
					<h2 className="font-semibold truncate">{project.name}</h2>
					<div className="text-xs text-base-content/50 truncate">{project.title === project.name ? runtime.label : `${runtime.label} · ${project.title}`}</div>
				</div>
				<span className={`badge badge-soft badge-sm ${status.badge}`}>
					<span aria-hidden="true" className={`status ${status.status}`} />
					{status.label}
				</span>
			</header>

			<div className="flex items-center gap-2 px-3 py-2 rounded-field bg-base-200 text-sm">
				{target.href
					? (
							<a href={target.href} target="_blank" rel="noreferrer" className="flex flex-1 min-w-0 items-center gap-1 font-mono hover:text-primary">
								<span className="truncate">{target.label}</span>
								<TbExternalLink className="size-3.5 shrink-0" />
							</a>
						)
					: <span className="flex-1 min-w-0 truncate font-mono">{target.label}</span>}
				<button className="btn btn-ghost btn-xs btn-square" aria-label={`Копіювати адресу ${target.label}`} title="Копіювати адресу" onClick={copyAddress}>
					<TbCopy className="size-3.5" />
				</button>
			</div>

			<dl className="grid grid-cols-2 gap-x-4 gap-y-2">
				<Detail label="Користувач">{project.user}</Detail>
				<Detail label="Сервіс">{project.unit ?? 'nginx'}</Detail>
				<Detail label="Тека">{project.directory}</Detail>
				<Detail label="Порти">{project.ports.length > 0 ? project.ports.map((port) => `${port.port}/${port.protocol}${port.isPublic ? '' : ' (лок.)'}`).join(', ') : '—'}</Detail>
				{project.repo && (
					<Detail label="Останній деплой">
						<span className="inline-flex items-center gap-1" title={project.repo}>
							<TbGitBranch className="size-3" />
							{project.branch}
							{project.lastDeploy ? ` · ${project.lastDeploy.commit} · ${formatDateTime(project.lastDeploy.at)}` : ' · ще не було'}
						</span>
					</Detail>
				)}
			</dl>

			{project.resources && (
				<div className="flex gap-4 text-xs text-base-content/60 tabular-nums">
					<span>{`RAM ${formatBytes(project.resources.memory)}`}</span>
					<span>{`CPU ${Math.round(project.resources.cpuSeconds)} с від запуску`}</span>
				</div>
			)}

			<footer className="flex items-center gap-1 mt-auto pt-3 border-t border-base-content/10">
				{project.unit && (
					<>
						<IconButton label={isRunning ? 'Зупинити' : 'Запустити'} icon={isRunning ? TbPlayerStop : TbPlayerPlay} isDisabled={action.isPending} onClick={() => act(isRunning ? 'stop' : 'start')} />
						<IconButton label="Перезапустити" icon={TbRotateClockwise} isDisabled={action.isPending} onClick={() => act('restart')} />
						<div className="divider divider-horizontal mx-0.5" />
					</>
				)}
				<IconButton label="Термінал" icon={TbTerminal2} to={`/terminal?cwd=${encodeURIComponent(project.directory)}`} />
				<IconButton label="Файли" icon={TbFolder} to={`/file-manager?path=${encodeURIComponent(project.directory)}`} />
				{project.unit && <IconButton label="Журнал" icon={TbLogs} to={`/logs?source=${encodeURIComponent(project.unit.replace(/\.service$/, ''))}`} />}
				{project.repo && (
					<button className="btn btn-neutral btn-xs ml-auto" disabled={deploy.isPending} onClick={() => deploy.mutate(project.name, { onSuccess: ({ jobId }) => void navigate(`/jobs/${jobId}`) })}>
						<TbRocket className="size-3.5" />
						Деплой
					</button>
				)}
				<div className={project.repo ? '' : 'ml-auto'}>
					<ActionsMenu label={`Інші дії для ${project.name}`} items={menuItems} />
				</div>
			</footer>
		</article>
	);
}

export default function ProjectsPage() {
	const { data, isPending, isLoadingError, error, refetch } = useProjects();
	const [category, setCategory] = useSearchParam<typeof categoryValues[number]>('category', 'all', categoryValues);
	const [query, setQuery] = useSearchParam<string>('q', '');
	const projects = data ?? [];
	const needle = query.trim().toLowerCase();
	const visible = projects.filter((project) => (category === 'all' || project.category === category) && (needle === '' || [project.name, project.title, ...project.domains].some((text) => text.toLowerCase().includes(needle))));
	const count = (id: typeof categoryValues[number]) => (id === 'all' ? projects.length : projects.filter((project) => project.category === (id)).length);

	let content: React.ReactNode;
	if (isLoadingError) {
		content = <ErrorState message={error.message} onRetry={() => void refetch()} />;
	} else if (isPending) {
		content = <div className="p-4 grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-4"><SkeletonCards count={6} /></div>;
	} else if (visible.length === 0) {
		const action = <Link to="/projects/new" className="btn btn-primary btn-sm"><TbPlus className="size-4" />Новий проект</Link>;
		content = <EmptyState icon={TbRocket} title={projects.length === 0 ? 'Проектів ще немає' : 'Нічого не знайдено'} description={projects.length === 0 ? 'Сайт, застосунок, ігровий сервер чи Docker-стек: кожен отримає свого користувача, теку, сервіс і порт.' : undefined} action={projects.length === 0 ? action : undefined} />;
	} else {
		content = (
			<div className="p-4 grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-4">
				{visible.map((project) => <ProjectCard key={project.name} project={project} />)}
			</div>
		);
	}

	return (
		<div className="bg-base-200 border-base-300 rounded-box h-full border p-4 flex flex-col min-h-0">
			<div className="flex flex-col flex-1 min-h-0 rounded-box border border-base-content/10 bg-base-300/40 overflow-hidden">
				<div className="flex items-center gap-2 p-2 bg-base-200/60">
					<div className="join">
						{categories.map((item) => (
							<button key={item.id} className={`btn btn-sm join-item ${category === item.id ? 'btn-primary' : 'btn-neutral'}`} aria-pressed={category === item.id} onClick={() => setCategory(item.id)}>
								{item.title}
								<span className="opacity-60 tabular-nums">{count(item.id)}</span>
							</button>
						))}
					</div>

					<label className="input input-sm w-56 ml-auto bg-base-300">
						<TbSearch className="size-4 opacity-50" />
						<input type="search" placeholder="Пошук проекту" value={query} onChange={(event) => setQuery(event.target.value)} />
					</label>

					<Link to="/projects/new" className="btn btn-primary btn-sm">
						<TbPlus className="size-4" />
						Новий проект
					</Link>
				</div>

				<div className="flex-1 min-h-0 overflow-auto">{content}</div>

				<footer className="flex items-center gap-4 px-4 h-8 border-t border-base-content/10 text-xs text-base-content/60">
					<span>{`${projects.length} проектів`}</span>
					<span>{`${projects.filter((project) => project.state === 'running').length} працюють`}</span>
					{projects.some((project) => project.state === 'failed') && <span className="text-error">{`${projects.filter((project) => project.state === 'failed').length} з помилкою`}</span>}
				</footer>
			</div>
		</div>
	);
}
