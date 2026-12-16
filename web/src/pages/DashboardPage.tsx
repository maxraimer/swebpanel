import type { IconType } from 'react-icons';
import { TbActivity, TbAlertTriangle, TbArrowDown, TbArrowRight, TbArrowUp, TbClock, TbCpu, TbDatabase, TbPackage, TbServerCog } from 'react-icons/tb';
import { Link } from 'react-router';

// Static mock data: the page is design-only for now, there is no backend connection yet.
interface Metric {
	title: string;
	value: string;
	description: string;
	percent: number;
	icon: IconType;
}

const metrics: Metric[] = [
	{ title: 'Процесор', value: '23%', description: '4 ядра · навантаження 0.92', percent: 23, icon: TbCpu },
	{ title: 'Пам\'ять', value: '5.1 ГБ', description: 'з 8 ГБ · 64%', percent: 64, icon: TbActivity },
	{ title: 'Диск', value: '61 ГБ', description: 'з 80 ГБ · 77%', percent: 77, icon: TbDatabase },
	{ title: 'Працює', value: '1 д 8 год', description: 'з 14.12.2026 09:12', percent: 0, icon: TbClock },
];

// 24 hourly CPU samples for the mini chart.
const cpuHistory = [18, 22, 19, 25, 31, 28, 24, 20, 17, 15, 14, 16, 22, 35, 48, 41, 33, 29, 26, 24, 27, 30, 25, 23];

const projects = [
	{ name: 'example.com', status: 'running' },
	{ name: 'api.example.com', status: 'failed' },
	{ name: 'staging.example.com', status: 'stopped' },
	{ name: 'docs.example.com', status: 'running' },
	{ name: 'cs2 · 8/16 гравців', status: 'running' },
	{ name: 'minecraft', status: 'stopped' },
];

const events = [
	{ time: '17:07', tone: 'text-error', text: 'nginx: upstream 127.0.0.1:4000 недоступний' },
	{ time: '17:05', tone: 'text-warning', text: 'Диск /dev/sda1 заповнений понад 75%' },
	{ time: '17:04', tone: 'text-info', text: 'Розпочато резервне копіювання' },
	{ time: '17:03', tone: 'text-warning', text: 'fail2ban заблокував 185.220.101.47' },
	{ time: '17:02', tone: 'text-error', text: 'Сервіс example-api впав (код 1)' },
	{ time: '17:02', tone: 'text-base-content/60', text: 'Вхід deploy за ключем з 10.0.0.12' },
];

const projectStatus: Record<string, string> = {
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
			{metric.percent > 0 && <progress className={`progress h-1.5 ${meterTone(metric.percent)}`} value={metric.percent} max={100} />}
			<div className="text-xs text-base-content/50">{metric.description}</div>
		</div>
	);
}

export default function DashboardPage() {
	const peak = Math.max(...cpuHistory);

	return (
		<div className="bg-base-200 border-base-300 rounded-box min-h-full border p-4 flex flex-col gap-4">
			<div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
				{metrics.map((metric) => <MetricCard key={metric.title} metric={metric} />)}
			</div>

			<div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
				<Panel title="Процесор за 24 години" className="xl:col-span-2">
					<div className="flex items-end gap-1 h-40" role="img" aria-label="Графік завантаження процесора за 24 години, пік 48%">
						{cpuHistory.map((value, index) => (
							<div key={index} className={`flex-1 rounded-t-sm ${value === peak ? 'bg-primary' : 'bg-primary/40'}`} style={{ height: `${(value / 60) * 100}%` }} />
						))}
					</div>
					<div className="flex justify-between mt-2 text-xs text-base-content/40 tabular-nums">
						<span>00:00</span>
						<span>06:00</span>
						<span>12:00</span>
						<span>18:00</span>
						<span>зараз</span>
					</div>
				</Panel>

				<Panel title="Мережа">
					<div className="flex flex-col gap-4">
						<div className="flex items-center gap-3">
							<div className="grid place-items-center size-10 rounded-field bg-success/15 text-success">
								<TbArrowDown className="size-5" />
							</div>
							<div>
								<div className="text-xl font-bold tabular-nums">12.4 Мбіт/с</div>
								<div className="text-xs text-base-content/50">Вхідний · 38 ГБ за добу</div>
							</div>
						</div>
						<div className="flex items-center gap-3">
							<div className="grid place-items-center size-10 rounded-field bg-info/15 text-info">
								<TbArrowUp className="size-5" />
							</div>
							<div>
								<div className="text-xl font-bold tabular-nums">3.1 Мбіт/с</div>
								<div className="text-xs text-base-content/50">Вихідний · 9.2 ГБ за добу</div>
							</div>
						</div>
						<div className="text-xs text-base-content/50">
							IP сервера:
							{' '}
							<span className="font-mono text-base-content/70">203.0.113.24</span>
						</div>
					</div>
				</Panel>
			</div>

			<div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
				<Panel title="Проекти" action={{ label: 'Усі проекти', to: '/projects' }}>
					<ul className="flex flex-col gap-2">
						{projects.map((project) => (
							<li key={project.name} className="flex items-center gap-3 text-sm">
								<span aria-hidden="true" className={`status ${projectStatus[project.status]}`} />
								<span className="font-mono truncate">{project.name}</span>
							</li>
						))}
					</ul>
				</Panel>

				<Panel title="Останні події" action={{ label: 'Журнал', to: '/logs' }}>
					<ul className="flex flex-col gap-2 text-sm">
						{events.map((event, index) => (
							<li key={index} className="flex gap-3">
								<span className="shrink-0 tabular-nums text-base-content/40">{event.time}</span>
								<span className={`min-w-0 truncate ${event.tone}`}>{event.text}</span>
							</li>
						))}
					</ul>
				</Panel>

				<div className="flex flex-col gap-4">
					<div role="alert" className="alert alert-error alert-soft items-start">
						<TbServerCog className="size-5 mt-0.5" />
						<div className="flex-1">
							<div className="font-semibold text-sm">1 сервіс з помилкою</div>
							<div className="text-xs">
								<span className="font-mono">example-api</span>
								{' '}
								не працює 12 хв
							</div>
						</div>
						<Link to="/services" className="btn btn-xs btn-error btn-soft">Відкрити</Link>
					</div>

					<div role="alert" className="alert alert-warning alert-soft items-start">
						<TbPackage className="size-5 mt-0.5" />
						<div className="flex-1">
							<div className="font-semibold text-sm">Доступно 12 оновлень</div>
							<div className="text-xs">з них 3 оновлення безпеки</div>
						</div>
						<button className="btn btn-xs btn-warning btn-soft">Оновити</button>
					</div>

					<div role="alert" className="alert alert-warning alert-soft items-start">
						<TbAlertTriangle className="size-5 mt-0.5" />
						<div className="flex-1">
							<div className="font-semibold text-sm">SSL закінчується через 9 днів</div>
							<div className="text-xs font-mono">staging.example.com</div>
						</div>
						<Link to="/domains" className="btn btn-xs btn-warning btn-soft">Відкрити</Link>
					</div>
				</div>
			</div>
		</div>
	);
}
