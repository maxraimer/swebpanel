import type { IconType } from 'react-icons';
import { TbBrandCouchdb, TbBrandMongodb, TbBrandMysql, TbCopy, TbDatabase, TbDatabaseExport, TbDots, TbExternalLink, TbFileDatabase, TbFolder, TbPlus, TbSearch } from 'react-icons/tb';
import { Link } from 'react-router';

// Static mock data: the page is design-only for now, there is no backend connection yet.
type Engine = 'postgres' | 'mysql' | 'mongodb' | 'sqlite' | 'couchdb';

interface Database {
	name: string;
	engine: Engine;
	owner: string;
	project?: string;
	size: string;
	objects: number;
	connections?: number;
	// SQLite only: the database is a file inside a project directory.
	file?: string;
}

const engines: Record<Engine, { label: string; icon: IconType; badge: string; objects: string }> = {
	postgres: { label: 'PostgreSQL', icon: TbDatabase, badge: 'badge-info', objects: 'таблиць' },
	mysql: { label: 'MySQL', icon: TbBrandMysql, badge: 'badge-warning', objects: 'таблиць' },
	mongodb: { label: 'MongoDB', icon: TbBrandMongodb, badge: 'badge-success', objects: 'колекцій' },
	sqlite: { label: 'SQLite', icon: TbFileDatabase, badge: 'badge-secondary', objects: 'таблиць' },
	couchdb: { label: 'CouchDB', icon: TbBrandCouchdb, badge: 'badge-error', objects: 'документів' },
};

const databases: Database[] = [
	{ name: 'example_prod', engine: 'postgres', owner: 'example', project: 'example.com', size: '2.1 ГБ', objects: 48, connections: 12 },
	{ name: 'example_api', engine: 'postgres', owner: 'example_api', project: 'example-api', size: '840 МБ', objects: 31, connections: 0 },
	{ name: 'grafana', engine: 'postgres', owner: 'grafana', project: 'monitoring', size: '96 МБ', objects: 112, connections: 4 },
	{ name: 'legacy_shop', engine: 'mysql', owner: 'shop', size: '1.4 ГБ', objects: 87, connections: 0 },
	{ name: 'cs2_stats', engine: 'mongodb', owner: 'cs2', project: 'cs2', size: '120 МБ', objects: 6, connections: 2 },
	{ name: 'analytics', engine: 'mongodb', owner: 'analytics', size: '3.2 ГБ', objects: 14, connections: 5 },
	{ name: 'luckperms-sqlite.db', engine: 'sqlite', owner: 'minecraft', project: 'minecraft', size: '2.4 МБ', objects: 9, file: '/srv/minecraft/plugins/LuckPerms/luckperms-sqlite.db' },
	{ name: 'search.db', engine: 'sqlite', owner: 'deploy', project: 'docs', size: '18 МБ', objects: 3, file: '/var/www/docs.example.com/data/search.db' },
	{ name: 'notes', engine: 'couchdb', owner: 'admin', size: '48 МБ', objects: 1240, connections: 1 },
];

const servers = [
	{ name: 'PostgreSQL 16.4', port: ':5432', isRunning: true, detail: '16 з\'єднань · 3 бази' },
	{ name: 'MySQL 8.0.40', port: ':3306', isRunning: false, detail: 'Зупинено' },
	{ name: 'MongoDB 7.0.14', port: ':27017', isRunning: true, detail: '7 з\'єднань · авторизація увімкнена' },
	{ name: 'CouchDB 3.4.2', port: ':5984', isRunning: true, detail: 'вебінтерфейс Fauxton' },
	{ name: 'Redis 7.2.6', port: ':6379', isRunning: true, detail: '1204 ключі · 9.8 МБ' },
];

function EngineBadge({ engine }: { engine: Engine }) {
	const view = engines[engine];
	const Icon = view.icon;

	return (
		<span className={`badge badge-soft badge-sm ${view.badge}`}>
			<Icon className="size-3.5" />
			{view.label}
		</span>
	);
}

function IconButton({ label, icon: Icon }: { label: string; icon: IconType }) {
	return (
		<button className="btn btn-neutral btn-xs btn-square" aria-label={label} title={label}>
			<Icon className="size-3.5" />
		</button>
	);
}

