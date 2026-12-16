import { useState } from 'react';
import { TbLockOpen, TbPencil, TbPlus, TbSearch, TbShieldCheck, TbTrash } from 'react-icons/tb';
import { PortRanges, PortsSummary, PortsTable } from './PortsView';
import { Link } from 'react-router';

// Static mock data: the page is design-only for now, there is no backend connection yet.
type RuleAction = 'allow' | 'deny' | 'limit';

interface Rule {
	id: number;
	action: RuleAction;
	direction: 'in' | 'out';
	port: string;
	source: string;
	comment: string;
	isEnabled: boolean;
}

const rules: Rule[] = [
	{ id: 1, action: 'limit', direction: 'in', port: '22/tcp', source: 'Будь-яке', comment: 'SSH (обмеження спроб)', isEnabled: true },
	{ id: 2, action: 'allow', direction: 'in', port: '80/tcp', source: 'Будь-яке', comment: 'HTTP', isEnabled: true },
	{ id: 3, action: 'allow', direction: 'in', port: '443/tcp', source: 'Будь-яке', comment: 'HTTPS', isEnabled: true },
	{ id: 4, action: 'allow', direction: 'in', port: '443/udp', source: 'Будь-яке', comment: 'HTTP/3 (QUIC)', isEnabled: true },
	{ id: 5, action: 'allow', direction: 'in', port: '5432/tcp', source: '10.0.0.0/24', comment: 'PostgreSQL з локальної мережі', isEnabled: true },
	{ id: 6, action: 'allow', direction: 'in', port: '3000/tcp', source: '10.0.0.12', comment: 'swebpanel (тимчасово)', isEnabled: false },
	{ id: 7, action: 'deny', direction: 'in', port: '3306/tcp', source: 'Будь-яке', comment: 'MySQL назовні закрито', isEnabled: true },
	{ id: 8, action: 'deny', direction: 'out', port: '25/tcp', source: 'Будь-яке', comment: 'Вихідна пошта (антиспам)', isEnabled: true },
	{ id: 9, action: 'allow', direction: 'in', port: '27015/udp', source: 'Будь-яке', comment: 'Проект cs2: ігровий трафік', isEnabled: true },
	{ id: 10, action: 'allow', direction: 'in', port: '27015/tcp', source: 'Будь-яке', comment: 'Проект cs2: RCON', isEnabled: true },
	{ id: 11, action: 'allow', direction: 'in', port: '25565/tcp', source: 'Будь-яке', comment: 'Проект minecraft', isEnabled: true },
];

const actionView: Record<RuleAction, { label: string; badge: string }> = {
	allow: { label: 'Дозволити', badge: 'badge-success' },
	deny: { label: 'Заборонити', badge: 'badge-error' },
	limit: { label: 'Обмежити', badge: 'badge-warning' },
};

const bannedIps = [
	{ ip: '185.220.101.47', jail: 'sshd', since: '17:03', attempts: 6 },
	{ ip: '45.148.10.92', jail: 'sshd', since: '15:41', attempts: 9 },
	{ ip: '103.153.79.14', jail: 'nginx-botsearch', since: '11:20', attempts: 23 },
	{ ip: '91.92.249.110', jail: 'sshd', since: 'вчора', attempts: 5 },
];

function RuleRow({ rule }: { rule: Rule }) {
	const view = actionView[rule.action];

	return (
		<tr className={`group hover:bg-base-content/5 ${rule.isEnabled ? '' : 'opacity-50'}`}>
			<td className="w-10 tabular-nums text-base-content/40">{rule.id}</td>
			<td>
				<span className={`badge badge-soft badge-sm ${view.badge}`}>{view.label}</span>
			</td>
			<td className="text-base-content/70">{rule.direction === 'in' ? 'Вхідні' : 'Вихідні'}</td>
			<td className="font-mono">{rule.port}</td>
			<td className="font-mono text-base-content/70">{rule.source}</td>
			<td className="text-base-content/70">{rule.comment}</td>
			<td>
				<input type="checkbox" className="toggle toggle-xs" defaultChecked={rule.isEnabled} aria-label={`Правило ${rule.id} увімкнено`} />
			</td>
			<td>
				<div className="flex justify-end gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100">
					<button className="btn btn-neutral btn-xs btn-square" aria-label={`Редагувати правило ${rule.id}`} title="Редагувати">
						<TbPencil className="size-3.5" />
					</button>
					<button className="btn btn-neutral btn-xs btn-square" aria-label={`Видалити правило ${rule.id}`} title="Видалити">
						<TbTrash className="size-3.5" />
					</button>
				</div>
			</td>
		</tr>
	);
}

type Tab = 'rules' | 'ports';

