import { delay, http, HttpResponse } from 'msw';
import { createUserRequestSchema, updateUserRequestSchema } from 'swebpanel-shared';
import type { Preview, ServerUser } from 'swebpanel-shared';
import { apiError } from '../apiError';
import { readJson } from '../readJson';
import { requireElevation, requireSession } from './auth';

function daysAgo(days: number, hours = 0): string {
	return new Date(Date.now() - (days * 24 + hours) * 3_600_000).toISOString();
}

const nologin = 'Системні та сервісні облікові записи не можуть входити в панель';

const users: ServerUser[] = [
	{ login: 'root', uid: 0, kind: 'admin', name: 'root', groups: ['root'], home: '/root', shell: '/bin/bash', sshKeys: 4, lastLogin: daysAgo(0, 1), isLocked: false, panelAccess: false, panelBlockReason: 'Вхід під root заборонено завжди' },
	{ login: 'maxim', uid: 1000, kind: 'admin', name: 'Maksym', groups: ['maxim', 'sudo', 'docker', 'adm'], home: '/home/maxim', shell: '/bin/bash', sshKeys: 2, lastLogin: daysAgo(0, 5), isLocked: false, panelAccess: true, panelBlockReason: null },
	{ login: 'deploy', uid: 1001, kind: 'regular', name: '', groups: ['deploy', 'www-data', 'docker'], home: '/home/deploy', shell: '/bin/bash', sshKeys: 1, lastLogin: daysAgo(0, 8), isLocked: false, panelAccess: false, panelBlockReason: null },
	{ login: 'cs2', uid: 1002, kind: 'service', name: '', groups: ['cs2'], home: '/srv/cs2', shell: '/usr/sbin/nologin', sshKeys: 0, isLocked: false, panelAccess: false, panelBlockReason: nologin, service: { name: 'cs2-server', isRunning: true } },
	{ login: 'minecraft', uid: 1003, kind: 'service', name: '', groups: ['minecraft'], home: '/srv/minecraft', shell: '/usr/sbin/nologin', sshKeys: 0, isLocked: false, panelAccess: false, panelBlockReason: nologin, service: { name: 'minecraft', isRunning: false } },
	{ login: 'backup', uid: 1004, kind: 'regular', name: '', groups: ['backup'], home: '/home/backup', shell: '/bin/bash', sshKeys: 1, lastLogin: daysAgo(6), isLocked: false, panelAccess: false, panelBlockReason: null },
	{ login: 'olddev', uid: 1005, kind: 'regular', name: '', groups: ['olddev', 'www-data'], home: '/home/olddev', shell: '/bin/bash', sshKeys: 1, lastLogin: daysAgo(126), isLocked: true, panelAccess: false, panelBlockReason: 'Обліковий запис заблоковано' },
	{ login: 'www-data', uid: 33, kind: 'system', name: 'www-data', groups: ['www-data'], home: '/var/www', shell: '/usr/sbin/nologin', sshKeys: 0, isLocked: false, panelAccess: false, panelBlockReason: nologin, service: { name: 'nginx', isRunning: true } },
	{ login: 'postgres', uid: 114, kind: 'system', name: 'PostgreSQL administrator', groups: ['postgres', 'ssl-cert'], home: '/var/lib/postgresql', shell: '/bin/bash', sshKeys: 0, isLocked: false, panelAccess: false, panelBlockReason: nologin, service: { name: 'postgresql', isRunning: true } },
	{ login: 'daemon', uid: 1, kind: 'system', name: 'daemon', groups: ['daemon'], home: '/usr/sbin', shell: '/usr/sbin/nologin', sshKeys: 0, isLocked: false, panelAccess: false, panelBlockReason: nologin },
];

function find(login: string) {
	return users.find((user) => user.login === login);
}

