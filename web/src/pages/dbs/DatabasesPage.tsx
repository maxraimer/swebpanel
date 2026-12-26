import type { IconType } from 'react-icons';
import { TbAlertTriangle, TbBrandMysql, TbDatabase, TbDatabaseExport, TbFileDatabase, TbFolder, TbLeaf, TbPlus, TbSearch, TbTrash } from 'react-icons/tb';
import { Link } from 'react-router';
import type { Database, DbEngine, DbServer } from 'swebpanel-shared';
import { dumpUrl, sqliteDownloadUrl, useDatabases, useRemoveDatabase, useSetDatabaseProject, useSetDbServerRunning } from '../../api/databases';
import { useProjects } from '../../api/projects';
import ActionsMenu from '../../components/ActionsMenu';
import { useConfirm } from '../../components/confirm/context';
import { useNotify } from '../../components/notifications/context';
import EmptyState from '../../components/states/EmptyState';
import ErrorState from '../../components/states/ErrorState';
import SkeletonRows from '../../components/states/SkeletonRows';
import { useSearchParam } from '../../hooks/useSearchParam';
import { formatBytes } from '../../utils/format';

type EngineFilter = 'all' | Database['engine'];

const engines: Record<Database['engine'], { label: string; icon: IconType; badge: string }> = {
	postgres: { label: 'PostgreSQL', icon: TbDatabase, badge: 'badge-info' },
	mysql: { label: 'MySQL', icon: TbBrandMysql, badge: 'badge-warning' },
	mongo: { label: 'MongoDB', icon: TbLeaf, badge: 'badge-success' },
	sqlite: { label: 'SQLite', icon: TbFileDatabase, badge: 'badge-secondary' },
};

const installHints: Record<DbServer['engine'], string> = {
	postgres: 'apt install postgresql',
	mysql: 'apt install mariadb-server',
	mongo: 'apt install mongodb-org',
};

function EngineBadge({ engine }: { engine: Database['engine'] }) {
	const view = engines[engine];
	const Icon = view.icon;

	return (
		<span className={`badge badge-soft badge-sm ${view.badge}`}>
			<Icon className="size-3.5" />
			{view.label}
		</span>
	);
}

// The last two folders are enough to recognize a file; the whole path is in the tooltip.
function shortPath(path: string): string {
	const parts = path.split('/').filter(Boolean);
	return parts.length > 3 ? `…/${parts.slice(-2).join('/')}` : path;
}

function Muted() {
	return <span className="text-base-content/30">—</span>;
}

