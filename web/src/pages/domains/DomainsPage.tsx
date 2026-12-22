import { TbAlertTriangle, TbCertificate, TbCheck, TbExternalLink, TbFileCode, TbLockOff, TbPlus, TbQuestionMark, TbRefresh, TbSearch, TbTrash, TbWorld, TbX } from 'react-icons/tb';
import { Link, useNavigate } from 'react-router';
import type { Domain } from 'swebpanel-shared';
import { useDomains, useIssueCertificate, useRemoveDomain } from '../../api/domains';
import ActionsMenu from '../../components/ActionsMenu';
import { useConfirm } from '../../components/confirm/context';
import { useNotify } from '../../components/notifications/context';
import EmptyState from '../../components/states/EmptyState';
import ErrorState from '../../components/states/ErrorState';
import SkeletonRows from '../../components/states/SkeletonRows';
import { useSearchParam } from '../../hooks/useSearchParam';
import { formatDate } from '../../utils/format';

function daysLeft(domain: Domain): number | null {
	return domain.certificate ? Math.floor((Date.parse(domain.certificate.expiresAt) - Date.now()) / 86_400_000) : null;
}

function SslCell({ domain }: { domain: Domain }) {
	const days = daysLeft(domain);
	if (!domain.certificate || days === null) {
		return (
			<span className={`flex items-center gap-2 ${domain.https ? 'text-error' : 'text-base-content/50'}`}>
				<TbLockOff className="size-4" />
				{domain.https ? 'Немає сертифіката' : 'Лише HTTP'}
			</span>
		);
	}
	const isExpiring = days <= 14;
	return (
		<span className={`flex items-center gap-2 ${isExpiring ? 'text-warning' : 'text-success'}`} title={`${domain.certificate.issuer} · ${domain.certificate.names.join(', ')}`}>
			{isExpiring ? <TbAlertTriangle className="size-4" /> : <TbCertificate className="size-4" />}
			<span>
				{isExpiring ? 'Закінчується ' : 'До '}
				<span className="tabular-nums">{formatDate(domain.certificate.expiresAt)}</span>
			</span>
		</span>
	);
}

function DnsCell({ domain }: { domain: Domain }) {
	if (domain.dns === null) {
		return <span className="flex items-center gap-1 text-base-content/50"><TbQuestionMark className="size-4" />Не вдалося перевірити</span>;
	}
	if (domain.dns.pointsHere) {
		return <span className="flex items-center gap-1 text-success"><TbCheck className="size-4" />Вказує на сервер</span>;
	}
	const title = domain.dns.addresses.length > 0 ? domain.dns.addresses.join(', ') : 'записів немає';
	return <span className="flex items-center gap-1 text-error" title={title}><TbX className="size-4" />{domain.dns.addresses.length > 0 ? 'Інший IP' : 'Немає A-запису'}</span>;
}

function DomainRow({ domain }: { domain: Domain }) {
	const issue = useIssueCertificate();
	const remove = useRemoveDomain();
	const confirm = useConfirm();
	const notify = useNotify();
	const navigate = useNavigate();
	const days = daysLeft(domain);
	const needsCertificate = domain.certificate === null || (days !== null && days <= 14);

	function handleIssue() {
		issue.mutate(domain.name, { onSuccess: ({ jobId }) => void navigate(`/jobs/${jobId}`) });
	}

	async function handleRemove() {
		const message = 'Конфігурація nginx і сертифікат будуть видалені. Проект і його файли залишаться.';
		if (await confirm({ title: `Видалити домен ${domain.name}?`, message, typeToConfirm: domain.name })) {
			remove.mutateAsync(domain.name).then(() => notify({ type: 'success', title: `Домен ${domain.name} видалено` }), () => undefined);
		}
	}

	const menuItems = [
		{ label: 'Відкрити сайт', icon: TbExternalLink, onSelect: () => window.open(`${domain.certificate ? 'https' : 'http'}://${domain.name}`, '_blank', 'noopener') },
		{ label: 'Конфігурація nginx', icon: TbFileCode, to: `/web-servers?file=${encodeURIComponent(domain.nginxFile)}` },
		null,
		{ label: 'Видалити', icon: TbTrash, isDanger: true, onSelect: () => void handleRemove() },
	];

	return (
		<tr className="group hover:bg-base-content/5">
			<td>
				<div className="font-mono">{domain.name}</div>
				{domain.www !== 'none' && (
					<div className="text-xs text-base-content/50">
						<span className="font-mono">{`www.${domain.name}`}</span>
						{domain.www === 'redirect' ? ' → переадресація' : ' — теж обслуговується'}
					</div>
				)}
			</td>
			<td className="text-base-content/70">
				{domain.project ? <Link to={`/projects?q=${encodeURIComponent(domain.project)}`} className="hover:text-primary">{domain.project}</Link> : '—'}
				<div className="text-xs text-base-content/40 font-mono">{domain.target}</div>
			</td>
			<td>
				<SslCell domain={domain} />
			</td>
			<td>
				<DnsCell domain={domain} />
			</td>
			<td>
				<div className="flex justify-end gap-1">
					{needsCertificate && (
						<button className="btn btn-neutral btn-xs" disabled={issue.isPending || domain.dns?.pointsHere === false} title={domain.dns?.pointsHere === false ? 'Спершу спрямуйте A-запис на сервер' : undefined} onClick={handleIssue}>
							<TbRefresh className="size-3.5" />
							{domain.certificate ? 'Оновити SSL' : 'Випустити SSL'}
						</button>
					)}
					<ActionsMenu label={`Дії для ${domain.name}`} items={menuItems} />
				</div>
			</td>
		</tr>
	);
}

