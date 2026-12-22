import { delay, http, HttpResponse } from 'msw';
import { createDomainRequestSchema, createProjectRequestSchema, createSiteRequestSchema, saveNginxSiteSchema } from 'swebpanel-shared';
import type { Domain, NginxStatus, Preview, Project, ProjectSuggestion } from 'swebpanel-shared';
import { apiError } from '../apiError';
import { readJson } from '../readJson';
import { requireElevation, requireSession } from './auth';
import { startJob } from './jobs';

const day = 86_400_000;

const projects: Project[] = [
	{ name: 'example-com', kind: 'php', category: 'web', title: 'example.com', state: 'static', user: 'example-com', directory: '/var/www/example-com', unit: null, ports: [], domains: ['example.com'], repo: 'git@github.com:example/site.git', branch: 'main', lastDeploy: { commit: 'a1c9e42', at: new Date(Date.now() - 2 * day).toISOString() }, resources: null, createdAt: '2026-10-01T10:00:00.000Z' },
	{ name: 'example-api', kind: 'node', category: 'web', title: 'api.example.com', state: 'failed', user: 'example-api', directory: '/var/www/example-api', unit: 'swebpanel-example-api.service', ports: [{ port: 4000, protocol: 'tcp', isPublic: false }], domains: ['api.example.com'], repo: 'https://github.com/example/api.git', branch: 'main', lastDeploy: { commit: '7f3d0b1', at: new Date(Date.now() - 3600_000).toISOString() }, resources: null, createdAt: '2026-10-02T10:00:00.000Z' },
	{ name: 'cs2', kind: 'cs2', category: 'game', title: 'Retake | 5v5', state: 'running', user: 'cs2', directory: '/srv/cs2', unit: 'swebpanel-cs2.service', ports: [{ port: 27015, protocol: 'tcp', isPublic: true }, { port: 27015, protocol: 'udp', isPublic: true }], domains: [], repo: null, branch: 'main', lastDeploy: null, resources: { cpuSeconds: 18_340, memory: 2.9e9 }, createdAt: '2026-11-01T10:00:00.000Z' },
	{ name: 'minecraft', kind: 'minecraft', category: 'game', title: 'minecraft', state: 'stopped', user: 'minecraft', directory: '/srv/minecraft', unit: 'swebpanel-minecraft.service', ports: [{ port: 27016, protocol: 'tcp', isPublic: true }], domains: [], repo: null, branch: 'main', lastDeploy: null, resources: null, createdAt: '2026-11-03T10:00:00.000Z' },
	{ name: 'monitoring', kind: 'docker', category: 'docker', title: 'grafana.example.com', state: 'running', user: 'monitoring', directory: '/srv/monitoring', unit: 'swebpanel-monitoring.service', ports: [{ port: 4001, protocol: 'tcp', isPublic: false }], domains: ['grafana.example.com'], repo: null, branch: 'main', lastDeploy: null, resources: { cpuSeconds: 920, memory: 318e6 }, createdAt: '2026-11-10T10:00:00.000Z' },
	{ name: 'docs', kind: 'static', category: 'web', title: 'docs.example.com', state: 'static', user: 'docs', directory: '/var/www/docs', unit: null, ports: [], domains: ['docs.example.com'], repo: 'https://github.com/example/docs.git', branch: 'main', lastDeploy: { commit: '4b06f19', at: new Date(Date.now() - 20 * day).toISOString() }, resources: null, createdAt: '2026-11-12T10:00:00.000Z' },
];

const certificate = (days: number, name: string) => ({ expiresAt: new Date(Date.now() + days * day).toISOString(), issuer: 'Let\'s Encrypt', names: [name] });
const pointsHere = { addresses: ['203.0.113.24'], pointsHere: true };

const domains: Domain[] = [
	{ name: 'example.com', project: 'example-com', target: '/var/www/example-com/app/public', www: 'redirect', https: true, hsts: true, certificate: certificate(80, 'example.com'), dns: pointsHere, nginxFile: 'swebpanel-example.com.conf' },
	{ name: 'api.example.com', project: 'example-api', target: 'порт 4000', www: 'none', https: true, hsts: false, certificate: certificate(42, 'api.example.com'), dns: pointsHere, nginxFile: 'swebpanel-api.example.com.conf' },
	{ name: 'staging.example.com', project: null, target: 'порт 4002', www: 'none', https: true, hsts: false, certificate: certificate(9, 'staging.example.com'), dns: pointsHere, nginxFile: 'swebpanel-staging.example.com.conf' },
	{ name: 'docs.example.com', project: 'docs', target: '/var/www/docs/app/public', www: 'none', https: true, hsts: false, certificate: certificate(57, 'docs.example.com'), dns: pointsHere, nginxFile: 'swebpanel-docs.example.com.conf' },
	{ name: 'grafana.example.com', project: 'monitoring', target: 'порт 4001', www: 'none', https: true, hsts: false, certificate: certificate(66, 'grafana.example.com'), dns: pointsHere, nginxFile: 'swebpanel-grafana.example.com.conf' },
	{ name: 'promo.example.com', project: null, target: 'порт 4003', www: 'none', https: true, hsts: false, certificate: null, dns: { addresses: ['198.51.100.7'], pointsHere: false }, nginxFile: 'swebpanel-promo.example.com.conf' },
];

