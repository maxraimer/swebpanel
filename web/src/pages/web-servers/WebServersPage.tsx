import { TbChecks, TbDeviceFloppy, TbFileCode, TbPlus, TbRefresh } from 'react-icons/tb';
import { Link } from 'react-router';

// Static mock data: the page is design-only for now, there is no backend connection yet.
const sites = [
	{ file: 'example.com.conf', isEnabled: true },
	{ file: 'api.example.com.conf', isEnabled: true },
	{ file: 'staging.example.com.conf', isEnabled: false },
	{ file: 'docs.example.com.conf', isEnabled: true },
	{ file: 'grafana.example.com.conf', isEnabled: true },
	{ file: 'default', isEnabled: false },
];

const selectedFile = 'api.example.com.conf';

const config = `server {
    listen 443 ssl;
    listen [::]:443 ssl;
    http2 on;
    server_name api.example.com;

    ssl_certificate     /etc/letsencrypt/live/api.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/api.example.com/privkey.pem;

    client_max_body_size 20m;

    location / {
        proxy_pass http://127.0.0.1:4000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }

    access_log /var/log/nginx/api.example.com.access.log;
    error_log  /var/log/nginx/api.example.com.error.log warn;
}`;

const stats = [
	{ title: 'Стан', value: 'Працює', tone: 'text-success' },
	{ title: 'Версія', value: 'nginx 1.26.2', tone: '' },
	{ title: 'Воркери', value: '4', tone: '' },
	{ title: 'Активні з\'єднання', value: '37', tone: '' },
	{ title: 'Запитів/с', value: '18.4', tone: '' },
];

export default function WebServersPage() {
	const lines = config.split('\n');

	return (
		<div className="bg-base-200 border-base-300 rounded-box h-full border p-4 flex flex-col gap-4 min-h-0">
			<div className="flex flex-wrap items-center gap-x-8 gap-y-2 px-4 py-3 rounded-box border border-base-content/10 bg-base-300">
				{stats.map((stat) => (
					<div key={stat.title}>
						<div className="text-xs text-base-content/50">{stat.title}</div>
						<div className={`font-semibold tabular-nums ${stat.tone}`}>{stat.value}</div>
					</div>
				))}
				<div className="flex gap-2 ml-auto">
					<button className="btn btn-neutral btn-sm">
						<TbChecks className="size-4" />
						Перевірити конфігурацію
					</button>
					<button className="btn btn-neutral btn-sm">
						<TbRefresh className="size-4" />
						Перезавантажити
					</button>
				</div>
			</div>

			<div className="flex flex-1 min-h-0 rounded-box border border-base-content/10 bg-base-300 overflow-hidden">
				<nav className="flex flex-col w-64 shrink-0 border-r border-base-content/10" aria-label="Конфігурації сайтів">
					<div className="flex items-center justify-between px-4 h-10 border-b border-base-content/10">
						<span className="text-sm font-semibold">Сайти</span>
						<Link to="/web-servers/new" className="btn btn-ghost btn-xs btn-square" aria-label="Новий сайт" title="Новий сайт">
							<TbPlus className="size-4" />
						</Link>
					</div>
					<ul className="menu w-full flex-1 min-h-0 overflow-auto flex-nowrap p-2 gap-1">
						{sites.map((site) => (
							<li key={site.file}>
								<a className={site.file === selectedFile ? 'menu-active' : ''}>
									<TbFileCode className="size-4" />
									<span className={`flex-1 truncate font-mono text-xs ${site.isEnabled ? '' : 'text-base-content/40'}`}>{site.file}</span>
									{!site.isEnabled && <span className="badge badge-ghost badge-xs">вимк.</span>}
								</a>
							</li>
						))}
					</ul>
					<p className="px-4 py-2 text-xs text-base-content/40 font-mono border-t border-base-content/10">/etc/nginx/sites-available</p>
				</nav>

				<div className="flex flex-col flex-1 min-w-0">
					<div className="flex items-center gap-3 px-4 h-10 border-b border-base-content/10">
						<span className="font-mono text-sm">{selectedFile}</span>
						<span className="badge badge-soft badge-warning badge-sm">Не збережено</span>
						<label className="label gap-2 ml-auto text-sm cursor-pointer">
							<input type="checkbox" className="toggle toggle-xs toggle-success" defaultChecked />
							Увімкнено
						</label>
						<button className="btn btn-primary btn-sm">
							<TbDeviceFloppy className="size-4" />
							Зберегти й застосувати
						</button>
					</div>

					<div className="flex-1 min-h-0 overflow-auto py-3 font-mono text-xs leading-relaxed">
						{lines.map((line, index) => (
							<div key={index} className="flex hover:bg-base-content/5">
								<span className="w-12 shrink-0 pr-4 text-right text-base-content/30 select-none tabular-nums">{index + 1}</span>
								<span className="whitespace-pre text-base-content/80">{line}</span>
							</div>
						))}
					</div>

					<footer className="flex items-center gap-2 px-4 h-8 border-t border-base-content/10 text-xs">
						<span aria-hidden="true" className="status status-success" />
						<span className="text-success">nginx -t: синтаксис коректний</span>
						<span className="ml-auto text-base-content/50">
							{lines.length}
							{' рядків · UTF-8'}
						</span>
					</footer>
				</div>
			</div>
		</div>
	);
}
