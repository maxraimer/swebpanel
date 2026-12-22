import { delay, http, HttpResponse } from 'msw';
import type { Dashboard, Updates } from 'swebpanel-shared';
import { requireElevation, requireSession } from './auth';

const cpuHistory = [18, 22, 19, 25, 31, 28, 24, 20, 17, 15, 14, 16, 22, 35, 48, 41, 33, 29, 26, 24, 27, 30, 25, 23];
const minute = 60_000;

const updates: Updates = {
	checkedAt: new Date(Date.now() - 40 * minute).toISOString(),
	packages: [
		{ name: 'openssl', from: '3.0.13-0ubuntu3.4', to: '3.0.13-0ubuntu3.5', isSecurity: true },
		{ name: 'libssl3t64', from: '3.0.13-0ubuntu3.4', to: '3.0.13-0ubuntu3.5', isSecurity: true },
		{ name: 'sudo-rs', from: '0.2.8-1', to: '0.2.8-2', isSecurity: true },
		...['curl', 'libcurl4t64', 'nginx', 'nginx-common', 'tzdata', 'python3-apt', 'snapd', 'cloud-init', 'git'].map((name) => ({ name, from: '1.0', to: '1.1', isSecurity: false })),
	],
	job: null,
	isRebootRequired: false,
};

function dashboard(): Dashboard {
	const wobble = Math.round(Math.random() * 10);
	return {
		cpu: { percent: 18 + wobble, cores: 4, load: [0.92, 0.81, 0.7] },
		memory: { used: 5.1e9, total: 8e9 },
		disk: { used: 61e9, total: 80e9, mount: '/' },
		bootedAt: new Date(Date.now() - (32 * 60 + 7) * minute).toISOString(),
		network: { rxRate: 1.55e6 + wobble * 1e4, txRate: 3.9e5, rxDay: 38e9, txDay: 9.2e9, addresses: ['203.0.113.24'] },
		cpuHistory: [...cpuHistory.slice(0, -1), 18 + wobble],
		projects: [
			{ name: 'example-com', title: 'example.com', state: 'running' },
			{ name: 'example-api', title: 'api.example.com', state: 'failed' },
			{ name: 'staging', title: 'staging.example.com', state: 'stopped' },
			{ name: 'docs', title: 'docs.example.com', state: 'running' },
			{ name: 'cs2', title: 'cs2', state: 'running' },
			{ name: 'minecraft', title: 'minecraft', state: 'stopped' },
		],
		events: [
			{ id: 6, at: new Date(Date.now() - 5 * minute).toISOString(), login: 'maxim', action: 'Перезапустити сервіс nginx', ok: true },
			{ id: 5, at: new Date(Date.now() - 9 * minute).toISOString(), login: 'maxim', action: 'Додати правило файрвола: дозволити 27015/udp', ok: true },
			{ id: 4, at: new Date(Date.now() - 14 * minute).toISOString(), login: 'maxim', action: 'Зупинити сервіс swebpanel', ok: false },
			{ id: 3, at: new Date(Date.now() - 31 * minute).toISOString(), login: 'maxim', action: 'Вхід у панель з 10.0.0.12', ok: true },
		],
		failedServices: [{ name: 'example-api', since: Math.floor((Date.now() - 12 * minute) / 1000) }],
		certificates: [{ domain: 'staging.example.com', daysLeft: 9 }],
		updates: updates.packages.length === 0 ? { total: 0, security: 0 } : { total: updates.packages.length, security: updates.packages.filter((item) => item.isSecurity).length },
	};
}

export const dashboardHandlers = [
	http.get('/api/dashboard', async () => {
		await delay(300);
		return requireSession() ?? HttpResponse.json(dashboard());
	}),

	http.get('/api/updates', () => requireSession() ?? HttpResponse.json(updates)),

	http.post('/api/updates/check', async () => {
		await delay(1200);
		updates.checkedAt = new Date().toISOString();
		return new HttpResponse(null, { status: 204 });
	}),

	http.post('/api/updates/apply', () => requireElevation('Встановити оновлення пакетів (apt-get upgrade)') ?? (() => {
		updates.job = { state: 'running', startedAt: new Date().toISOString(), finishedAt: null, output: '' };
		setTimeout(() => {
			updates.job = { ...updates.job!, state: 'done', finishedAt: new Date().toISOString() };
			updates.packages = [];
			updates.checkedAt = new Date().toISOString();
		}, 6000);
		return new HttpResponse(null, { status: 202 });
	})()),
];