function DatabaseRow({ database }: { database: Database }) {
	const remove = useRemoveDatabase();
	const setProject = useSetDatabaseProject();
	const { data: projects } = useProjects();
	const confirm = useConfirm();
	const notify = useNotify();
	const folder = database.file ? database.file.slice(0, database.file.lastIndexOf('/')) : null;

	async function handleRemove() {
		if (database.engine === 'sqlite') {
			return;
		}
		const engine = database.engine;
		const message = `База і її користувач ${database.owner} будуть видалені разом з усіма даними. Перед цим варто зберегти дамп.`;
		if (await confirm({ title: `Видалити базу ${database.name}?`, message, typeToConfirm: database.name })) {
			remove.mutateAsync({ engine, name: database.name }).then(() => notify({ type: 'success', title: `Базу ${database.name} видалено` }), () => undefined);
		}
	}

	const menuItems = database.engine === 'sqlite'
		? [{ label: 'Відкрити теку', icon: TbFolder, to: `/file-manager?path=${encodeURIComponent(folder ?? '/')}` }]
		: [{ label: 'Видалити', icon: TbTrash, isDanger: true, onSelect: () => void handleRemove() }];
	const download = database.engine === 'sqlite' ? sqliteDownloadUrl(database.file ?? '') : dumpUrl(database.engine, database.name);

	return (
		<tr className="group hover:bg-base-content/5">
			<td>
				<div className="font-mono">{database.name}</div>
				{folder && <div className="font-mono text-xs text-base-content/40" title={database.file ?? undefined}>{shortPath(folder)}</div>}
			</td>
			<td>
				<EngineBadge engine={database.engine} />
			</td>
			<td className="font-mono text-base-content/70">{database.owner}</td>
			<td className="text-base-content/70">
				{database.engine === 'sqlite'
					? (database.project ? <Link to={`/projects?q=${encodeURIComponent(database.project)}`} className="hover:text-primary">{database.project}</Link> : <span className="text-base-content/40">не прив'язана</span>)
					: (
							<select className="select select-xs w-36 bg-base-300" aria-label={`Проєкт бази ${database.name}`} value={database.project ?? ''} disabled={setProject.isPending} onChange={(event) => setProject.mutate({ engine: database.engine as DbEngine, name: database.name, project: event.target.value })}>
								<option value="">не прив'язана</option>
								{(projects ?? []).map((project) => <option key={project.name} value={project.name}>{project.name}</option>)}
							</select>
						)}
			</td>
			<td className="text-right tabular-nums text-base-content/70">{database.size === null ? <Muted /> : formatBytes(database.size)}</td>
			<td className="text-right tabular-nums text-base-content/70">{database.tables ?? <Muted />}</td>
			<td className="text-right tabular-nums text-base-content/70">{database.connections ?? <Muted />}</td>
			<td>
				<div className="flex justify-end gap-1">
					<a href={download} download className="btn btn-neutral btn-xs btn-square" aria-label={`Завантажити ${database.name}`} title={database.engine === 'sqlite' ? 'Завантажити файл бази' : database.engine === 'mongo' ? 'Експорт (mongodump, архів)' : 'Експорт (дамп SQL)'}>
						<TbDatabaseExport className="size-3.5" />
					</a>
					<ActionsMenu label={`Дії для ${database.name}`} items={menuItems} />
				</div>
			</td>
		</tr>
	);
}

function ServerCard({ server }: { server: DbServer }) {
	const setRunning = useSetDbServerRunning();
	const notify = useNotify();

	function handleToggle(isRunning: boolean) {
		setRunning.mutate({ engine: server.engine, isRunning }, { onSuccess: () => notify({ type: 'success', title: `${server.title} ${isRunning ? 'запущено' : 'зупинено'}` }) });
	}

	if (!server.isInstalled) {
		return (
			<div className="flex flex-col gap-1 p-3 rounded-box border border-dashed border-base-content/15">
				<div className="text-sm text-base-content/70">{`${server.title} не встановлено`}</div>
				<div className="font-mono text-xs text-base-content/50">{installHints[server.engine]}</div>
			</div>
		);
	}
	const isRunning = setRunning.isPending ? setRunning.variables.isRunning : server.isRunning;
	return (
		<div className="flex items-center gap-3 p-3 rounded-box border border-base-content/10">
			<span aria-hidden="true" className={`status ${server.isRunning ? 'status-success' : 'bg-base-content/30'}`} />
			<div className="flex-1 min-w-0">
				<div className="text-sm">{`${server.title} ${server.version}`.trim()}</div>
				<div className="text-xs text-base-content/50 truncate">{`127.0.0.1:${server.port} · ${server.isRunning ? 'працює' : 'зупинено'}`}</div>
				{server.note !== '' && <div className="text-xs text-warning">{server.note}</div>}
			</div>
			<input type="checkbox" className="toggle toggle-xs toggle-success" checked={isRunning} disabled={setRunning.isPending} onChange={(event) => handleToggle(event.target.checked)} aria-label={`${server.title} запущено`} />
		</div>
	);
}

export default function DatabasesPage() {
	const { data, isPending, isLoadingError, error, refetch } = useDatabases();
	const [engine, setEngine] = useSearchParam<EngineFilter>('engine', 'all', ['all', 'postgres', 'mysql', 'mongo', 'sqlite']);
	const [query, setQuery] = useSearchParam<string>('q', '');
	const needle = query.trim().toLowerCase();
	const all = data?.databases ?? [];
	const databases = all.filter((database) => (engine === 'all' || database.engine === engine) && (needle === '' || database.name.toLowerCase().includes(needle) || (database.project ?? '').includes(needle)));
	const hasServer = data?.servers.some((server) => server.isInstalled) ?? true;
	const stopped = data?.servers.filter((server) => server.isInstalled && !server.isRunning) ?? [];
	const total = all.reduce((sum, database) => sum + (database.size ?? 0), 0);

	let content: React.ReactNode;
	if (isLoadingError) {
		content = <ErrorState error={error} onRetry={() => void refetch()} />;
	} else if (!isPending && databases.length === 0) {
		const action = <Link to="/dbs/new" className="btn btn-primary btn-sm"><TbPlus className="size-4" />Нова база</Link>;
		const description = hasServer ? 'Панель створить базу з окремим користувачем і запише DATABASE_URL у .env проекту.' : 'Спершу встановіть PostgreSQL або MySQL (MariaDB). Бази SQLite з тек проектів з\'являться тут самі.';
		content = <EmptyState icon={TbDatabase} title={needle || engine !== 'all' ? 'Нічого не знайдено' : 'Баз ще немає'} description={needle ? undefined : description} action={needle || !hasServer ? undefined : action} />;
	} else {
		content = (
			<table className="table table-sm table-pin-rows">
				<thead>
					<tr className="bg-base-300 text-base-content/50">
						<th>Назва</th>
						<th>СУБД</th>
						<th>Власник</th>
						<th>Проект</th>
						<th className="text-right">Розмір</th>
						<th className="text-right">Таблиць</th>
						<th className="text-right">З'єднань</th>
						<th className="w-24" />
					</tr>
				</thead>
				<tbody>
					{isPending && <SkeletonRows columns={8} />}
					{databases.map((database) => <DatabaseRow key={`${database.engine}/${database.file ?? database.name}`} database={database} />)}
				</tbody>
			</table>
		);
	}

	return (
		<div className="bg-base-200 border-base-300 rounded-box h-full border p-4 flex flex-col min-h-0">
			<div className="flex flex-col flex-1 min-h-0 rounded-box border border-base-content/10 bg-base-300 overflow-hidden">
				<div className="flex items-center gap-2 p-2 bg-base-200/60">
					<select className="select select-sm w-44 bg-base-300" value={engine} onChange={(event) => setEngine(event.target.value as EngineFilter)} aria-label="СУБД">
						<option value="all">{`Усі СУБД (${all.length})`}</option>
						{Object.entries(engines).map(([id, view]) => <option key={id} value={id}>{`${view.label} (${all.filter((database) => database.engine === id).length})`}</option>)}
					</select>

					<label className="input input-sm w-56 ml-auto bg-base-300">
						<TbSearch className="size-4 opacity-50" />
						<input type="search" placeholder="Пошук бази" value={query} onChange={(event) => setQuery(event.target.value)} />
					</label>

					<Link to="/dbs/new" className="btn btn-primary btn-sm">
						<TbPlus className="size-4" />
						Нова база
					</Link>
				</div>

				{stopped.length > 0 && (
					<div role="alert" className="alert alert-warning alert-soft rounded-none py-2 text-sm">
						<TbAlertTriangle className="size-4" />
						<span>{`${stopped.map((server) => server.title).join(', ')} зупинено: його бази не показано. Запустіть сервер праворуч.`}</span>
					</div>
				)}

				<div className="flex flex-1 min-h-0">
					<div className="flex-1 min-w-0 overflow-auto">{content}</div>

					<aside className="hidden xl:flex flex-col gap-2 w-80 shrink-0 p-4 border-l border-base-content/10 overflow-auto" aria-label="Сервери баз даних">
						<span className="text-sm font-semibold mb-1">Сервери баз даних</span>
						{data?.servers.map((server) => <ServerCard key={server.engine} server={server} />)}
						<div className="flex items-center gap-3 p-3 rounded-box border border-dashed border-base-content/15">
							<TbFileDatabase className="size-4 text-secondary" />
							<div className="flex-1 min-w-0">
								<div className="text-sm">SQLite</div>
								<div className="text-xs text-base-content/50">{`без сервера · ${all.filter((database) => database.engine === 'sqlite').length} файлів у теках проектів і SQLITE_ROOTS`}</div>
							</div>
						</div>
						<p className="mt-2 text-xs text-base-content/50">Сервери слухають лише 127.0.0.1: зовнішній доступ закритий. Застосунки підключаються через DATABASE_URL.</p>
					</aside>
				</div>

				<footer className="flex items-center gap-4 px-4 h-8 border-t border-base-content/10 text-xs text-base-content/60">
					<span>{`${all.length} баз`}</span>
					<span className="ml-auto">{`Разом ${formatBytes(total)}`}</span>
				</footer>
			</div>
		</div>
	);
}