const siteFiles = new Map<string, { content: string; isEnabled: boolean }>(domains.map((domain) => [domain.nginxFile, { isEnabled: true, content: `# Managed by swebpanel\n# ${domain.name}\n\nserver {\n    listen 443 ssl;\n    listen [::]:443 ssl;\n    http2 on;\n    server_name ${domain.name};\n\n    location / {\n        proxy_pass http://127.0.0.1:4000;\n    }\n}\n` }]));
siteFiles.set('default', { isEnabled: false, content: 'server {\n    listen 80 default_server;\n    root /var/www/html;\n    server_name _;\n}\n' });

function nginxStatus(): NginxStatus {
	return {
		isInstalled: true,
		isRunning: true,
		version: 'nginx 1.26.3',
		workers: 4,
		directory: '/etc/nginx/sites-available',
		sites: [...siteFiles.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([file, site]) => ({ file, isEnabled: site.isEnabled, domains: [...site.content.matchAll(/server_name ([^;]+);/g)].flatMap((match) => match[1].split(' ')).filter((name) => name !== '_'), isManaged: site.content.startsWith('# Managed by swebpanel') })),
	};
}

const suggestion: ProjectSuggestion = { ports: { web: 4002, docker: 4002, game: 27017 }, installed: { node: true, php: true, docker: true, java: true, steamcmd: false, nginx: true, git: true } };

const deny = (action: string) => requireElevation(action);

