import { TbBrandMysql, TbCopy, TbDatabase, TbDatabaseExport, TbDots, TbPlus, TbSearch } from 'react-icons/tb';

// Static mock data: the page is design-only for now, there is no backend connection yet.
type Engine = 'postgres' | 'mysql';

interface Database {
	name: string;
	engine: Engine;
	owner: string;
	project?: string;
	size: string;
	tables: number;
	connections: number;
}

const databases: Database[] = [
	{ name: 'example_prod', engine: 'postgres', owner: 'example', project: 'example.com', size: '2.1 ГБ', tables: 48, connections: 12 },
	{ name: 'example_api', engine: 'postgres', owner: 'example_api', project: 'example-api', size: '840 МБ', tables: 31, connections: 0 },
	{ name: 'staging', engine: 'postgres', owner: 'staging', project: 'staging', size: '312 МБ', tables: 31, connections: 0 },
	{ name: 'grafana', engine: 'postgres', owner: 'grafana', project: 'monitoring', size: '96 МБ', tables: 112, connections: 4 },
	{ name: 'legacy_shop', engine: 'mysql', owner: 'shop', size: '1.4 ГБ', tables: 87, connections: 0 },
];

const servers = [
	{ name: 'PostgreSQL 16.4', port: 5432, isRunning: true, detail: '16 активних з\'єднань · 3.3 ГБ' },
	{ name: 'MySQL 8.0.40', port: 3306, isRunning: false, detail: 'Зупинено' },
	{ name: 'Redis 7.2.6', port: 6379, isRunning: true, detail: '1204 ключі · 9.8 МБ' },
];

function EngineBadge({ engine }: { engine: Engine }) {
	if (engine === 'mysql') {
		return (
			<span className="badge badge-soft badge-sm badge-warning">
				<TbBrandMysql className="size-3.5" />
				MySQL
			</span>
		);
	}
	return (
		<span className="badge badge-soft badge-sm badge-info">
			<TbDatabase className="size-3.5" />
			PostgreSQL
		</span>
	);
}

function DatabaseRow({ database }: { database: Database }) {
	return (
		<tr className="group hover:bg-base-content/5">
			<td className="font-mono">{database.name}</td>
			<td>
				<EngineBadge engine={database.engine} />
			</td>
			<td className="font-mono text-base-content/70">{database.owner}</td>
			<td className="text-base-content/70">{database.project ?? <span className="text-base-content/40">не прив'язана</span>}</td>
			<td className="text-right tabular-nums text-base-content/70">{database.size}</td>
			<td className="text-right tabular-nums text-base-content/70">{database.tables}</td>
			<td className="text-right tabular-nums text-base-content/70">{database.connections}</td>
			<td>
				<div className="flex justify-end gap-1">
					<button className="btn btn-neutral btn-xs btn-square" aria-label={`Скопіювати рядок підключення ${database.name}`} title="Скопіювати рядок підключення">
						<TbCopy className="size-3.5" />
					</button>
					<button className="btn btn-neutral btn-xs btn-square" aria-label={`Експортувати ${database.name}`} title="Експорт (дамп)">
						<TbDatabaseExport className="size-3.5" />
					</button>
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

					<label className="input input-sm w-56 ml-auto bg-base-300">
						<TbSearch className="size-4 opacity-50" />
						<input type="search" placeholder="Пошук бази" />
					</label>

					<button className="btn btn-primary btn-sm">
						<TbPlus className="size-4" />
						Нова база
					</button>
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
									<th className="text-right">Таблиць</th>
									<th className="text-right">З'єднань</th>
									<th className="w-28" />
								</tr>
							</thead>
							<tbody>
								{databases.map((database) => <DatabaseRow key={database.name} database={database} />)}
							</tbody>
						</table>
					</div>

					<aside className="hidden xl:flex flex-col gap-2 w-80 shrink-0 p-4 border-l border-base-content/10" aria-label="Сервери баз даних">
						<span className="text-sm font-semibold mb-1">Сервери баз даних</span>
						{servers.map((server) => (
							<div key={server.name} className="flex items-center gap-3 p-3 rounded-box border border-base-content/10">
								<span aria-hidden="true" className={`status ${server.isRunning ? 'status-success' : 'bg-base-content/30'}`} />
								<div className="flex-1 min-w-0">
									<div className="text-sm">{server.name}</div>
									<div className="text-xs text-base-content/50">
										{':'}
										{server.port}
										{' · '}
										{server.detail}
									</div>
								</div>
								<input type="checkbox" className="toggle toggle-xs toggle-success" defaultChecked={server.isRunning} aria-label={`${server.name} запущено`} />
							</div>
						))}
						<p className="mt-2 text-xs text-base-content/50">Бази доступні лише з локальної мережі: зовнішній доступ закритий файрволом.</p>
					</aside>
				</div>

				<footer className="flex items-center gap-4 px-4 h-8 border-t border-base-content/10 text-xs text-base-content/60">
					<span>
						{databases.length}
						{' баз'}
					</span>
					<span className="ml-auto">Разом 4.7 ГБ</span>
				</footer>
			</div>
		</div>
	);
}
