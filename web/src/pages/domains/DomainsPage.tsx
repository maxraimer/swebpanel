import { TbAlertTriangle, TbCertificate, TbCheck, TbDots, TbLockOff, TbPlus, TbRefresh, TbSearch, TbX } from 'react-icons/tb';
import { Link } from 'react-router';

// Static mock data: the page is design-only for now, there is no backend connection yet.
type SslState = 'valid' | 'expiring' | 'none';

interface Domain {
	name: string;
	project: string;
	ssl: SslState;
	sslUntil?: string;
	dnsOk: boolean;
	redirect?: string;
}

const domains: Domain[] = [
	{ name: 'example.com', project: 'example.com', ssl: 'valid', sslUntil: '12.03.2027', dnsOk: true },
	{ name: 'www.example.com', project: 'example.com', ssl: 'valid', sslUntil: '12.03.2027', dnsOk: true, redirect: 'example.com' },
	{ name: 'api.example.com', project: 'example-api', ssl: 'valid', sslUntil: '02.02.2027', dnsOk: true },
	{ name: 'staging.example.com', project: 'staging', ssl: 'expiring', sslUntil: '25.12.2026', dnsOk: true },
	{ name: 'docs.example.com', project: 'docs', ssl: 'valid', sslUntil: '18.02.2027', dnsOk: true },
	{ name: 'grafana.example.com', project: 'monitoring', ssl: 'valid', sslUntil: '27.02.2027', dnsOk: true },
	{ name: 'promo.example.com', project: 'landing', ssl: 'none', dnsOk: false },
];

function SslCell({ domain }: { domain: Domain }) {
	if (domain.ssl === 'none') {
		return (
			<span className="flex items-center gap-2 text-error">
				<TbLockOff className="size-4" />
				Немає сертифіката
			</span>
		);
	}
	const isExpiring = domain.ssl === 'expiring';
	return (
		<span className={`flex items-center gap-2 ${isExpiring ? 'text-warning' : 'text-success'}`}>
			{isExpiring ? <TbAlertTriangle className="size-4" /> : <TbCertificate className="size-4" />}
			<span>
				{isExpiring ? 'Закінчується ' : 'До '}
				<span className="tabular-nums">{domain.sslUntil}</span>
			</span>
		</span>
	);
}

function DomainRow({ domain }: { domain: Domain }) {
	return (
		<tr className="group hover:bg-base-content/5">
			<td>
				<div className="font-mono">{domain.name}</div>
				{domain.redirect && (
					<div className="text-xs text-base-content/50">
						{'Переадресація → '}
						<span className="font-mono">{domain.redirect}</span>
					</div>
				)}
			</td>
			<td className="text-base-content/70">{domain.project}</td>
			<td>
				<SslCell domain={domain} />
			</td>
			<td>
				{domain.dnsOk
					? <span className="flex items-center gap-1 text-success"><TbCheck className="size-4" />Вказує на сервер</span>
					: <span className="flex items-center gap-1 text-error"><TbX className="size-4" />Інший IP</span>}
			</td>
			<td>
				<div className="flex justify-end gap-1">
					{domain.ssl !== 'valid' && (
						<button className="btn btn-neutral btn-xs" disabled={!domain.dnsOk}>
							<TbRefresh className="size-3.5" />
							{domain.ssl === 'none' ? 'Випустити SSL' : 'Оновити SSL'}
						</button>
					)}
					<button className="btn btn-ghost btn-xs btn-square" aria-label={`Дії для ${domain.name}`} title="Інші дії">
						<TbDots className="size-4" />
					</button>
				</div>
			</td>
		</tr>
	);
}

export default function DomainsPage() {
	return (
		<div className="bg-base-200 border-base-300 rounded-box h-full border p-4 flex flex-col min-h-0">
			<div className="flex flex-col flex-1 min-h-0 rounded-box border border-base-content/10 bg-base-300 overflow-hidden">
				<div className="flex items-center gap-2 p-2 bg-base-200/60">
					<label className="input input-sm w-64 bg-base-300">
						<TbSearch className="size-4 opacity-50" />
						<input type="search" placeholder="Пошук домену" />
					</label>

					<span className="ml-2 text-xs text-base-content/50">
						{'IP сервера для A-записів: '}
						<span className="font-mono text-base-content/70">203.0.113.24</span>
					</span>

					<Link to="/domains/new" className="btn btn-primary btn-sm ml-auto">
						<TbPlus className="size-4" />
						Додати домен
					</Link>
				</div>

				<div role="alert" className="alert alert-warning alert-soft rounded-none py-2 text-sm">
					<TbAlertTriangle className="size-4" />
					<span>
						{'DNS для '}
						<span className="font-mono">promo.example.com</span>
						{' вказує на інший IP — сертифікат не можна випустити, доки A-запис не зміниться.'}
					</span>
				</div>

				<div className="flex-1 min-h-0 overflow-auto">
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
							{domains.map((domain) => <DomainRow key={domain.name} domain={domain} />)}
						</tbody>
					</table>
				</div>

				<footer className="flex items-center gap-4 px-4 h-8 border-t border-base-content/10 text-xs text-base-content/60">
					<span>
						{domains.length}
						{' доменів'}
					</span>
					<span className="ml-auto">Let's Encrypt · автооновлення за 30 днів до закінчення</span>
				</footer>
			</div>
		</div>
	);
}
