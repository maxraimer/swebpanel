import type { IconType } from 'react-icons';
import { TbActivity, TbAlertTriangle, TbArrowDown, TbArrowRight, TbArrowUp, TbCircleCheck, TbClock, TbCpu, TbDatabase, TbPackage, TbRefresh, TbServerCog } from 'react-icons/tb';
import { Link } from 'react-router';
import type { Dashboard } from 'swebpanel-shared';
import { useApplyUpdates, useCheckUpdates, useDashboard, useUpdates } from '../api/dashboard';
import { useConfirm } from '../components/confirm/context';
import { useNotify } from '../components/notifications/context';
import ErrorState from '../components/states/ErrorState';
import { formatBytes, formatDateTime, formatSince } from '../utils/format';

interface Metric {
	title: string;
	value: string;
	description: string;
	percent: number | null;
	icon: IconType;
}

const projectStatus: Record<Dashboard['projects'][number]['state'], string> = {
	running: 'status-success',
	failed: 'status-error',
	stopped: 'bg-base-content/30',
};

function meterTone(percent: number): string {
	if (percent >= 90) {
		return 'progress-error';
	}
	return percent >= 75 ? 'progress-warning' : 'progress-primary';
}

// Bytes per second → "12.4 Мбіт/с".
function formatRate(bytesPerSecond: number): string {
	const bits = bytesPerSecond * 8;
	if (bits >= 1e6) {
		return `${(bits / 1e6).toFixed(1)} Мбіт/с`;
	}
	return bits >= 1e3 ? `${(bits / 1e3).toFixed(1)} Кбіт/с` : `${Math.round(bits)} біт/с`;
}

function plural(count: number, one: string, few: string, many: string): string {
	const last = count % 10;
	const lastTwo = count % 100;
	if (last === 1 && lastTwo !== 11) {
		return one;
	}
	return last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14) ? few : many;
}

function metricsOf(data: Dashboard): Metric[] {
	const memoryPercent = Math.round((data.memory.used / data.memory.total) * 100);
	const diskPercent = Math.round((data.disk.used / data.disk.total) * 100);
	return [
		{ title: 'Процесор', value: `${Math.round(data.cpu.percent)}%`, description: `${data.cpu.cores} ${plural(data.cpu.cores, 'ядро', 'ядра', 'ядер')} · навантаження ${data.cpu.load[0].toFixed(2)}`, percent: Math.round(data.cpu.percent), icon: TbCpu },
		{ title: 'Пам\'ять', value: formatBytes(data.memory.used), description: `з ${formatBytes(data.memory.total)} · ${memoryPercent}%`, percent: memoryPercent, icon: TbActivity },
		{ title: 'Диск', value: formatBytes(data.disk.used), description: `з ${formatBytes(data.disk.total)} · ${diskPercent}% · ${data.disk.mount}`, percent: diskPercent, icon: TbDatabase },
		{ title: 'Працює', value: formatSince(data.bootedAt), description: `з ${formatDateTime(data.bootedAt)}`, percent: null, icon: TbClock },
	];
}

function Panel({ title, action, children, className = '' }: { title: string; action?: { label: string; to: string }; children: React.ReactNode; className?: string }) {
	return (
		<section className={`flex flex-col rounded-box border border-base-content/10 bg-base-300 ${className}`}>
			<header className="flex items-center justify-between px-4 h-10 border-b border-base-content/10">
				<h2 className="text-sm font-semibold">{title}</h2>
				{action && (
					<Link to={action.to} className="flex items-center gap-1 text-xs text-base-content/60 hover:text-primary">
						{action.label}
						<TbArrowRight className="size-3.5" />
					</Link>
				)}
			</header>
			<div className="flex-1 p-4">{children}</div>
		</section>
	);
}

function MetricCard({ metric }: { metric: Metric }) {
	const Icon = metric.icon;

	return (
		<div className="flex flex-col gap-2 p-4 rounded-box border border-base-content/10 bg-base-300">
			<div className="flex items-center justify-between text-sm text-base-content/60">
				{metric.title}
				<Icon className="size-4" />
			</div>
			<div className="text-2xl font-bold tabular-nums">{metric.value}</div>
			{metric.percent !== null && <progress className={`progress h-1.5 ${meterTone(metric.percent)}`} value={metric.percent} max={100} />}
			<div className="text-xs text-base-content/50">{metric.description}</div>
		</div>
	);
}

