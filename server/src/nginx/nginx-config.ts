// Server blocks the panel writes for domains, projects and the "new site" form.
// Values come from validated input (domain names, ports, absolute paths without spaces).

export type SiteTarget =
	| { kind: 'proxy'; port: number; websocket: boolean }
	| { kind: 'static'; root: string }
	| { kind: 'php'; root: string; socket: string };

export interface SiteOptions {
	// The first is the main name.
	names: string[];
	// Names answered with a redirect to the main name (www → example.com).
	redirectNames: string[];
	target: SiteTarget;
	certificate: { fullchain: string; key: string } | null;
	forceHttps: boolean;
	hsts: boolean;
	maxBody: string;
}

export const acmeRoot = '/var/www/letsencrypt';
export const managedMarker = '# Managed by swebpanel';

function indent(lines: string[], depth = 1): string[] {
	return lines.map((line) => (line === '' ? '' : `${'    '.repeat(depth)}${line}`));
}

const acmeLocation = [
	'location ^~ /.well-known/acme-challenge/ {',
	`    root ${acmeRoot};`,
	'}',
];

function listen(https: boolean): string[] {
	return https ? ['listen 443 ssl;', 'listen [::]:443 ssl;', 'http2 on;'] : ['listen 80;', 'listen [::]:80;'];
}

function tls(options: SiteOptions): string[] {
	if (!options.certificate) {
		return [];
	}
	const lines = [`ssl_certificate     ${options.certificate.fullchain};`, `ssl_certificate_key ${options.certificate.key};`];
	if (options.hsts) {
		lines.push('add_header Strict-Transport-Security "max-age=31536000" always;');
	}
	return lines;
}

function targetLocations(target: SiteTarget): string[] {
	if (target.kind === 'proxy') {
		const lines = [
			'location / {',
			`    proxy_pass http://127.0.0.1:${target.port};`,
			'    proxy_http_version 1.1;',
			'    proxy_set_header Host $host;',
			'    proxy_set_header X-Real-IP $remote_addr;',
			'    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;',
			'    proxy_set_header X-Forwarded-Proto $scheme;',
		];
		if (target.websocket) {
			lines.push('    proxy_set_header Upgrade $http_upgrade;', '    proxy_set_header Connection "upgrade";');
		}
		lines.push('}');
		return lines;
	}
	if (target.kind === 'static') {
		return [`root ${target.root};`, 'index index.html;', '', 'location / {', '    try_files $uri $uri/ /index.html;', '}'];
	}
	return [
		`root ${target.root};`,
		'index index.php index.html;',
		'',
		'location / {',
		'    try_files $uri $uri/ /index.php?$query_string;',
		'}',
		'',
		'location ~ \\.php$ {',
		'    include snippets/fastcgi-php.conf;',
		`    fastcgi_pass unix:${target.socket};`,
		'}',
		'',
		'location ~ /\\.(?!well-known) {',
		'    deny all;',
		'}',
	];
}

function block(lines: string[]): string[] {
	return ['server {', ...indent(lines), '}'];
}

export function renderSite(options: SiteOptions): string {
	const https = options.certificate !== null;
	const main = options.names[0];
	const all = [...options.names, ...options.redirectNames];
	const parts: string[][] = [[managedMarker, `# ${main}`]];

	// Port 80: certificate checks always work; with HTTPS forced, everything else moves to https://.
	if (https && options.forceHttps) {
		parts.push(block([...listen(false), `server_name ${all.join(' ')};`, '', ...acmeLocation, '', 'location / {', '    return 301 https://$host$request_uri;', '}']));
	}

	if (options.redirectNames.length > 0) {
		const scheme = https ? 'https' : 'http';
		const listens = https ? (options.forceHttps ? listen(true) : [...listen(false), ...listen(true)]) : listen(false);
		parts.push(block([...listens, `server_name ${options.redirectNames.join(' ')};`, ...tls(options), '', ...acmeLocation, '', 'location / {', `    return 301 ${scheme}://${main}$request_uri;`, '}']));
	}

	const mainListen = https ? (options.forceHttps ? listen(true) : [...listen(false), ...listen(true)]) : listen(false);
	parts.push(block([
		...mainListen,
		`server_name ${options.names.join(' ')};`,
		...tls(options),
		'',
		`client_max_body_size ${options.maxBody};`,
		'',
		...acmeLocation,
		'',
		...targetLocations(options.target),
		'',
		`access_log /var/log/nginx/${main}.access.log;`,
		`error_log  /var/log/nginx/${main}.error.log warn;`,
	]));

	return `${parts.map((part) => part.join('\n')).join('\n\n')}\n`;
}

// server_name values of a config (for the list of sites).
export function serverNames(config: string): string[] {
	const names = new Set<string>();
	for (const match of config.matchAll(/^\s*server_name\s+([^;]+);/gm)) {
		for (const name of match[1].trim().split(/\s+/)) {
			if (name !== '_' && name !== '') {
				names.add(name);
			}
		}
	}
	return [...names];
}
