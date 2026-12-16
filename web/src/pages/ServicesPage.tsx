import { TbDots, TbPlayerPlay, TbPlayerStop, TbRefresh, TbRotateClockwise, TbSearch } from 'react-icons/tb';

// Static mock data: the page is design-only for now, there is no backend connection yet.
type ServiceState = 'running' | 'stopped' | 'failed';

interface Service {
	name: string;
	description: string;
	state: ServiceState;
	isEnabled: boolean;
	since?: string;
	pid?: number;
	cpu?: number;
	memory?: number;
}

const services: Service[] = [
	{ name: 'nginx', description: 'A high performance web server and a reverse proxy server', state: 'running', isEnabled: true, since: '1 д 8 год', pid: 1042, cpu: 0.4, memory: 18_400_000 },
	{ name: 'postgresql', description: 'PostgreSQL RDBMS', state: 'running', isEnabled: true, since: '1 д 8 год', pid: 1108, cpu: 1.2, memory: 214_000_000 },
	{ name: 'redis-server', description: 'Advanced key-value store', state: 'running', isEnabled: true, since: '1 д 8 год', pid: 1131, cpu: 0.3, memory: 9_800_000 },
	{ name: 'example-api', description: 'example.com API (Node.js)', state: 'failed', isEnabled: true, since: '12 хв тому' },
	{ name: 'cs2-server', description: 'Counter-Strike 2 dedicated server (user cs2)', state: 'running', isEnabled: true, since: '6 год 14 хв', pid: 20488, cpu: 38, memory: 2_900_000_000 },
	{ name: 'minecraft', description: 'Minecraft Paper server (user minecraft)', state: 'stopped', isEnabled: false },
	{ name: 'docker', description: 'Docker Application Container Engine', state: 'running', isEnabled: true, since: '1 д 8 год', pid: 987, cpu: 2.1, memory: 96_500_000 },
	{ name: 'ssh', description: 'OpenBSD Secure Shell server', state: 'running', isEnabled: true, since: '1 д 8 год', pid: 812, cpu: 0, memory: 6_100_000 },
	{ name: 'cron', description: 'Regular background program processing daemon', state: 'running', isEnabled: true, since: '1 д 8 год', pid: 795, cpu: 0, memory: 2_700_000 },
	{ name: 'fail2ban', description: 'Fail2Ban Service', state: 'running', isEnabled: true, since: '1 д 8 год', pid: 1210, cpu: 0.1, memory: 31_200_000 },
	{ name: 'staging-worker', description: 'staging.example.com queue worker', state: 'stopped', isEnabled: false },
	{ name: 'mysql', description: 'MySQL Community Server', state: 'stopped', isEnabled: false },
];

const stateView: Record<ServiceState, { label: string; status: string; badge: string }> = {
	running: { label: 'Працює', status: 'status-success', badge: 'badge-success' },
	stopped: { label: 'Зупинено', status: 'bg-base-content/30', badge: 'badge-ghost text-base-content/60' },
	failed: { label: 'Помилка', status: 'status-error', badge: 'badge-error' },
};

const filters = [
	{ title: 'Усі', count: services.length, isActive: true },
	{ title: 'Працюють', count: services.filter((service) => service.state === 'running').length, isActive: false },
	{ title: 'Зупинені', count: services.filter((service) => service.state === 'stopped').length, isActive: false },
	{ title: 'З помилкою', count: services.filter((service) => service.state === 'failed').length, isActive: false },
];

function formatMemory(bytes: number): string {
	return bytes >= 1_000_000_000 ? `${(bytes / 1_000_000_000).toFixed(1)} ГБ` : `${Math.round(bytes / 1_000_000)} МБ`;
}

function ServiceActions({ service }: { service: Service }) {
	const isRunning = service.state === 'running';
	const toggleTitle = isRunning ? 'Зупинити' : 'Запустити';
	const ToggleIcon = isRunning ? TbPlayerStop : TbPlayerPlay;

	return (
		<div className="flex items-center justify-end gap-1">
			<button className="btn btn-neutral btn-xs btn-square" aria-label={`${toggleTitle} ${service.name}`} title={toggleTitle}>
				<ToggleIcon className="size-3.5" />
			</button>
			<button className="btn btn-neutral btn-xs btn-square" aria-label={`Перезапустити ${service.name}`} title="Перезапустити">
				<TbRotateClockwise className="size-3.5" />
			</button>
			<button className="btn btn-ghost btn-xs btn-square" aria-label={`Інші дії для ${service.name}`} title="Інші дії">
				<TbDots className="size-3.5" />
			</button>
		</div>
	);
}