function DatabaseRow({ database }: { database: Database }) {
	const view = engines[database.engine];

	return (
		<tr className="group hover:bg-base-content/5">
			<td>
				<div className="font-mono">{database.name}</div>
				{database.file && <div className="font-mono text-xs text-base-content/40 truncate max-w-md">{database.file}</div>}
			</td>
			<td>
				<EngineBadge engine={database.engine} />
			</td>
			<td className="font-mono text-base-content/70">{database.owner}</td>
			<td className="text-base-content/70">{database.project ?? <span className="text-base-content/40">не прив'язана</span>}</td>
			<td className="text-right tabular-nums text-base-content/70">{database.size}</td>
			<td className="text-right tabular-nums text-base-content/70">
				{database.objects}
				<span className="ml-1 text-xs text-base-content/40">{view.objects}</span>
			</td>
			<td className="text-right tabular-nums text-base-content/70">{database.connections ?? <span className="text-base-content/30">—</span>}</td>
			<td>
				<div className="flex justify-end gap-1">
					{database.file
						? (
								<Link to="/file-manager" className="btn btn-neutral btn-xs btn-square" aria-label={`Відкрити теку з ${database.name}`} title="Відкрити у файловому менеджері">
									<TbFolder className="size-3.5" />
								</Link>
							)
						: <IconButton label="Скопіювати рядок підключення" icon={TbCopy} />}
					<IconButton label={database.engine === 'sqlite' ? 'Завантажити файл бази' : 'Експорт (дамп)'} icon={TbDatabaseExport} />
					<button className="btn btn-ghost btn-xs btn-square" aria-label={`Дії для ${database.name}`} title="Інші дії">
						<TbDots className="size-4" />
					</button>
				</div>
			</td>
		</tr>
	);
}

export default function DatabasesPage() {
	return (
		<div className="bg-base-200 border-base-300 rounded-box h-full border p-4 flex flex-col min-h-0">
			<div className="flex flex-col flex-1 min-h-0 rounded-box border border-base-content/10 bg-base-300 overflow-hidden">
				<div className="flex items-center gap-2 p-2 bg-base-200/60">
					<div className="join">
						<button className="btn btn-sm join-item btn-primary" aria-pressed="true">Бази даних</button>
						<button className="btn btn-sm join-item btn-neutral" aria-pressed="false">Користувачі БД</button>
					</div>

					<select className="select select-sm w-44 bg-base-300" defaultValue="all" aria-label="СУБД">
						<option value="all">Усі СУБД</option>
						{Object.entries(engines).map(([id, engine]) => (
							<option key={id} value={id}>
								{engine.label}
								{' ('}
								{databases.filter((database) => database.engine === id).length}
								)
							</option>
						))}
					</select>

					<label className="input input-sm w-56 ml-auto bg-base-300">
						<TbSearch className="size-4 opacity-50" />
						<input type="search" placeholder="Пошук бази" />
					</label>

					<Link to="/dbs/new" className="btn btn-primary btn-sm">
						<TbPlus className="size-4" />
						Нова база
					</Link>
				</div>

				<div className="flex flex-1 min-h-0">
					<div className="flex-1 min-w-0 overflow-auto">
						<table className="table table-sm table-pin-rows">
							<thead>
								<tr className="bg-base-300 text-base-content/50">
									<th>Назва</th>
									<th>СУБД</th>
									<th>Власник</th>
									<th>Проект</th>
									<th className="text-right">Розмір</th>
									<th className="text-right">Обсяг</th>
									<th className="text-right">З'єднань</th>
									<th className="w-28" />
								</tr>
							</thead>
							<tbody>
								{databases.map((database) => <DatabaseRow key={`${database.engine}/${database.name}`} database={database} />)}
							</tbody>
						</table>
					</div>

					<aside className="hidden xl:flex flex-col gap-2 w-80 shrink-0 p-4 border-l border-base-content/10 overflow-auto" aria-label="Сервери баз даних">
						<span className="text-sm font-semibold mb-1">Сервери баз даних</span>
						{servers.map((server) => (
							<div key={server.name} className="flex items-center gap-3 p-3 rounded-box border border-base-content/10">
								<span aria-hidden="true" className={`status ${server.isRunning ? 'status-success' : 'bg-base-content/30'}`} />
								<div className="flex-1 min-w-0">
									<div className="text-sm">{server.name}</div>
									<div className="text-xs text-base-content/50 truncate">
										{server.port}
										{' · '}
										{server.detail}
									</div>
								</div>
								<input type="checkbox" className="toggle toggle-xs toggle-success" defaultChecked={server.isRunning} aria-label={`${server.name} запущено`} />
							</div>
						))}
						<div className="flex items-center gap-3 p-3 rounded-box border border-dashed border-base-content/15">
							<TbFileDatabase className="size-4 text-secondary" />
							<div className="flex-1 min-w-0">
								<div className="text-sm">SQLite</div>
								<div className="text-xs text-base-content/50">без сервера · 2 файли в теках проектів</div>
							</div>
						</div>
						<button className="btn btn-neutral btn-sm mt-1">
							<TbExternalLink className="size-4" />
							Встановити іншу СУБД
						</button>
						<p className="mt-2 text-xs text-base-content/50">Сервери слухають лише 127.0.0.1 або локальну мережу: зовнішній доступ закритий файрволом.</p>
					</aside>
				</div>

				<footer className="flex items-center gap-4 px-4 h-8 border-t border-base-content/10 text-xs text-base-content/60">
					<span>
						{databases.length}
						{' баз у '}
						{new Set(databases.map((database) => database.engine)).size}
						{' СУБД'}
					</span>
					<span className="ml-auto">Разом 7.8 ГБ</span>
				</footer>
			</div>
		</div>
	);
}
