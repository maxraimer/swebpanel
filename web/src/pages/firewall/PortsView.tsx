import { TbAlertTriangle } from 'react-icons/tb';
import { Link } from 'react-router';

// Static mock data: the page is design-only for now, there is no backend connection yet.
// One row per listening socket (ss -tulpn) or port reserved by a project, joined with
// the firewall rules, so it is visible who uses a port and whether it is reachable.
type Exposure = 'open' | 'restricted' | 'local' | 'blocked' | 'idle';

interface PortEntry {
	port: number;
	protocol: 'tcp' | 'udp';
	address: string;
	process?: { name: string; pid: number };
	project?: string;
	user: string;
	exposure: Exposure;
	note?: string;
}

const ports: PortEntry[] = [
	{ port: 22, protocol: 'tcp', address: '0.0.0.0', process: { name: 'sshd', pid: 812 }, user: 'root', exposure: 'open', note: 'з обмеженням спроб' },
	{ port: 80, protocol: 'tcp', address: '0.0.0.0', process: { name: 'nginx', pid: 1042 }, project: 'усі сайти', user: 'www-data', exposure: 'open' },
	{ port: 443, protocol: 'tcp', address: '0.0.0.0', process: { name: 'nginx', pid: 1042 }, project: 'усі сайти', user: 'www-data', exposure: 'open' },
	{ port: 443, protocol: 'udp', address: '0.0.0.0', process: { name: 'nginx', pid: 1042 }, project: 'усі сайти', user: 'www-data', exposure: 'open' },
	{ port: 3000, protocol: 'tcp', address: '127.0.0.1', process: { name: 'node', pid: 2210 }, project: 'swebpanel', user: 'root', exposure: 'local' },
	{ port: 3001, protocol: 'tcp', address: '127.0.0.1', process: { name: 'docker-proxy', pid: 1388 }, project: 'monitoring', user: 'root', exposure: 'local' },
	{ port: 4000, protocol: 'tcp', address: '127.0.0.1', project: 'example-api', user: 'deploy', exposure: 'local', note: 'процес не запущений' },
	{ port: 5432, protocol: 'tcp', address: '10.0.0.5', process: { name: 'postgres', pid: 1108 }, user: 'postgres', exposure: 'restricted', note: 'лише 10.0.0.0/24' },
	{ port: 6379, protocol: 'tcp', address: '127.0.0.1', process: { name: 'redis-server', pid: 1131 }, user: 'redis', exposure: 'local' },
	{ port: 25565, protocol: 'tcp', address: '0.0.0.0', project: 'minecraft', user: 'minecraft', exposure: 'idle' },
	{ port: 27015, protocol: 'udp', address: '0.0.0.0', process: { name: 'cs2', pid: 20488 }, project: 'cs2', user: 'cs2', exposure: 'open', note: 'ігровий трафік' },
	{ port: 27015, protocol: 'tcp', address: '0.0.0.0', process: { name: 'cs2', pid: 20488 }, project: 'cs2', user: 'cs2', exposure: 'open', note: 'RCON' },
	{ port: 27020, protocol: 'udp', address: '0.0.0.0', process: { name: 'cs2', pid: 20488 }, project: 'cs2', user: 'cs2', exposure: 'blocked', note: 'SourceTV' },
];

const exposureView: Record<Exposure, { label: string; badge: string; hint: string }> = {
	open: { label: 'Відкрито', badge: 'badge-success', hint: 'Доступний з інтернету' },
	restricted: { label: 'Обмежено', badge: 'badge-info', hint: 'Доступний лише з дозволених адрес' },
	local: { label: 'Локальний', badge: 'badge-ghost text-base-content/60', hint: 'Слухає лише 127.0.0.1, ззовні недоступний' },
	blocked: { label: 'Закрито файрволом', badge: 'badge-warning', hint: 'Процес слухає всі інтерфейси, але файрвол не пускає трафік' },
	idle: { label: 'Ніхто не слухає', badge: 'badge-warning', hint: 'Правило файрвола відкрите, але процес не запущений' },
};

const ranges = [
	{ title: 'Ігрові сервери', from: 27000, to: 27099, used: 3, next: 27030 },
	{ title: 'Веб-застосунки', from: 4000, to: 4999, used: 1, next: 4001 },
	{ title: 'Внутрішні сервіси', from: 3000, to: 3999, used: 2, next: 3002 },
];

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
					? <Link to="/projects" className="text-sm hover:text-primary">{entry.project}</Link>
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

export function PortsTable() {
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
				{ports.map((entry) => <PortRow key={`${entry.port}/${entry.protocol}`} entry={entry} />)}
			</tbody>
		</table>
	);
}

export function PortRanges() {
	const warnings = ports.filter((entry) => entry.exposure === 'blocked' || entry.exposure === 'idle');

	return (
		<aside className="hidden xl:flex flex-col gap-3 w-80 shrink-0 p-4 border-l border-base-content/10" aria-label="Діапазони портів">
			<div className="flex items-center justify-between">
				<span className="text-sm font-semibold">Діапазони портів</span>
				<button className="btn btn-ghost btn-xs">Змінити</button>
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
							{'Наступний вільний '}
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
