import { TbLockOpen, TbPencil, TbPlus, TbSearch, TbShieldCheck, TbShieldX, TbTrash } from 'react-icons/tb';
import { Link } from 'react-router';
import type { FirewallRule, RuleAction } from 'swebpanel-shared';
import { useBanned, useFirewall, useRemoveRule, useSetFirewallEnabled, useSetRuleEnabled, useUnban } from '../../api/firewall';
import { useConfirm } from '../../components/confirm/context';
import { useNotify } from '../../components/notifications/context';
import EmptyState from '../../components/states/EmptyState';
import ErrorState from '../../components/states/ErrorState';
import SkeletonRows from '../../components/states/SkeletonRows';
import { useSearchParam } from '../../hooks/useSearchParam';
import { PortRanges, PortsSummary, PortsTable } from './PortsView';

const actionView: Record<RuleAction, { label: string; badge: string }> = {
	allow: { label: 'Дозволити', badge: 'badge-success' },
	deny: { label: 'Заборонити', badge: 'badge-error' },
	reject: { label: 'Відхилити', badge: 'badge-error' },
	limit: { label: 'Обмежити', badge: 'badge-warning' },
};

const policyView: Record<string, { label: string; className: string }> = {
	allow: { label: 'дозволено', className: 'text-success' },
	deny: { label: 'заборонено', className: 'text-error' },
	reject: { label: 'відхилено', className: 'text-error' },
};

function ruleTitle(rule: FirewallRule): string {
	return `${rule.port}${rule.protocol === 'any' ? '' : `/${rule.protocol}`}`;
}

function RuleRow({ rule, index }: { rule: FirewallRule; index: number }) {
	const view = actionView[rule.action];
	const setEnabled = useSetRuleEnabled();
	const remove = useRemoveRule();
	const confirm = useConfirm();
	const notify = useNotify();

	async function handleRemove() {
		const message = `Правило «${view.label} ${ruleTitle(rule)} з ${rule.source === 'any' ? 'будь-якої адреси' : rule.source}» буде видалено.`;
		if (await confirm({ title: 'Видалити правило?', message })) {
			remove.mutateAsync(rule.id).then(() => notify({ type: 'success', title: `Правило ${ruleTitle(rule)} видалено` }), () => undefined);
		}
	}

	return (
		<tr className={`group hover:bg-base-content/5 ${rule.isEnabled ? '' : 'opacity-50'}`}>
			<td className="w-10 tabular-nums text-base-content/40">{index + 1}</td>
			<td>
				<span className={`badge badge-soft badge-sm ${view.badge}`}>{view.label}</span>
			</td>
			<td className="text-base-content/70">{rule.direction === 'in' ? 'Вхідні' : 'Вихідні'}</td>
			<td className="font-mono">{ruleTitle(rule)}</td>
			<td className="font-mono text-base-content/70">{rule.source === 'any' ? 'Будь-яке' : rule.source}</td>
			<td className="text-base-content/70">
				{rule.comment}
				{rule.project && <Link to="/projects" className="badge badge-soft badge-sm badge-secondary ml-2">{rule.project}</Link>}
			</td>
			<td>
				<input type="checkbox" className="toggle toggle-xs" checked={rule.isEnabled} disabled={setEnabled.isPending} aria-label={`Правило ${ruleTitle(rule)} увімкнено`} onChange={(event) => setEnabled.mutate({ id: rule.id, isEnabled: event.target.checked })} />
			</td>
			<td>
				<div className="flex justify-end gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100">
					<Link to={`/firewall/new?edit=${rule.id}`} className="btn btn-neutral btn-xs btn-square" aria-label={`Редагувати правило ${ruleTitle(rule)}`} title="Редагувати">
						<TbPencil className="size-3.5" />
					</Link>
					<button className="btn btn-neutral btn-xs btn-square" aria-label={`Видалити правило ${ruleTitle(rule)}`} title="Видалити" disabled={remove.isPending} onClick={() => void handleRemove()}>
						<TbTrash className="size-3.5" />
					</button>
				</div>
			</td>
		</tr>
	);
}

const tabValues = ['rules', 'ports'] as const;
type Tab = typeof tabValues[number];

const tabs: { id: Tab; title: string }[] = [
	{ id: 'rules', title: 'Правила' },
	{ id: 'ports', title: 'Порти' },
];

function RulesTable({ rules, isPending }: { rules: FirewallRule[]; isPending: boolean }) {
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
				{isPending && <SkeletonRows columns={8} />}
				{rules.map((rule, index) => <RuleRow key={rule.id} rule={rule} index={index} />)}
			</tbody>
		</table>
	);
}

