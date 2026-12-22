import { delay, http, HttpResponse } from 'msw';
import { firewallRuleRequestSchema } from 'swebpanel-shared';
import type { Banned, FirewallRule, FirewallRuleRequest, FirewallStatus, Ports, Preview } from 'swebpanel-shared';
import { apiError } from '../apiError';
import { readJson } from '../readJson';
import { requireElevation, requireSession } from './auth';

let nextId = 100;

const status: FirewallStatus = {
	isInstalled: true,
	isEnabled: true,
	defaultIncoming: 'deny',
	defaultOutgoing: 'allow',
	ipv6: true,
	version: 'ufw 0.36.2',
	rules: [
		{ id: 'r1', action: 'limit', direction: 'in', port: '22', protocol: 'tcp', source: 'any', comment: 'SSH (обмеження спроб)', isEnabled: true, ipv6: true },
		{ id: 'r2', action: 'allow', direction: 'in', port: '80', protocol: 'tcp', source: 'any', comment: 'HTTP', isEnabled: true, ipv6: true },
		{ id: 'r3', action: 'allow', direction: 'in', port: '443', protocol: 'tcp', source: 'any', comment: 'HTTPS', isEnabled: true, ipv6: true },
		{ id: 'r4', action: 'allow', direction: 'in', port: '443', protocol: 'udp', source: 'any', comment: 'HTTP/3 (QUIC)', isEnabled: true, ipv6: true },
		{ id: 'r5', action: 'allow', direction: 'in', port: '5432', protocol: 'tcp', source: '10.0.0.0/24', comment: 'PostgreSQL з локальної мережі', isEnabled: true, ipv6: false },
		{ id: 'r6', action: 'allow', direction: 'in', port: '3000', protocol: 'tcp', source: '10.0.0.12', comment: 'swebpanel (тимчасово)', isEnabled: false, ipv6: false },
		{ id: 'r7', action: 'deny', direction: 'in', port: '3306', protocol: 'tcp', source: 'any', comment: 'MySQL назовні закрито', isEnabled: true, ipv6: true },
		{ id: 'r8', action: 'deny', direction: 'out', port: '25', protocol: 'tcp', source: 'any', comment: 'Вихідна пошта (антиспам)', isEnabled: true, ipv6: true },
		{ id: 'r9', action: 'allow', direction: 'in', port: '27015', protocol: 'udp', source: 'any', comment: 'Ігровий трафік', isEnabled: true, ipv6: true, project: 'cs2' },
		{ id: 'r10', action: 'allow', direction: 'in', port: '27015', protocol: 'tcp', source: 'any', comment: 'RCON', isEnabled: true, ipv6: true, project: 'cs2' },
		{ id: 'r11', action: 'allow', direction: 'in', port: '25565', protocol: 'tcp', source: 'any', comment: 'Minecraft', isEnabled: true, ipv6: true, project: 'minecraft' },
	],
};

const ports: Ports = {
	ports: [
		{ port: 22, protocol: 'tcp', address: '0.0.0.0', process: { name: 'sshd', pid: 812 }, user: 'root', exposure: 'open', note: 'з обмеженням спроб' },
		{ port: 80, protocol: 'tcp', address: '0.0.0.0', process: { name: 'nginx', pid: 1042 }, user: 'root', exposure: 'open' },
		{ port: 443, protocol: 'tcp', address: '0.0.0.0', process: { name: 'nginx', pid: 1042 }, user: 'root', exposure: 'open' },
		{ port: 443, protocol: 'udp', address: '0.0.0.0', process: { name: 'nginx', pid: 1042 }, user: 'root', exposure: 'open' },
		{ port: 3000, protocol: 'tcp', address: '127.0.0.1', process: { name: 'node', pid: 2210 }, project: 'swebpanel', user: 'root', exposure: 'local' },
		{ port: 4000, protocol: 'tcp', address: '—', project: 'example-api', user: 'deploy', exposure: 'idle', note: 'процес не запущений' },
		{ port: 5432, protocol: 'tcp', address: '10.0.0.5', process: { name: 'postgres', pid: 1108 }, user: 'postgres', exposure: 'restricted', note: 'лише 10.0.0.0/24' },
		{ port: 6379, protocol: 'tcp', address: '127.0.0.1', process: { name: 'redis-server', pid: 1131 }, user: 'redis', exposure: 'local' },
		{ port: 25565, protocol: 'tcp', address: '—', project: 'minecraft', user: 'minecraft', exposure: 'idle', note: 'процес не запущений' },
		{ port: 27015, protocol: 'udp', address: '0.0.0.0', process: { name: 'cs2', pid: 20488 }, project: 'cs2', user: 'cs2', exposure: 'open', note: 'ігровий трафік' },
		{ port: 27015, protocol: 'tcp', address: '0.0.0.0', process: { name: 'cs2', pid: 20488 }, project: 'cs2', user: 'cs2', exposure: 'open', note: 'RCON' },
		{ port: 27020, protocol: 'udp', address: '0.0.0.0', process: { name: 'cs2', pid: 20488 }, project: 'cs2', user: 'cs2', exposure: 'blocked', note: 'SourceTV' },
	],
	ranges: [
		{ title: 'Ігрові сервери', from: 27000, to: 27099, used: 2, next: 27000 },
		{ title: 'Веб-застосунки', from: 4000, to: 4999, used: 1, next: 4001 },
		{ title: 'Внутрішні сервіси', from: 3000, to: 3999, used: 1, next: 3001 },
	],
};

