import { TbLogs, TbPlayerPlay, TbPlayerStop, TbRefresh, TbRotateClockwise, TbSearch, TbServerCog } from 'react-icons/tb';
import { Link } from 'react-router';
import type { Service, ServiceAction, ServiceState } from 'swebpanel-shared';
import { useServiceAction, useServices, useSetServiceEnabled } from '../api/services';
import { useSearchParam } from '../hooks/useSearchParam';
import { useNotify } from '../components/notifications/context';
import EmptyState from '../components/states/EmptyState';
import ErrorState from '../components/states/ErrorState';
import SkeletonRows from '../components/states/SkeletonRows';
import { formatSince } from '../utils/format';

const stateView: Record<ServiceState, { label: string; status: string; badge: string }> = {
	running: { label: 'Працює', status: 'status-success', badge: 'badge-success' },
	stopped: { label: 'Зупинено', status: 'bg-base-content/30', badge: 'badge-ghost text-base-content/60' },
	failed: { label: 'Помилка', status: 'status-error', badge: 'badge-error' },
};

const filterValues = ['all', 'running', 'stopped', 'failed'] as const;
type Filter = typeof filterValues[number];

function getFilters(services: Service[]) {
	const count = (state: ServiceState) => services.filter((service) => service.state === state).length;
	return [
		{ value: 'all', title: 'Усі', count: services.length },
		{ value: 'running', title: 'Працюють', count: count('running') },
		{ value: 'stopped', title: 'Зупинені', count: count('stopped') },
		{ value: 'failed', title: 'З помилкою', count: count('failed') },
	] satisfies { value: Filter; title: string; count: number }[];
}

function formatMemory(bytes: number): string {
	return bytes >= 1_000_000_000 ? `${(bytes / 1_000_000_000).toFixed(1)} ГБ` : `${Math.round(bytes / 1_000_000)} МБ`;
}

const actionDone: Record<ServiceAction, string> = { start: 'запущено', stop: 'зупинено', restart: 'перезапущено' };

// Each row has its own mutation, so several services can restart at once, each with its own spinner.
function ServiceActions({ service }: { service: Service }) {
	const action = useServiceAction();
	const notify = useNotify();
	const isRunning = service.state === 'running';
	const running = action.isPending ? action.variables.action : null;

	function run(kind: ServiceAction) {
		action.mutate({ name: service.name, action: kind }, { onSuccess: () => notify({ type: 'success', title: `Сервіс ${service.name} ${actionDone[kind]}` }) });
	}

	const toggle: ServiceAction = isRunning ? 'stop' : 'start';
	const toggleTitle = isRunning ? 'Зупинити' : 'Запустити';
	const ToggleIcon = isRunning ? TbPlayerStop : TbPlayerPlay;
	const spinner = <span className="loading loading-spinner loading-xs" />;

	return (
		<div className="flex justify-end gap-1">
			<button className="btn btn-neutral btn-xs btn-square" aria-label={`${toggleTitle} ${service.name}`} title={toggleTitle} disabled={action.isPending} onClick={() => run(toggle)}>
				{running === toggle ? spinner : <ToggleIcon className="size-3.5" />}
			</button>
			<button className="btn btn-neutral btn-xs btn-square" aria-label={`Перезапустити ${service.name}`} title="Перезапустити" disabled={action.isPending} onClick={() => run('restart')}>
				{running === 'restart' ? spinner : <TbRotateClockwise className="size-3.5" />}
			</button>
			<Link to={`/logs?source=${encodeURIComponent(service.name)}`} className="btn btn-ghost btn-xs btn-square" aria-label={`Журнал ${service.name}`} title="Журнал">
				<TbLogs className="size-3.5" />
			</Link>
		</div>
	);
}

function EnabledToggle({ service }: { service: Service }) {
	const setEnabled = useSetServiceEnabled();
	return <input type="checkbox" className="toggle toggle-xs" checked={service.isEnabled} disabled={setEnabled.isPending} aria-label={`Автозапуск ${service.name}`} onChange={(event) => setEnabled.mutate({ name: service.name, isEnabled: event.target.checked })} />;
}

function FailedAlert({ failed }: { failed: Service[] }) {
	const first = failed.at(0);
	if (!first) {
		return null;
	}
	const text = failed.length > 1
		? <>Сервіси з помилкою: <span className="font-mono">{failed.map((service) => service.name).join(', ')}</span>.</>
		: <><span className="font-mono">{first.name}</span>{` впав${first.since ? ` ${formatSince(first.since)} тому` : ''}.`}</>;

	return (
		<div role="alert" className="alert alert-error alert-soft rounded-none py-2 text-sm">
			<span>{text}</span>
			<Link to={`/logs?source=${encodeURIComponent(first.name)}&level=error`} className="btn btn-xs btn-error btn-soft">Переглянути журнал</Link>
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
						<div className="text-xs text-base-content/50 truncate max-w-64" title={service.description}>{service.description}</div>
					</div>
				</div>
			</td>
			<td>
				<span className={`badge badge-soft badge-sm ${view.badge}`}>{view.label}</span>
			</td>
			<td>
				<EnabledToggle service={service} />
			</td>
			<td className="text-base-content/70 whitespace-nowrap">{service.since ? formatSince(service.since) : '—'}</td>
			<td className="hidden xl:table-cell text-right tabular-nums font-mono text-xs text-base-content/70">{service.pid ?? '—'}</td>
			<td className="text-right tabular-nums text-base-content/70">{service.cpu === undefined ? '—' : `${service.cpu}%`}</td>
			<td className="text-right tabular-nums text-base-content/70">{service.memory === undefined ? '—' : formatMemory(service.memory)}</td>
			<td>
				<ServiceActions service={service} />
			</td>
		</tr>
	);
}