export const projectsHandlers = [
	http.get('/api/projects', async () => {
		await delay(400);
		return requireSession() ?? HttpResponse.json(projects);
	}),
	http.get('/api/projects/suggestion', () => requireSession() ?? HttpResponse.json(suggestion)),
	http.post('/api/projects/preview', async ({ request }) => {
		const body = createProjectRequestSchema.safeParse(await readJson(request));
		if (!body.success) {
			return HttpResponse.json([]);
		}
		const { name, kind, port } = body.data;
		const directory = kind === 'minecraft' || kind === 'cs2' || kind === 'docker' ? `/srv/${name}` : `/var/www/${name}`;
		const preview: Preview = [
			{ title: `Користувач Linux ${name}`, code: `useradd --system --user-group --home-dir ${directory} --create-home --shell /usr/sbin/nologin ${name}` },
			{ title: `Тека ${directory}`, code: `mkdir -p ${directory}/app\nchown -R ${name}:${name} ${directory}` },
			...(kind === 'static' || kind === 'php' ? [] : [{ title: `Сервіс systemd swebpanel-${name}.service`, code: `[Service]\nUser=${name}\nEnvironment=PORT=${port}\nExecStart=${body.data.startCommand || '…'}\nRestart=on-failure` }]),
			...(body.data.openFirewall ? [{ title: `Відкрити порт ${port} у файрволі`, code: `ufw allow in proto tcp from any to any port ${port} comment '${name}'` }] : []),
			...(body.data.domain ? [{ title: `Домен ${body.data.domain}`, code: `# nginx: ${body.data.domain} → 127.0.0.1:${port}` }] : []),
		];
		return HttpResponse.json(preview);
	}),
	http.post('/api/projects', async ({ request }) => {
		const raw = await readJson(request) as { name?: string } | null;
		const denied = deny(`Створити проект ${raw?.name ?? ''}: користувача, теку, сервіс`);
		if (denied) {
			return denied;
		}
		const body = createProjectRequestSchema.safeParse(raw);
		if (!body.success) {
			return apiError(422, 'VALIDATION_FAILED', 'Перевірте введені дані');
		}
		if (projects.some((project) => project.name === body.data.name)) {
			return apiError(422, 'VALIDATION_FAILED', 'Ім\'я зайняте', { name: `Користувач Linux ${body.data.name} уже існує: оберіть іншу назву` });
		}
		const data = body.data;
		const steps = [`Користувач Linux ${data.name}`, 'Тека', ...(data.repo ? ['Код з git'] : []), 'Сервіс systemd', 'Запустити', ...(data.domain ? ['Конфігурація nginx', 'Сертифікат Let\'s Encrypt', 'HTTPS у nginx'] : [])];
		const jobId = startJob(`Проект ${data.name}`, steps, {
			link: `/projects?q=${data.name}`,
			onDone: () => {
				projects.push({ name: data.name, kind: data.kind, category: data.kind === 'docker' ? 'docker' : data.kind === 'cs2' || data.kind === 'minecraft' ? 'game' : 'web', title: data.domain || data.name, state: 'running', user: data.name, directory: `/var/www/${data.name}`, unit: `swebpanel-${data.name}.service`, ports: [{ port: data.port, protocol: 'tcp', isPublic: data.openFirewall }], domains: data.domain ? [data.domain] : [], repo: data.repo || null, branch: data.branch, lastDeploy: null, resources: null, createdAt: new Date().toISOString() });
			},
		});
		return HttpResponse.json({ jobId }, { status: 202 });
	}),
	http.post('/api/projects/:name/:action', async ({ params }) => {
		const project = projects.find((item) => item.name === params.name);
		const action = String(params.action);
		const titles: Record<string, string> = { 'start': 'Запустити', 'stop': 'Зупинити', 'restart': 'Перезапустити', 'deploy': 'Деплой', 'deploy-key': 'Показати ключ для git' };
		const denied = deny(`${titles[action] ?? action} проект ${String(params.name)}`);
		if (denied) {
			return denied;
		}
		if (!project) {
			return apiError(404, 'NOT_FOUND', 'Проект не знайдено');
		}
		await delay(500);
		if (action === 'deploy') {
			return HttpResponse.json({ jobId: startJob(`Деплой ${project.name}`, ['Отримати код', 'Зібрати', 'Перезапустити'], { link: `/projects?q=${project.name}`, onDone: () => (project.lastDeploy = { commit: 'c0ffee1', at: new Date().toISOString() }) }) }, { status: 202 });
		}
		if (action === 'deploy-key') {
			return HttpResponse.json({ publicKey: `ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIMockKeyForDemo swebpanel-${project.name}` });
		}
		project.state = action === 'stop' ? 'stopped' : 'running';
		return new HttpResponse(null, { status: 204 });
	}),
	http.delete('/api/projects/:name', async ({ params }) => {
		const denied = deny(`Видалити проект ${String(params.name)}`);
		if (denied) {
			return denied;
		}
		await delay(800);
		const index = projects.findIndex((item) => item.name === params.name);
		if (index !== -1) {
			projects.splice(index, 1);
		}
		return new HttpResponse(null, { status: 204 });
	}),

	http.get('/api/domains', async () => {
		await delay(500);
		return requireSession() ?? HttpResponse.json({ domains, serverAddresses: ['203.0.113.24'], isNginxInstalled: true, isCertbotInstalled: true });
	}),
	http.get('/api/domains/dns', ({ request }) => {
		const name = new URL(request.url).searchParams.get('name') ?? '';
		const ok = !name.startsWith('promo');
		return HttpResponse.json({ records: [{ type: 'A', name, expected: '203.0.113.24', found: ok ? ['203.0.113.24'] : ['198.51.100.7'], ok }] });
	}),
	http.post('/api/domains/preview', async ({ request }) => {
		const body = createDomainRequestSchema.safeParse(await readJson(request));
		return HttpResponse.json(body.success ? [{ title: `/etc/nginx/sites-available/swebpanel-${body.data.name}.conf`, code: `server {\n    listen 80;\n    server_name ${body.data.name};\n    location / {\n        proxy_pass http://127.0.0.1:${body.data.port};\n    }\n}` }] : []);
	}),
	http.post('/api/domains', async ({ request }) => {
		const raw = await readJson(request) as { name?: string } | null;
		const denied = deny(`Додати домен ${raw?.name ?? ''}`);
		if (denied) {
			return denied;
		}
		const body = createDomainRequestSchema.safeParse(raw);
		if (!body.success) {
			return apiError(422, 'VALIDATION_FAILED', 'Перевірте введені дані');
		}
		const data = body.data;
		const failsCertificate = data.name.startsWith('promo');
		const jobId = startJob(`Домен ${data.name}`, ['Конфігурація nginx', 'Сертифікат Let\'s Encrypt', 'HTTPS у nginx'], {
			link: '/domains',
			failAt: failsCertificate ? 1 : undefined,
			onDone: () => domains.push({ name: data.name, project: data.project || null, target: `порт ${data.port}`, www: data.www, https: data.https, hsts: data.hsts, certificate: data.https ? certificate(90, data.name) : null, dns: pointsHere, nginxFile: `swebpanel-${data.name}.conf` }),
		});
		return HttpResponse.json({ jobId }, { status: 202 });
	}),
	http.post('/api/domains/:name/certificate', ({ params }) => {
		const denied = deny(`Випустити SSL для ${String(params.name)}`);
		if (denied) {
			return denied;
		}
		const domain = domains.find((item) => item.name === params.name);
		const jobId = startJob(`Сертифікат ${String(params.name)}`, ['Сертифікат Let\'s Encrypt', 'HTTPS у nginx'], { link: '/domains', onDone: () => domain && (domain.certificate = certificate(90, domain.name)) });
		return HttpResponse.json({ jobId }, { status: 202 });
	}),
	http.delete('/api/domains/:name', async ({ params }) => {
		const denied = deny(`Видалити домен ${String(params.name)}`);
		if (denied) {
			return denied;
		}
		await delay(500);
		const index = domains.findIndex((item) => item.name === params.name);
		if (index !== -1) {
			domains.splice(index, 1);
		}
		return new HttpResponse(null, { status: 204 });
	}),

	http.get('/api/nginx', async () => {
		await delay(300);
		return requireSession() ?? HttpResponse.json(nginxStatus());
	}),
	http.post('/api/nginx/test', async () => {
		await delay(600);
		return HttpResponse.json({ ok: true, output: 'nginx: configuration file /etc/nginx/nginx.conf test is successful' });
	}),
	http.post('/api/nginx/reload', () => deny('Перезавантажити nginx') ?? new HttpResponse(null, { status: 204 })),
	http.get('/api/nginx/sites/:file', ({ params }) => {
		const site = siteFiles.get(String(params.file));
		return site ? HttpResponse.json({ file: params.file, ...site }) : apiError(404, 'NOT_FOUND', 'Файлу немає');
	}),
	http.put('/api/nginx/sites/:file', async ({ params, request }) => {
		const denied = deny(`Змінити конфігурацію nginx ${String(params.file)}`);
		if (denied) {
			return denied;
		}
		await delay(700);
		const body = saveNginxSiteSchema.safeParse(await readJson(request));
		if (!body.success) {
			return apiError(422, 'VALIDATION_FAILED', 'Перевірте введені дані');
		}
		// Unbalanced braces stand for any syntax error.
		const opened = (body.data.content.match(/\{/g) ?? []).length;
		const closed = (body.data.content.match(/\}/g) ?? []).length;
		if (opened !== closed) {
			return apiError(422, 'VALIDATION_FAILED', 'nginx -t не пройшов: зміни не застосовано', { content: `nginx: [emerg] unexpected end of file, expecting "}" in /etc/nginx/sites-enabled/${String(params.file)}:${body.data.content.split('\n').length}\nnginx: configuration file /etc/nginx/nginx.conf test failed` });
		}
		siteFiles.set(String(params.file), body.data);
		return new HttpResponse(null, { status: 204 });
	}),
	http.delete('/api/nginx/sites/:file', ({ params }) => {
		const denied = deny(`Видалити конфігурацію nginx ${String(params.file)}`);
		if (denied) {
			return denied;
		}
		siteFiles.delete(String(params.file));
		return new HttpResponse(null, { status: 204 });
	}),
	http.post('/api/nginx/sites/preview', async ({ request }) => {
		const body = createSiteRequestSchema.safeParse(await readJson(request));
		return HttpResponse.json(body.success ? [{ title: `/etc/nginx/sites-available/${body.data.domains[0]}.conf`, code: `server {\n    listen 80;\n    server_name ${body.data.domains.join(' ')};\n}` }] : []);
	}),
	http.post('/api/nginx/sites', async ({ request }) => {
		const denied = deny('Створити сайт nginx');
		if (denied) {
			return denied;
		}
		const body = createSiteRequestSchema.safeParse(await readJson(request));
		if (!body.success) {
			return apiError(422, 'VALIDATION_FAILED', 'Перевірте введені дані');
		}
		siteFiles.set(`${body.data.domains[0]}.conf`, { isEnabled: body.data.isEnabled, content: `server {\n    listen 80;\n    server_name ${body.data.domains.join(' ')};\n}\n` });
		return new HttpResponse(null, { status: 204 });
	}),
];