const tabs: { id: Tab; title: string }[] = [
	{ id: 'rules', title: 'Правила' },
	{ id: 'ports', title: 'Порти' },
];

function RulesTable() {
	return (
		<table className="table table-sm table-pin-rows">
			<thead>
				<tr className="bg-base-300 text-base-content/50">
					<th>#</th>
					<th>Дія</th>
					<th>Напрямок</th>
					<th>Порт</th>
					<th>Джерело</th>
					<th>Коментар</th>
					<th>Активне</th>
					<th className="w-20" />
				</tr>
			</thead>
			<tbody>
				{rules.map((rule) => <RuleRow key={rule.id} rule={rule} />)}
			</tbody>
		</table>
	);
}

function BannedIps() {
	return (
		<aside className="hidden xl:flex flex-col w-80 shrink-0 border-l border-base-content/10" aria-label="Заблоковані IP">
			<div className="flex items-center justify-between px-4 py-2 border-b border-base-content/10">
				<span className="text-sm font-semibold">Заблоковані IP</span>
				<span className="badge badge-soft badge-error badge-sm">{bannedIps.length}</span>
			</div>
			<p className="px-4 pt-2 text-xs text-base-content/50">Автоматичні блокування fail2ban</p>
			<ul className="flex-1 min-h-0 overflow-auto p-2">
				{bannedIps.map((banned) => (
					<li key={banned.ip} className="group flex items-center gap-3 px-2 py-1.5 rounded-field hover:bg-base-content/5">
						<div className="flex-1 min-w-0">
							<div className="font-mono text-sm">{banned.ip}</div>
							<div className="text-xs text-base-content/50">
								{banned.jail}
								{' · '}
								{banned.attempts}
								{' спроб · з '}
								{banned.since}
							</div>
						</div>
						<button className="btn btn-ghost btn-xs btn-square opacity-0 group-hover:opacity-100 focus-visible:opacity-100" aria-label={`Розблокувати ${banned.ip}`} title="Розблокувати">
							<TbLockOpen className="size-3.5" />
						</button>
					</li>
				))}
			</ul>
		</aside>
	);
}

export default function FirewallPage() {
	const [tab, setTab] = useState<Tab>('rules');
	const isRules = tab === 'rules';

	return (
		<div className="bg-base-200 border-base-300 rounded-box h-full border p-4 flex flex-col min-h-0">
			<div className="flex flex-col flex-1 min-h-0 rounded-box border border-base-content/10 bg-base-300 overflow-hidden">
				<div className="flex items-center gap-4 p-2 bg-base-200/60">
					<div role="tablist" className="join">
						{tabs.map((item) => (
							<button key={item.id} role="tab" aria-selected={tab === item.id} className={`btn btn-sm join-item ${tab === item.id ? 'btn-primary' : 'btn-neutral'}`} onClick={() => setTab(item.id)}>
								{item.title}
							</button>
						))}
					</div>

					<label className="label gap-2 text-sm text-base-content cursor-pointer">
						<input type="checkbox" className="toggle toggle-sm toggle-success" defaultChecked />
						<TbShieldCheck className="size-4 text-success" />
						Файрвол увімкнено
					</label>

					<div className="hidden 2xl:flex items-center gap-3 text-xs text-base-content/60">
						<span>
							Вхідні за замовчуванням:
							{' '}
							<span className="text-error">заборонено</span>
						</span>
						<span>
							Вихідні:
							{' '}
							<span className="text-success">дозволено</span>
						</span>
					</div>

					<label className="input input-sm w-56 ml-auto bg-base-300">
						<TbSearch className="size-4 opacity-50" />
						<input type="search" placeholder={isRules ? 'Порт, IP або коментар' : 'Порт, процес або проект'} />
					</label>

					{isRules && (
						<Link to="/firewall/new" className="btn btn-primary btn-sm">
							<TbPlus className="size-4" />
							Додати правило
						</Link>
					)}
				</div>

				<div className="flex flex-1 min-h-0">
					<div className="flex-1 min-w-0 overflow-auto">
						{isRules ? <RulesTable /> : <PortsTable />}
					</div>
					{isRules ? <BannedIps /> : <PortRanges />}
				</div>

				<footer className="flex items-center gap-4 px-4 h-8 border-t border-base-content/10 text-xs text-base-content/60">
					{isRules
						? (
								<span>
									{rules.length}
									{' правил, '}
									{rules.filter((rule) => !rule.isEnabled).length}
									{' вимкнено'}
								</span>
							)
						: <PortsSummary />}
					<span className="ml-auto">ufw 0.36.2</span>
					<span>IPv6 увімкнено</span>
				</footer>
			</div>
		</div>
	);
}