export const usersHandlers = [
	http.get('/api/users', async () => {
		await delay(600);
		return requireSession() ?? HttpResponse.json(users);
	}),

	http.post('/api/users/preview', async ({ request }) => {
		const body = createUserRequestSchema.safeParse(await readJson(request));
		if (!body.success) {
			return apiError(422, 'VALIDATION_FAILED', 'Перевірте введені дані');
		}
		const { login, kind, groups, sshKey, panelAccess } = body.data;
		const home = kind === 'person' ? `/home/${login}` : `/srv/${login}`;
		const preview: Preview = [{ title: 'Обліковий запис', code: `useradd --create-home --home-dir ${home} --shell ${kind === 'person' ? '/bin/bash' : '/usr/sbin/nologin'}${kind === 'person' && groups.length > 0 ? ` --groups ${groups.join(',')}` : ''} ${login}` }];
		if (kind === 'person' && sshKey) {
			preview.push({ title: 'SSH-ключ', code: `# ${home}/.ssh/authorized_keys (0600)\n${sshKey}` });
		}
		if (kind === 'person' && panelAccess) {
			preview.push({ title: 'Панель', code: '# дозволити вхід у панель\n# 2FA налаштовується при першому вході' });
		}
		return HttpResponse.json(preview);
	}),

	http.post('/api/users', async ({ request }) => {
		const raw = await readJson(request);
		const body = createUserRequestSchema.safeParse(raw);
		const denied = requireElevation(`Створити користувача Linux ${body.success ? body.data.login : ''}`);
		if (denied) {
			return denied;
		}
		await delay(900);
		if (!body.success) {
			return apiError(422, 'VALIDATION_FAILED', 'Перевірте введені дані');
		}
		if (find(body.data.login)) {
			return apiError(422, 'VALIDATION_FAILED', 'Перевірте введені дані', { login: `Користувач ${body.data.login} вже існує` });
		}
		const isPerson = body.data.kind === 'person';
		users.push({
			login: body.data.login,
			uid: 1000 + users.length,
			kind: isPerson ? (body.data.groups.includes('sudo') ? 'admin' : 'regular') : 'service',
			name: '',
			groups: [body.data.login, ...(isPerson ? body.data.groups : [])],
			home: isPerson ? `/home/${body.data.login}` : `/srv/${body.data.login}`,
			shell: isPerson ? '/bin/bash' : '/usr/sbin/nologin',
			sshKeys: body.data.sshKey ? 1 : 0,
			isLocked: false,
			panelAccess: isPerson && body.data.panelAccess,
			panelBlockReason: isPerson ? null : nologin,
		});
		return new HttpResponse(null, { status: 204 });
	}),

	http.patch('/api/users/:login', async ({ params, request }) => {
		const login = String(params.login);
		const body = updateUserRequestSchema.safeParse(await readJson(request));
		const action = body.success && body.data.panelAccess !== undefined
			? `${body.data.panelAccess ? 'Дозволити' : 'Заборонити'} користувачу ${login} вхід у панель`
			: `${body.success && body.data.isLocked ? 'Заблокувати' : 'Розблокувати'} користувача ${login}`;
		const denied = requireElevation(action);
		if (denied) {
			return denied;
		}
		await delay(500);
		const user = find(login);
		if (!user || !body.success) {
			return apiError(404, 'NOT_FOUND', `Користувача ${login} не знайдено`);
		}
		if (body.data.panelAccess === false && users.filter((item) => item.panelAccess).length === 1 && user.panelAccess) {
			return apiError(409, 'CONFLICT', 'Це єдиний користувач з доступом до панелі: без нього в панель ніхто не зможе увійти');
		}
		Object.assign(user, body.data);
		if (body.data.isLocked !== undefined) {
			user.panelBlockReason = body.data.isLocked ? 'Обліковий запис заблоковано' : null;
			user.panelAccess = body.data.isLocked ? false : user.panelAccess;
		}
		return new HttpResponse(null, { status: 204 });
	}),

	http.delete('/api/users/:login', async ({ params }) => {
		const login = String(params.login);
		const denied = requireElevation(`Видалити користувача ${login}`);
		if (denied) {
			return denied;
		}
		await delay(700);
		const index = users.findIndex((user) => user.login === login);
		if (index === -1) {
			return apiError(404, 'NOT_FOUND', `Користувача ${login} не знайдено`);
		}
		users.splice(index, 1);
		return new HttpResponse(null, { status: 204 });
	}),
];
