import { delay, http, HttpResponse } from 'msw';
import type { Service } from 'swebpanel-shared';
import { apiError } from '../apiError';
import { requireElevation } from './auth';

function minutesAgo(minutes: number): string {
	return new Date(Date.now() - minutes * 60_000).toISOString();
}

const services: Service[] = [
	{ name: 'nginx', description: 'A high performance web server and a reverse proxy server', state: 'running', isEnabled: true, since: minutesAgo(32 * 60), pid: 1042, cpu: 0.4, memory: 18_400_000 },
	{ name: 'postgresql', description: 'PostgreSQL RDBMS', state: 'running', isEnabled: true, since: minutesAgo(32 * 60), pid: 1108, cpu: 1.2, memory: 214_000_000 },
	{ name: 'redis-server', description: 'Advanced key-value store', state: 'running', isEnabled: true, since: minutesAgo(32 * 60), pid: 1131, cpu: 0.3, memory: 9_800_000 },
	{ name: 'example-api', description: 'example.com API (Node.js)', state: 'failed', isEnabled: true, since: minutesAgo(12) },
	{ name: 'cs2-server', description: 'Counter-Strike 2 dedicated server (user cs2)', state: 'running', isEnabled: true, since: minutesAgo(6 * 60 + 14), pid: 20488, cpu: 38, memory: 2_900_000_000 },
	{ name: 'minecraft', description: 'Minecraft Paper server (user minecraft)', state: 'stopped', isEnabled: false },
	{ name: 'docker', description: 'Docker Application Container Engine', state: 'running', isEnabled: true, since: minutesAgo(32 * 60), pid: 987, cpu: 2.1, memory: 96_500_000 },
	{ name: 'ssh', description: 'OpenBSD Secure Shell server', state: 'running', isEnabled: true, since: minutesAgo(32 * 60), pid: 812, cpu: 0, memory: 6_100_000 },
	{ name: 'cron', description: 'Regular background program processing daemon', state: 'running', isEnabled: true, since: minutesAgo(32 * 60), pid: 795, cpu: 0, memory: 2_700_000 },
	{ name: 'fail2ban', description: 'Fail2Ban Service', state: 'running', isEnabled: true, since: minutesAgo(32 * 60), pid: 1210, cpu: 0.1, memory: 31_200_000 },
	{ name: 'staging-worker', description: 'staging.example.com queue worker', state: 'stopped', isEnabled: false },
	{ name: 'mysql', description: 'MySQL Community Server', state: 'stopped', isEnabled: false },
];

export const servicesHandlers = [
	http.get('/api/services', async () => {
		await delay(800);
		return HttpResponse.json(services);
	}),

	http.post('/api/services/:name/restart', async ({ params }) => {
		const name = String(params.name);
		const denied = requireElevation(`Перезапустити сервіс ${name}`);
		if (denied) {
			return denied;
		}

		await delay(800);

		const service = services.find((item) => item.name === name);
		if (!service) {
			return apiError(404, 'NOT_FOUND', `Сервіс ${name} не знайдено`);
		}
		service.state = 'running';
		service.since = minutesAgo(0);
		service.pid = 30_000 + Math.floor(Math.random() * 10_000);
		service.cpu = 0;
		service.memory = 24_000_000;

		return new HttpResponse(null, { status: 204 });
	}),
];