function CpuChart({ history }: { history: (number | null)[] }) {
	const values = history.filter((value): value is number => value !== null);
	const peak = values.length > 0 ? Math.max(...values) : 0;
	const scale = Math.max(20, Math.ceil(peak / 10) * 10);
	const now = new Date();
	const labelAt = (hoursAgo: number) => `${String((now.getHours() - hoursAgo + 24) % 24).padStart(2, '0')}:00`;

	return (
		<>
			<div className="flex items-end gap-1 h-40" role="img" aria-label={`Графік завантаження процесора за 24 години, пік ${peak}%`}>
				{history.map((value, index) => (
					<div key={index} className="flex-1 h-full flex items-end" title={value === null ? 'немає даних' : `${labelAt(23 - index)} · ${value}%`}>
						{value === null
							? <div className="w-full h-px bg-base-content/10" />
							: <div className={`w-full rounded-t-sm ${value === peak ? 'bg-primary' : 'bg-primary/40'}`} style={{ height: `${Math.max(2, (value / scale) * 100)}%` }} />}
					</div>
				))}
			</div>
			<div className="flex justify-between mt-2 text-xs text-base-content/40 tabular-nums">
				<span>{labelAt(23)}</span>
				<span>{labelAt(17)}</span>
				<span>{labelAt(11)}</span>
				<span>{labelAt(5)}</span>
				<span>зараз</span>
			</div>
			{values.length < 24 && <p className="mt-2 text-xs text-base-content/40">Історія збирається з моменту запуску панелі.</p>}
		</>
	);
}

function UpdatesAlert({ summary }: { summary: Dashboard['updates'] }) {
	const { data: updates } = useUpdates();
	const apply = useApplyUpdates();
	const check = useCheckUpdates();
	const confirm = useConfirm();
	const notify = useNotify();
	const job = updates?.job;

	if (job?.state === 'running') {
		return (
			<div role="status" className="alert alert-info alert-soft items-start">
				<span className="loading loading-spinner loading-sm mt-0.5" />
				<div className="flex-1">
					<div className="font-semibold text-sm">Встановлюються оновлення</div>
					<div className="text-xs">{`apt-get upgrade, розпочато ${formatDateTime(job.startedAt)}`}</div>
				</div>
			</div>
		);
	}

	async function handleApply() {
		const isConfirmed = await confirm({ title: 'Встановити оновлення?', message: 'apt-get upgrade встановить нові версії пакетів. Сервіси, яких це стосується, можуть перезапуститися.', confirmLabel: 'Оновити' });
		if (isConfirmed) {
			apply.mutate(undefined, { onSuccess: () => notify({ type: 'info', title: 'Оновлення розпочато' }) });
		}
	}

	const failed = job?.state === 'failed' && (
		<div role="alert" className="alert alert-error alert-soft items-start">
			<TbAlertTriangle className="size-5 mt-0.5" />
			<div className="flex-1 min-w-0">
				<div className="font-semibold text-sm">Оновлення не вдалося</div>
				<div className="text-xs truncate" title={job.output}>{job.output}</div>
			</div>
		</div>
	);
	const reboot = updates?.isRebootRequired && (
		<div role="alert" className="alert alert-warning alert-soft items-start">
			<TbRefresh className="size-5 mt-0.5" />
			<div className="flex-1 text-sm">Після оновлення потрібне перезавантаження сервера</div>
		</div>
	);

	if (summary === null || summary.total === 0) {
		return (
			<>
				{failed}
				{reboot}
				<div className="alert alert-soft items-start">
					<TbCircleCheck className="size-5 mt-0.5 text-success" />
					<div className="flex-1">
						<div className="font-semibold text-sm">{summary === null ? 'Оновлення ще не перевірялись' : 'Система оновлена'}</div>
						{updates?.checkedAt && <div className="text-xs text-base-content/50">{`перевірено ${formatDateTime(updates.checkedAt)}`}</div>}
					</div>
					<button className="btn btn-xs btn-ghost" disabled={check.isPending} onClick={() => check.mutate()}>
						{check.isPending ? <span className="loading loading-spinner loading-xs" /> : 'Перевірити'}
					</button>
				</div>
			</>
		);
	}

	const packages = updates?.packages.map((item) => item.name).join(', ') ?? '';

	return (
		<>
			{failed}
			{reboot}
			<div role="alert" className="alert alert-warning alert-soft items-start">
				<TbPackage className="size-5 mt-0.5" />
				<div className="flex-1 min-w-0">
					<div className="font-semibold text-sm">{`Доступно ${summary.total} ${plural(summary.total, 'оновлення', 'оновлення', 'оновлень')}`}</div>
					<div className="text-xs truncate" title={packages}>{summary.security > 0 ? `з них ${summary.security} безпеки` : packages}</div>
				</div>
				<button className="btn btn-xs btn-warning btn-soft" disabled={apply.isPending} onClick={() => void handleApply()}>Оновити</button>
			</div>
		</>
	);
}