export default function DomainsPage() {
	const { data, isPending, isLoadingError, error, refetch } = useDomains();
	const [query, setQuery] = useSearchParam<string>('q', '');
	const needle = query.trim().toLowerCase();
	const domains = (data?.domains ?? []).filter((domain) => needle === '' || domain.name.includes(needle) || (domain.project ?? '').includes(needle));
	const wrongDns = (data?.domains ?? []).filter((domain) => domain.dns?.pointsHere === false);

	let content: React.ReactNode;
	if (isLoadingError) {
		content = <ErrorState message={error.message} onRetry={() => void refetch()} />;
	} else if (!isPending && domains.length === 0) {
		const action = <Link to="/domains/new" className="btn btn-primary btn-sm"><TbPlus className="size-4" />Додати домен</Link>;
		content = <EmptyState icon={TbWorld} title={needle ? 'Нічого не знайдено' : 'Доменів ще немає'} description={needle ? undefined : 'Домен спрямовує сайт на проект: nginx, сертифікат Let\'s Encrypt і переадресація на HTTPS налаштуються самі.'} action={needle ? undefined : action} />;
	} else {
		content = (
			<table className="table table-sm table-pin-rows">
				<thead>
					<tr className="bg-base-300 text-base-content/50">
						<th>Домен</th>
						<th>Проект</th>
						<th>SSL</th>
						<th>DNS</th>
						<th className="w-48" />
					</tr>
				</thead>
				<tbody>
					{isPending && <SkeletonRows columns={5} />}
					{domains.map((domain) => <DomainRow key={domain.name} domain={domain} />)}
				</tbody>
			</table>
		);
	}

	return (
		<div className="bg-base-200 border-base-300 rounded-box h-full border p-4 flex flex-col min-h-0">
			<div className="flex flex-col flex-1 min-h-0 rounded-box border border-base-content/10 bg-base-300 overflow-hidden">
				<div className="flex items-center gap-2 p-2 bg-base-200/60">
					<label className="input input-sm w-64 bg-base-300">
						<TbSearch className="size-4 opacity-50" />
						<input type="search" placeholder="Пошук домену" value={query} onChange={(event) => setQuery(event.target.value)} />
					</label>

					{data && (
						<span className="ml-2 text-xs text-base-content/50">
							{'IP сервера для A-записів: '}
							<span className="font-mono text-base-content/70">{data.serverAddresses.join(', ') || '—'}</span>
						</span>
					)}

					<Link to="/domains/new" className="btn btn-primary btn-sm ml-auto">
						<TbPlus className="size-4" />
						Додати домен
					</Link>
				</div>

				{data && !data.isNginxInstalled && (
					<div role="alert" className="alert alert-warning alert-soft rounded-none py-2 text-sm">
						<TbAlertTriangle className="size-4" />
						<span>nginx не встановлено: домени не працюватимуть, доки не виконаєте apt install nginx.</span>
					</div>
				)}
				{data?.isNginxInstalled && !data.isCertbotInstalled && (
					<div role="alert" className="alert alert-info alert-soft rounded-none py-2 text-sm">
						<TbCertificate className="size-4" />
						<span>Для сертифікатів Let's Encrypt потрібен certbot: apt install certbot.</span>
					</div>
				)}
				{wrongDns.length > 0 && (
					<div role="alert" className="alert alert-warning alert-soft rounded-none py-2 text-sm">
						<TbAlertTriangle className="size-4" />
						<span>
							{'DNS для '}
							<span className="font-mono">{wrongDns.map((domain) => domain.name).join(', ')}</span>
							{' не вказує на цей сервер — сертифікат не можна випустити, доки A-запис не зміниться.'}
						</span>
					</div>
				)}

				<div className="flex-1 min-h-0 overflow-auto">{content}</div>

				<footer className="flex items-center gap-4 px-4 h-8 border-t border-base-content/10 text-xs text-base-content/60">
					<span>{`${data?.domains.length ?? 0} доменів`}</span>
					<span className="ml-auto">Let's Encrypt · certbot оновлює сертифікати сам за 30 днів до закінчення</span>
				</footer>
			</div>
		</div>
	);
}