const banned: Banned = {
	isInstalled: true,
	items: [
		{ ip: '185.220.101.47', jail: 'sshd' },
		{ ip: '45.148.10.92', jail: 'sshd' },
		{ ip: '103.153.79.14', jail: 'nginx-botsearch' },
	],
};

function command(rule: FirewallRuleRequest): string {
	return `ufw ${rule.action} ${rule.direction}${rule.protocol === 'any' ? '' : ` proto ${rule.protocol}`} from ${rule.source} to any port ${rule.port}${rule.comment ? ` comment '${rule.comment}'` : ''}`;
}

function toRule(id: string, body: FirewallRuleRequest): FirewallRule {
	return { id, ...body, ipv6: body.source === 'any', project: body.project || undefined };
}

function withElevation(action: string, run: () => Promise<Response> | Response) {
	return requireElevation(action) ?? run();
}

export const firewallHandlers = [
	http.get('/api/firewall/rules', async () => {
		await delay(500);
		return requireSession() ?? HttpResponse.json(status);
	}),

	http.post('/api/firewall/rules/preview', async ({ request }) => {
		const body = firewallRuleRequestSchema.safeParse(await readJson(request));
		const preview: Preview = body.success ? [{ title: 'Команда', code: command(body.data) }] : [];
		return HttpResponse.json(preview);
	}),

	http.post('/api/firewall/rules', async ({ request }) => {
		const body = firewallRuleRequestSchema.safeParse(await readJson(request));
		const text = body.success ? `Додати правило файрвола: ${body.data.port}${body.data.protocol === 'any' ? '' : `/${body.data.protocol}`}` : 'Додати правило файрвола';
		return withElevation(text, async () => {
			await delay(700);
			if (!body.success) {
				return apiError(422, 'VALIDATION_FAILED', 'Перевірте введені дані');
			}
			status.rules.push(toRule(`r${nextId++}`, body.data));
			return new HttpResponse(null, { status: 204 });
		});
	}),

	http.put('/api/firewall/rules/:id', async ({ params, request }) => withElevation(`Змінити правило файрвола ${String(params.id)}`, async () => {
		await delay(700);
		const body = firewallRuleRequestSchema.safeParse(await readJson(request));
		const index = status.rules.findIndex((rule) => rule.id === params.id);
		if (index === -1 || !body.success) {
			return apiError(404, 'NOT_FOUND', 'Правило не знайдено');
		}
		status.rules[index] = toRule(String(params.id), body.data);
		return new HttpResponse(null, { status: 204 });
	})),

	http.patch('/api/firewall/rules/:id', async ({ params, request }) => {
		const body = await readJson(request) as { isEnabled?: boolean } | null;
		return withElevation(`${body?.isEnabled ? 'Увімкнути' : 'Вимкнути'} правило файрвола ${String(params.id)}`, async () => {
			await delay(500);
			const rule = status.rules.find((item) => item.id === params.id);
			if (!rule) {
				return apiError(404, 'NOT_FOUND', 'Правило не знайдено');
			}
			if (rule.id === 'r1' && body?.isEnabled === false) {
				return apiError(409, 'CONFLICT', 'Це останнє правило, що пускає SSH (порт 22): без нього ви втратите доступ до сервера');
			}
			rule.isEnabled = body?.isEnabled === true;
			return new HttpResponse(null, { status: 204 });
		});
	}),

	http.delete('/api/firewall/rules/:id', ({ params }) => withElevation(`Видалити правило файрвола ${String(params.id)}`, async () => {
		await delay(500);
		if (params.id === 'r1') {
			return apiError(409, 'CONFLICT', 'Це останнє правило, що пускає SSH (порт 22): без нього ви втратите доступ до сервера');
		}
		status.rules = status.rules.filter((rule) => rule.id !== params.id);
		return new HttpResponse(null, { status: 204 });
	})),

	http.put('/api/firewall/enabled', async ({ request }) => {
		const body = await readJson(request) as { isEnabled?: boolean } | null;
		return withElevation(body?.isEnabled ? 'Увімкнути файрвол' : 'Вимкнути файрвол', async () => {
			await delay(900);
			status.isEnabled = body?.isEnabled === true;
			return new HttpResponse(null, { status: 204 });
		});
	}),

	http.get('/api/firewall/ports', async () => {
		await delay(600);
		return requireSession() ?? HttpResponse.json(ports);
	}),

	http.get('/api/firewall/banned', async () => {
		await delay(300);
		return requireSession() ?? HttpResponse.json(banned);
	}),

	http.delete('/api/firewall/banned/:ip', ({ params }) => withElevation(`Розблокувати IP ${String(params.ip)}`, async () => {
		await delay(400);
		banned.items = banned.items.filter((item) => item.ip !== params.ip);
		return new HttpResponse(null, { status: 204 });
	})),
];