function BannedIps() {
	const { data } = useBanned();
	const unban = useUnban();
	const notify = useNotify();
	const items = data?.items ?? [];

	function handleUnban(ip: string) {
		unban.mutateAsync(ip).then(() => notify({ type: 'success', title: `IP ${ip} розблоковано` }), () => undefined);
	}

	return (
		<aside className="hidden xl:flex flex-col w-80 shrink-0 border-l border-base-content/10" aria-label="Заблоковані IP">
			<div className="flex items-center justify-between px-4 py-2 border-b border-base-content/10">
				<span className="text-sm font-semibold">Заблоковані IP</span>
				<span className="badge badge-soft badge-error badge-sm">{items.length}</span>
			</div>
			<p className="px-4 pt-2 text-xs text-base-content/50">
				{data?.isInstalled === false ? 'fail2ban не встановлено: автоматичного блокування немає (apt install fail2ban).' : 'Автоматичні блокування fail2ban'}
			</p>
			<ul className="flex-1 min-h-0 overflow-auto p-2">
				{items.map((banned) => (
					<li key={`${banned.jail}/${banned.ip}`} className="group flex items-center gap-3 px-2 py-1.5 rounded-field hover:bg-base-content/5">
						<div className="flex-1 min-w-0">
							<div className="font-mono text-sm">{banned.ip}</div>
							<div className="text-xs text-base-content/50">{banned.jail}</div>
						</div>
						<button className="btn btn-ghost btn-xs btn-square opacity-0 group-hover:opacity-100 focus-visible:opacity-100" aria-label={`Розблокувати ${banned.ip}`} title="Розблокувати" disabled={unban.isPending} onClick={() => handleUnban(banned.ip)}>
							<TbLockOpen className="size-3.5" />
						</button>
					</li>
				))}
			</ul>
		</aside>
	);
}

function FirewallSwitch({ isEnabled }: { isEnabled: boolean }) {
	const setEnabled = useSetFirewallEnabled();
	const confirm = useConfirm();
	const notify = useNotify();
	const Icon = isEnabled ? TbShieldCheck : TbShieldX;

	async function toggle(next: boolean) {
		if (!next && !await confirm({ title: 'Вимкнути файрвол?', message: 'Усі порти, що слухають назовні, стануть доступні з інтернету.', confirmLabel: 'Вимкнути' })) {
			return;
		}
		setEnabled.mutate(next, { onSuccess: () => notify({ type: next ? 'success' : 'warning', title: next ? 'Файрвол увімкнено' : 'Файрвол вимкнено' }) });
	}

	return (
		<label className="label gap-2 text-sm text-base-content cursor-pointer">
			<input type="checkbox" className="toggle toggle-sm toggle-success" checked={isEnabled} disabled={setEnabled.isPending} onChange={(event) => void toggle(event.target.checked)} />
			<Icon className={`size-4 ${isEnabled ? 'text-success' : 'text-error'}`} />
			{isEnabled ? 'Файрвол увімкнено' : 'Файрвол вимкнено'}
		</label>
	);
}

export default function FirewallPage() {
	const [tab, setTab] = useSearchParam<Tab>('tab', 'rules', tabValues);
	const [query, setQuery] = useSearchParam<string>('q', '');
	const { data: status, isPending, isLoadingError, error, refetch } = useFirewall();
	const isRules = tab === 'rules';
	const needle = query.trim().toLowerCase();
	const rules = (status?.rules ?? []).filter((rule) => needle === '' || [rule.port, rule.source, rule.comment, rule.project ?? ''].some((text) => text.toLowerCase().includes(needle)));
	const incoming = policyView[status?.defaultIncoming ?? 'deny'];
	const outgoing = policyView[status?.defaultOutgoing ?? 'allow'];

	let rulesContent: React.ReactNode;
	if (isLoadingError) {
		rulesContent = <ErrorState message={error.message} onRetry={() => void refetch()} />;
	} else if (status?.isInstalled === false) {
		rulesContent = <EmptyState icon={TbShieldX} title="ufw не встановлено" description="Встановіть його: apt install ufw" />;
	} else if (!isPending && rules.length === 0) {
		const action = <Link to="/firewall/new" className="btn btn-primary btn-sm"><TbPlus className="size-4" />Додати правило</Link>;
		rulesContent = <EmptyState icon={TbShieldCheck} title={needle ? 'Нічого не знайдено' : 'Правил ще немає'} action={needle ? undefined : action} />;
	} else {
		rulesContent = <RulesTable rules={rules} isPending={isPending} />;
	}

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

					{status && status.isInstalled && <FirewallSwitch isEnabled={status.isEnabled} />}

					{status && (
						<div className="hidden 2xl:flex items-center gap-3 text-xs text-base-content/60">
							<span>
								Вхідні за замовчуванням:
								{' '}
								<span className={incoming.className}>{incoming.label}</span>
							</span>
							<span>
								Вихідні:
								{' '}
								<span className={outgoing.className}>{outgoing.label}</span>
							</span>
						</div>
					)}

					<label className="input input-sm w-56 ml-auto bg-base-300">
						<TbSearch className="size-4 opacity-50" />
						<input type="search" placeholder={isRules ? 'Порт, IP або коментар' : 'Порт, процес або проект'} value={query} onChange={(event) => setQuery(event.target.value)} />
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
						{isRules ? rulesContent : <PortsTable query={needle} />}
					</div>
					{isRules ? <BannedIps /> : <PortRanges />}
				</div>

				<footer className="flex items-center gap-4 px-4 h-8 border-t border-base-content/10 text-xs text-base-content/60">
					{isRules
						? (
								<span>
									{status?.rules.length ?? 0}
									{' правил, '}
									{status?.rules.filter((rule) => !rule.isEnabled).length ?? 0}
									{' вимкнено'}
								</span>
							)
						: <PortsSummary />}
					<span className="ml-auto">{status?.version}</span>
					{status && <span>{status.ipv6 ? 'IPv6 увімкнено' : 'IPv6 вимкнено'}</span>}
				</footer>
			</div>
		</div>
	);
}