export default function ServicesPage() {
	const { data: services = [], isPending, isFetching, isLoadingError, isRefetchError, error, refetch, dataUpdatedAt } = useServices();
	const [filter, setFilter] = useSearchParam<Filter>('filter', 'all', filterValues);
	const [query, setQuery] = useSearchParam<string>('q', '');
	const filters = getFilters(services);
	const failed = services.filter((service) => service.state === 'failed');
	const needle = query.trim().toLowerCase();
	const visible = services.filter((service) => (filter === 'all' || service.state === filter)
		&& (needle === '' || service.name.toLowerCase().includes(needle) || service.description.toLowerCase().includes(needle)));
	const updatedAt = dataUpdatedAt ? `Оновлено о ${new Date(dataUpdatedAt).toLocaleTimeString('uk-UA')}` : '';

	// The list itself: an error only when there is nothing to show (a failed background refresh
	// keeps the old rows and is reported in the footer), then "empty", then the table.
	let content: React.ReactNode;
	if (isLoadingError) {
		content = <ErrorState message={error?.message} onRetry={() => void refetch()} />;
	} else if (!isPending && services.length === 0) {
		content = <EmptyState icon={TbServerCog} title="Сервісів не знайдено" description="systemd не повернув жодного сервісу." />;
	} else if (!isPending && visible.length === 0) {
		content = <EmptyState icon={TbSearch} title="Нічого не знайдено" description="Змініть фільтр або пошуковий запит." />;
	} else {
		content = (
			<table className="table table-sm table-pin-rows">
				<thead>
					<tr className="bg-base-300 text-base-content/50">
						<th>Сервіс</th>
						<th>Стан</th>
						<th>Автозапуск</th>
						<th>Працює</th>
						<th className="hidden xl:table-cell text-right">PID</th>
						<th className="text-right">CPU</th>
						<th className="text-right">Пам'ять</th>
						<th className="w-28" />
					</tr>
				</thead>
				<tbody>
					{isPending && <SkeletonRows columns={8} cellClassNames={[undefined, undefined, undefined, undefined, 'hidden xl:table-cell']} />}
					{visible.map((service) => <ServiceRow key={service.name} service={service} />)}
				</tbody>
			</table>
		);
	}

	return (
		<div className="bg-base-200 border-base-300 rounded-box h-full border p-4 flex flex-col min-h-0">
			<div className="flex flex-col flex-1 min-h-0 rounded-box border border-base-content/10 bg-base-300 overflow-hidden">
				<div className="flex items-center gap-2 p-2 bg-base-200/60">
					<div className="join">
						{filters.map((item) => (
							<button key={item.value} className={`btn btn-sm join-item ${item.value === filter ? 'btn-primary btn-soft' : 'btn-neutral'}`} aria-pressed={item.value === filter} onClick={() => setFilter(item.value)}>
								{item.title}
								<span className="text-base-content/50 tabular-nums">{item.count}</span>
							</button>
						))}
					</div>

					<label className="input input-sm w-64 ml-auto bg-base-300">
						<TbSearch className="size-4 opacity-50" />
						<input type="search" placeholder="Пошук сервісу" value={query} onChange={(event) => setQuery(event.target.value)} />
					</label>

					<button className="btn btn-neutral btn-sm btn-square" aria-label="Оновити" title="Оновити" disabled={isFetching} onClick={() => void refetch()}>
						<TbRefresh className={`size-4 ${isFetching ? 'animate-spin' : ''}`} />
					</button>
				</div>

				<FailedAlert failed={failed} />

				<div className="flex-1 min-h-0 overflow-auto">{content}</div>

				<footer className="flex items-center gap-4 px-4 h-8 border-t border-base-content/10 text-xs text-base-content/60">
					<span>{visible.length === services.length ? `${services.length} сервісів` : `${visible.length} з ${services.length} сервісів`}</span>
					<span className="flex items-center gap-2">
						<span aria-hidden="true" className="status status-error" />
						{failed.length} з помилкою
					</span>
					<span className="ml-auto">оновлюється кожні 10 с</span>
					{isRefetchError ? <span className="text-error">Не вдалося оновити</span> : <span>{updatedAt}</span>}
				</footer>
			</div>
		</div>
	);
}
