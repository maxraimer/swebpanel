import { TbChevronsDown, TbDownload, TbEraser, TbSearch } from 'react-icons/tb';

// Static mock data: the page is design-only for now, there is no backend connection yet.
type LogLevel = 'error' | 'warning' | 'info' | 'debug';

interface LogEntry {
	time: string;
	level: LogLevel;
	source: string;
	message: string;
}

const entries: LogEntry[] = [
	{ time: '16.12 17:02:11', level: 'info', source: 'nginx', message: '10.0.0.12 - "GET /api/health HTTP/1.1" 200 15' },
	{ time: '16.12 17:02:14', level: 'info', source: 'sshd', message: 'Accepted publickey for deploy from 10.0.0.12 port 51422 ssh2: ED25519' },
	{ time: '16.12 17:02:20', level: 'debug', source: 'example-api', message: 'Connecting to postgres at 127.0.0.1:5432' },
	{ time: '16.12 17:02:20', level: 'error', source: 'example-api', message: 'Error: connect ECONNREFUSED 127.0.0.1:5433' },
	{ time: '16.12 17:02:20', level: 'error', source: 'systemd', message: 'example-api.service: Main process exited, code=exited, status=1/FAILURE' },
	{ time: '16.12 17:02:21', level: 'warning', source: 'systemd', message: 'example-api.service: Failed with result \'exit-code\'.' },
	{ time: '16.12 17:03:02', level: 'warning', source: 'fail2ban', message: '[sshd] Found 185.220.101.47 - 2026-12-16 17:03:02' },
	{ time: '16.12 17:03:05', level: 'warning', source: 'fail2ban', message: '[sshd] Ban 185.220.101.47' },
	{ time: '16.12 17:04:00', level: 'info', source: 'cron', message: '(root) CMD (/usr/local/bin/backup.sh --incremental)' },
	{ time: '16.12 17:04:12', level: 'info', source: 'nginx', message: '10.0.0.12 - "POST /api/projects HTTP/1.1" 201 412' },
	{ time: '16.12 17:05:30', level: 'warning', source: 'kernel', message: 'EXT4-fs (sda1): disk usage above 75%' },
	{ time: '16.12 17:06:01', level: 'info', source: 'nginx', message: '10.0.0.12 - "GET / HTTP/1.1" 200 5320' },
	{ time: '16.12 17:06:44', level: 'debug', source: 'redis', message: 'DB 0: 1204 keys (312 volatile) in 2048 slots HT.' },
	{ time: '16.12 17:07:15', level: 'error', source: 'nginx', message: 'connect() failed (111: Connection refused) while connecting to upstream, upstream: "http://127.0.0.1:4000/"' },
];

const levelView: Record<LogLevel, { label: string; className: string }> = {
	error: { label: 'ERR', className: 'text-error' },
	warning: { label: 'WARN', className: 'text-warning' },
	info: { label: 'INFO', className: 'text-info' },
	debug: { label: 'DBG', className: 'text-base-content/40' },
};

const levelFilters = [
	{ title: 'Усі', isActive: true },
	{ title: 'Помилки', isActive: false },
	{ title: 'Попередження', isActive: false },
	{ title: 'Інфо', isActive: false },
];

const sources = ['Усі джерела', 'nginx', 'sshd', 'systemd', 'example-api', 'fail2ban', 'cron', 'kernel'];

function LogRow({ entry }: { entry: LogEntry }) {
	const view = levelView[entry.level];

	return (
		<div className={`flex gap-4 px-4 py-0.5 hover:bg-base-content/5 ${entry.level === 'error' ? 'bg-error/5' : ''}`}>
			<span className="shrink-0 tabular-nums text-base-content/40">{entry.time}</span>
			<span className={`shrink-0 w-10 font-semibold ${view.className}`}>{view.label}</span>
			<span className="shrink-0 w-24 truncate text-accent">{entry.source}</span>
			<span className={`min-w-0 break-all ${entry.level === 'debug' ? 'text-base-content/50' : ''}`}>{entry.message}</span>
		</div>
	);
}

export default function LogsPage() {
	const errorCount = entries.filter((entry) => entry.level === 'error').length;
	const warningCount = entries.filter((entry) => entry.level === 'warning').length;

	return (
		<div className="bg-base-200 border-base-300 rounded-box h-full border p-4 flex flex-col min-h-0">
			<div className="flex flex-col flex-1 min-h-0 rounded-box border border-base-content/10 bg-base-300 overflow-hidden">
				<div className="flex items-center gap-2 p-2 bg-base-200/60">
					<select className="select select-sm w-44 bg-base-300" defaultValue="Усі джерела" aria-label="Джерело">
						{sources.map((source) => <option key={source}>{source}</option>)}
					</select>

					<div className="join">
						{levelFilters.map((filter) => (
							<button key={filter.title} className={`btn btn-sm join-item ${filter.isActive ? 'btn-primary btn-soft' : 'btn-neutral'}`} aria-pressed={filter.isActive}>
								{filter.title}
							</button>
						))}
					</div>

					<select className="select select-sm w-40 bg-base-300" defaultValue="hour" aria-label="Період">
						<option value="15m">Останні 15 хв</option>
						<option value="hour">Остання година</option>
						<option value="day">Останні 24 год</option>
						<option value="week">Останній тиждень</option>
					</select>

					<label className="input input-sm flex-1 min-w-40 bg-base-300">
						<TbSearch className="size-4 opacity-50" />
						<input type="search" placeholder="Пошук у журналі" />
					</label>

					<label className="label gap-2 text-sm text-base-content/70 px-2 cursor-pointer">
						<input type="checkbox" className="toggle toggle-sm toggle-success" defaultChecked />
						Наживо
					</label>

					<button className="btn btn-neutral btn-sm btn-square" aria-label="Прокрутити донизу" title="Прокрутити донизу">
						<TbChevronsDown className="size-4" />
					</button>
					<button className="btn btn-neutral btn-sm btn-square" aria-label="Очистити екран" title="Очистити екран">
						<TbEraser className="size-4" />
					</button>
					<button className="btn btn-neutral btn-sm btn-square" aria-label="Завантажити журнал" title="Завантажити журнал">
						<TbDownload className="size-4" />
					</button>
				</div>

				<div className="flex-1 min-h-0 overflow-auto py-2 font-mono text-xs leading-relaxed">
					{entries.map((entry, index) => <LogRow key={index} entry={entry} />)}
				</div>

				<footer className="flex items-center gap-4 px-4 h-8 border-t border-base-content/10 text-xs text-base-content/60">
					<span className="flex items-center gap-2">
						<span className="inline-grid *:[grid-area:1/1]" aria-hidden="true">
							<span className="status status-success animate-ping" />
							<span className="status status-success" />
						</span>
						Наживо
					</span>
					<span>Показано {entries.length} з 12 431</span>
					<span className="ml-auto text-error">{errorCount} помилки</span>
					<span className="text-warning">{warningCount} попередження</span>
				</footer>
			</div>
		</div>
	);
}
