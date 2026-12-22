import { TbAlertTriangle, TbPlugConnected } from 'react-icons/tb';
import { Link } from 'react-router';
import type { Exposure, PortEntry } from 'swebpanel-shared';
import { usePorts } from '../../api/firewall';
import EmptyState from '../../components/states/EmptyState';
import ErrorState from '../../components/states/ErrorState';
import SkeletonRows from '../../components/states/SkeletonRows';

// One row per listening socket (from /proc/net) or port opened for a project, joined with
// the firewall rules, so it is visible who uses a port and whether it is reachable.
const exposureView: Record<Exposure, { label: string; badge: string; hint: string }> = {
	open: { label: 'Відкрито', badge: 'badge-success', hint: 'Доступний з інтернету' },
	restricted: { label: 'Обмежено', badge: 'badge-info', hint: 'Доступний лише з дозволених адрес' },
	local: { label: 'Локальний', badge: 'badge-ghost text-base-content/60', hint: 'Слухає лише 127.0.0.1, ззовні недоступний' },
	blocked: { label: 'Закрито файрволом', badge: 'badge-warning', hint: 'Процес слухає всі інтерфейси, але файрвол не пускає трафік' },
	idle: { label: 'Ніхто не слухає', badge: 'badge-warning', hint: 'Правило файрвола відкрите, але процес не запущений' },
};

function PortRow({ entry }: { entry: PortEntry }) {
	const exposure = exposureView[entry.exposure];
	const isWarning = entry.exposure === 'blocked' || entry.exposure === 'idle';

	return (
		<tr className={isWarning ? 'bg-warning/5' : 'hover:bg-base-content/5'}>
			<td className="font-mono tabular-nums">{entry.port}</td>
			<td className="font-mono text-xs uppercase text-base-content/60">{entry.protocol}</td>
			<td className="font-mono text-xs text-base-content/70">{entry.address}</td>
			<td>
				{entry.process
					? (
							<span className="font-mono text-sm">
								{entry.process.name}
								<span className="ml-1 text-xs text-base-content/40">{entry.process.pid}</span>
							</span>
						)
					: <span className="text-xs text-base-content/40">не запущено</span>}
			</td>
			<td>
				{entry.project
					? <Link to={`/projects?q=${encodeURIComponent(entry.project)}`} className="text-sm hover:text-primary">{entry.project}</Link>
					: <span className="text-base-content/30">—</span>}
			</td>
			<td className="font-mono text-xs text-base-content/70">{entry.user}</td>
			<td>
				<span className={`badge badge-soft badge-sm ${exposure.badge}`} title={exposure.hint}>{exposure.label}</span>
			</td>
			<td className="text-xs text-base-content/50">{entry.note}</td>
		</tr>
	);
}

export function PortsTable({ query }: { query: string }) {
	const { data, isPending, isLoadingError, error, refetch } = usePorts();
	if (isLoadingError) {
		return <ErrorState message={error.message} onRetry={() => void refetch()} />;
	}
	const ports = (data?.ports ?? []).filter((entry) => query === '' || [String(entry.port), entry.process?.name ?? '', entry.project ?? '', entry.user].some((text) => text.toLowerCase().includes(query)));
	if (!isPending && ports.length === 0) {
		return <EmptyState icon={TbPlugConnected} title="Нічого не знайдено" />;
	}

	return (
		<table className="table table-sm table-pin-rows">
			<thead>
				<tr className="bg-base-300 text-base-content/50">
					<th>Порт</th>
					<th>Протокол</th>
					<th>Адреса</th>
					<th>Процес</th>
					<th>Проект</th>
					<th>Користувач</th>
					<th>Доступ ззовні</th>
					<th>Примітка</th>
				</tr>
			</thead>
			<tbody>
				{isPending && <SkeletonRows columns={8} />}
				{ports.map((entry) => <PortRow key={`${entry.port}/${entry.protocol}/${entry.address}`} entry={entry} />)}
			</tbody>
		</table>
	);
}

export function PortRanges() {
	const { data } = usePorts();
	const ports = data?.ports ?? [];
	const ranges = data?.ranges ?? [];
	const warnings = ports.filter((entry) => entry.exposure === 'blocked' || entry.exposure === 'idle');

	return (
		<aside className="hidden xl:flex flex-col gap-3 w-80 shrink-0 p-4 border-l border-base-content/10" aria-label="Діапазони портів">
			<div className="flex items-center justify-between">
				<span className="text-sm font-semibold">Діапазони портів</span>
			</div>
			<p className="text-xs text-base-content/50">Новим проектам порт видається автоматично з діапазону їхнього типу.</p>

			{ranges.map((range) => (
				<div key={range.title} className="flex flex-col gap-1.5 p-3 rounded-box border border-base-content/10">
					<div className="flex items-center justify-between text-sm">
						{range.title}
						<span className="font-mono text-xs text-base-content/60">
							{range.from}
							–
							{range.to}
						</span>
					</div>
					<progress className="progress progress-primary h-1.5" value={range.used} max={range.to - range.from + 1} />
					<div className="flex justify-between text-xs text-base-content/50">
						<span>
							{'Зайнято '}
							{range.used}
						</span>
						<span>
							{range.next === null ? 'Вільних немає' : 'Наступний вільний '}
							<span className="font-mono text-base-content/70">{range.next}</span>
						</span>
					</div>
				</div>
			))}

			{warnings.length > 0 && (
				<div role="alert" className="alert alert-warning alert-soft items-start text-xs mt-auto">
					<TbAlertTriangle className="size-4 mt-0.5" />
					<span>
						{warnings.length}
						{' порти потребують уваги: відкриті без процесу або процес слухає назовні, але закритий файрволом.'}
					</span>
				</div>
			)}
		</aside>
	);
}

export function PortsSummary() {
	const { data } = usePorts();
	const ports = data?.ports ?? [];
	const external = ports.filter((entry) => entry.exposure === 'open' || entry.exposure === 'restricted').length;
	const local = ports.filter((entry) => entry.exposure === 'local').length;

	return (
		<span>
			{ports.length}
			{' портів: '}
			{external}
			{' доступні ззовні, '}
			{local}
			{' локальні'}
		</span>
	);
}