function ServiceRow({ service }: { service: Service }) {
	const view = stateView[service.state];

	return (
		<tr className={service.state === 'failed' ? 'bg-error/5' : 'hover:bg-base-content/5'}>
			<td>
				<div className="flex items-center gap-3">
					<span aria-hidden="true" className={`status ${view.status}`} />
					<div className="min-w-0">
						<div className="font-mono">{service.name}</div>
						<div className="text-xs text-base-content/50 truncate">{service.description}</div>
					</div>
				</div>
			</td>
			<td>
				<span className={`badge badge-soft badge-sm ${view.badge}`}>{view.label}</span>
			</td>
			<td>
				<input type="checkbox" className="toggle toggle-xs" defaultChecked={service.isEnabled} aria-label={`Автозапуск ${service.name}`} />
			</td>
			<td className="text-base-content/70">{service.since ?? '—'}</td>
			<td className="text-right tabular-nums font-mono text-xs text-base-content/70">{service.pid ?? '—'}</td>
			<td className="text-right tabular-nums text-base-content/70">{service.cpu === undefined ? '—' : `${service.cpu}%`}</td>
			<td className="text-right tabular-nums text-base-content/70">{service.memory === undefined ? '—' : formatMemory(service.memory)}</td>
			<td>
				<ServiceActions service={service} />
			</td>
		</tr>
	);
}

export default function ServicesPage() {
	const failedCount = services.filter((service) => service.state === 'failed').length;

	return (
		<div className="bg-base-200 border-base-300 rounded-box h-full border p-4 flex flex-col min-h-0">
			<div className="flex flex-col flex-1 min-h-0 rounded-box border border-base-content/10 bg-base-300 overflow-hidden">
				<div className="flex items-center gap-2 p-2 bg-base-200/60">
					<div className="join">
						{filters.map((filter) => (
							<button key={filter.title} className={`btn btn-sm join-item ${filter.isActive ? 'btn-primary btn-soft' : 'btn-neutral'}`} aria-pressed={filter.isActive}>
								{filter.title}
								<span className="text-base-content/50 tabular-nums">{filter.count}</span>
							</button>
						))}
					</div>

					<label className="input input-sm w-64 ml-auto bg-base-300">
						<TbSearch className="size-4 opacity-50" />
						<input type="search" placeholder="Пошук сервісу" />
					</label>

					<button className="btn btn-neutral btn-sm btn-square" aria-label="Оновити" title="Оновити">
						<TbRefresh className="size-4" />
					</button>
				</div>

				{failedCount > 0 && (
					<div role="alert" className="alert alert-error alert-soft rounded-none py-2 text-sm">
						<span>
							<span className="font-mono">example-api</span>
							{' '}
							впав 12 хв тому з кодом виходу 1.
						</span>
						<button className="btn btn-xs btn-error btn-soft">Переглянути журнал</button>
					</div>
				)}

				<div className="flex-1 min-h-0 overflow-auto">
					<table className="table table-sm table-pin-rows">
						<thead>
							<tr className="bg-base-300 text-base-content/50">
								<th>Сервіс</th>
								<th>Стан</th>
								<th>Автозапуск</th>
								<th>Працює</th>
								<th className="text-right">PID</th>
								<th className="text-right">CPU</th>
								<th className="text-right">Пам'ять</th>
								<th className="w-28" />
							</tr>
						</thead>
						<tbody>
							{services.map((service) => <ServiceRow key={service.name} service={service} />)}
						</tbody>
					</table>
				</div>

				<footer className="flex items-center gap-4 px-4 h-8 border-t border-base-content/10 text-xs text-base-content/60">
					<span>{services.length} сервісів</span>
					<span className="flex items-center gap-2">
						<span aria-hidden="true" className="status status-error" />
						{failedCount} з помилкою
					</span>
					<span className="ml-auto">systemd 255</span>
					<span>Оновлено щойно</span>
				</footer>
			</div>
		</div>
	);
}