function DashboardContent({ data }: { data: Dashboard }) {
	const metrics = metricsOf(data);
	const firstFailed = data.failedServices[0];
	const failedSince = firstFailed?.since ? ` не працює ${formatSince(new Date(firstFailed.since * 1000).toISOString())}` : ' не працює';

	return (
		<div className="bg-base-200 border-base-300 rounded-box min-h-full border p-4 flex flex-col gap-4">
			<div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
				{metrics.map((metric) => <MetricCard key={metric.title} metric={metric} />)}
			</div>

			<div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
				<Panel title="Процесор за 24 години" className="xl:col-span-2">
					<CpuChart history={data.cpuHistory} />
				</Panel>

				<Panel title="Мережа">
					<div className="flex flex-col gap-4">
						<div className="flex items-center gap-3">
							<div className="grid place-items-center size-10 rounded-field bg-success/15 text-success">
								<TbArrowDown className="size-5" />
							</div>
							<div>
								<div className="text-xl font-bold tabular-nums">{formatRate(data.network.rxRate)}</div>
								<div className="text-xs text-base-content/50">{`Вхідний · ${formatBytes(data.network.rxDay)} за добу`}</div>
							</div>
						</div>
						<div className="flex items-center gap-3">
							<div className="grid place-items-center size-10 rounded-field bg-info/15 text-info">
								<TbArrowUp className="size-5" />
							</div>
							<div>
								<div className="text-xl font-bold tabular-nums">{formatRate(data.network.txRate)}</div>
								<div className="text-xs text-base-content/50">{`Вихідний · ${formatBytes(data.network.txDay)} за добу`}</div>
							</div>
						</div>
						<div className="text-xs text-base-content/50">
							{'IP сервера: '}
							<span className="font-mono text-base-content/70">{data.network.addresses.join(', ') || '—'}</span>
						</div>
					</div>
				</Panel>
			</div>

			<div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
				<Panel title="Проекти" action={{ label: 'Усі проекти', to: '/projects' }}>
					{data.projects.length === 0 && (
						<p className="text-sm text-base-content/50">
							{'Проектів ще немає. '}
							<Link to="/projects/new" className="link link-primary">Створити перший</Link>
						</p>
					)}
					<ul className="flex flex-col gap-2">
						{data.projects.map((project) => (
							<li key={project.name} className="flex items-center gap-3 text-sm">
								<span aria-hidden="true" className={`status ${projectStatus[project.state]}`} />
								<span className="font-mono truncate">{project.title}</span>
							</li>
						))}
					</ul>
				</Panel>

				<Panel title="Останні дії в панелі" action={{ label: 'Журнал', to: '/logs' }}>
					{data.events.length === 0 && <p className="text-sm text-base-content/50">Ще нічого не відбувалось.</p>}
					<ul className="flex flex-col gap-2 text-sm">
						{data.events.map((event) => (
							<li key={event.id} className="flex gap-3">
								<span className="shrink-0 tabular-nums text-base-content/40" title={formatDateTime(event.at)}>{new Date(event.at).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' })}</span>
								<span className={`min-w-0 truncate ${event.ok ? '' : 'text-error'}`} title={`${event.login}: ${event.action}${event.ok ? '' : ' (не вдалося)'}`}>{event.action}</span>
								<span className="ml-auto shrink-0 text-xs text-base-content/40">{event.login}</span>
							</li>
						))}
					</ul>
				</Panel>

				<div className="flex flex-col gap-4">
					{firstFailed && (
						<div role="alert" className="alert alert-error alert-soft items-start">
							<TbServerCog className="size-5 mt-0.5" />
							<div className="flex-1 min-w-0">
								<div className="font-semibold text-sm">{`${data.failedServices.length} ${plural(data.failedServices.length, 'сервіс', 'сервіси', 'сервісів')} з помилкою`}</div>
								<div className="text-xs truncate">
									<span className="font-mono">{data.failedServices.map((service) => service.name).join(', ')}</span>
									{data.failedServices.length === 1 && failedSince}
								</div>
							</div>
							<Link to="/services?filter=failed" className="btn btn-xs btn-error btn-soft">Відкрити</Link>
						</div>
					)}

					<UpdatesAlert summary={data.updates} />

					{data.certificates.map((certificate) => (
						<div key={certificate.domain} role="alert" className={`alert alert-soft items-start ${certificate.daysLeft <= 3 ? 'alert-error' : 'alert-warning'}`}>
							<TbAlertTriangle className="size-5 mt-0.5" />
							<div className="flex-1">
								<div className="font-semibold text-sm">{certificate.daysLeft <= 0 ? 'SSL закінчився' : `SSL закінчується через ${certificate.daysLeft} ${plural(certificate.daysLeft, 'день', 'дні', 'днів')}`}</div>
								<div className="text-xs font-mono">{certificate.domain}</div>
							</div>
							<Link to={`/domains?q=${encodeURIComponent(certificate.domain)}`} className="btn btn-xs btn-warning btn-soft">Відкрити</Link>
						</div>
					))}
				</div>
			</div>
		</div>
	);
}

export default function DashboardPage() {
	const { data, isPending, isLoadingError, error, refetch } = useDashboard();

	if (isLoadingError) {
		return (
			<div className="bg-base-200 border-base-300 rounded-box h-full border p-4">
				<ErrorState message={error.message} onRetry={() => void refetch()} />
			</div>
		);
	}
	if (isPending) {
		return (
			<div className="bg-base-200 border-base-300 rounded-box min-h-full border p-4 flex flex-col gap-4">
				<div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
					{[1, 2, 3, 4].map((item) => <div key={item} className="skeleton h-32" />)}
				</div>
				<div className="skeleton h-60" />
				<div className="skeleton h-60" />
			</div>
		);
	}
	return <DashboardContent data={data} />;
}
