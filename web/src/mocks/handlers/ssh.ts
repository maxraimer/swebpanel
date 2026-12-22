import { delay, http, HttpResponse } from 'msw';
import { addSshKeyRequestSchema, sshConfigSchema, sshPublicKeySchema } from 'swebpanel-shared';
import type { ParsedSshKey, SshConfigInfo, SshKey } from 'swebpanel-shared';
import { apiError } from '../apiError';
import { readJson } from '../readJson';
import { requireElevation, requireSession } from './auth';

function daysAgo(days: number): string {
	return new Date(Date.now() - days * 86_400_000).toISOString();
}

const keys: Record<string, SshKey[]> = {
	maxim: [
		{ fingerprint: 'SHA256:q3Vb9xPzT1mKc8RlW0yHnE4sJdUf6aGt2oLiX7vNbMQ', type: 'ED25519', comment: 'maxim@workstation', options: [], lastUsed: daysAgo(0), isWeak: false },
		{ fingerprint: 'SHA256:Zk4Rp8LwQ2sTn6Vy1bHcX9eMf3Ug7Aj0oDiK5tPqWrE', type: 'ED25519', comment: 'maxim@laptop', options: [], lastUsed: daysAgo(10), isWeak: false },
	],
	root: [
		{ fingerprint: 'SHA256:Hn2Wc7Kq5Rv9Ty3Lm8Pb1Xs6Fd4Ug0Ja7Ei2Oz5NkQt', type: 'ED25519', comment: 'github-actions-deploy', options: ['from="140.82.112.0/20"', 'no-port-forwarding'], lastUsed: daysAgo(0), isWeak: false },
		{ fingerprint: 'SHA256:Bv6Nm1Qx8Lp3Wr7Ty2Zk9Hc5Df0Gs4Ja8Ue1Oi6XbRw', type: 'RSA', bits: 2048, comment: 'old-office-pc', options: [], isWeak: true },
	],
	deploy: [
		{ fingerprint: 'SHA256:Pw8Lk2Xc6Vb1Nm9Qr3Ty7Ud5Fg0Hj4Sa8Ei2Oz6WqRt', type: 'ED25519', comment: 'ci@gitlab', options: [], lastUsed: daysAgo(1), isWeak: false },
	],
};

let config: SshConfigInfo = {
	config: { passwordAuthentication: false, pubkeyAuthentication: true, permitRootLogin: 'prohibit-password', port: 22 },
	version: 'OpenSSH 10.2p1',
	file: '/etc/ssh/sshd_config.d/10-swebpanel.conf',
};

async function parse(key: string): Promise<ParsedSshKey> {
	const [type, blob, ...comment] = key.trim().split(/\s+/);
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(blob));
	const fingerprint = `SHA256:${btoa(String.fromCharCode(...new Uint8Array(digest))).replace(/=+$/, '')}`;
	const isRsa = type === 'ssh-rsa';
	return { fingerprint, type: isRsa ? 'RSA' : type.startsWith('ecdsa') ? 'ECDSA' : 'ED25519', bits: isRsa ? 4096 : undefined, comment: comment.join(' '), isWeak: false };
}

export const sshHandlers = [
	http.get('/api/ssh-keys', async ({ request }) => {
		await delay(400);
		const user = new URL(request.url).searchParams.get('user') ?? '';
		return requireSession() ?? HttpResponse.json(keys[user] ?? []);
	}),

	http.post('/api/ssh-keys/parse', async ({ request }) => {
		const body = await readJson(request) as { key?: string } | null;
		const key = sshPublicKeySchema.safeParse(body?.key);
		return key.success ? HttpResponse.json(await parse(key.data)) : apiError(422, 'VALIDATION_FAILED', 'Це не публічний SSH-ключ', { key: 'Це не схоже на публічний SSH-ключ' });
	}),

	http.post('/api/ssh-keys', async ({ request }) => {
		const body = addSshKeyRequestSchema.safeParse(await readJson(request));
		const denied = requireElevation(`Додати SSH-ключ для користувача ${body.success ? body.data.user : ''}`);
		if (denied) {
			return denied;
		}
		await delay(600);
		if (!body.success) {
			return apiError(422, 'VALIDATION_FAILED', 'Перевірте введені дані');
		}
		const parsed = await parse(body.data.key);
		const list = keys[body.data.user] ?? [];
		if (list.some((key) => key.fingerprint === parsed.fingerprint)) {
			return apiError(422, 'VALIDATION_FAILED', 'Ключ уже додано', { key: `Цей ключ уже є в ${body.data.user}` });
		}
		const options = [
			...(body.data.from ? [`from="${body.data.from}"`] : []),
			...(body.data.noForwarding ? ['no-port-forwarding', 'no-agent-forwarding', 'no-X11-forwarding'] : []),
			...(body.data.expiresAt ? [`expiry-time="${body.data.expiresAt.replaceAll('-', '')}"`] : []),
		];
		keys[body.data.user] = [...list, { ...parsed, comment: body.data.name || parsed.comment, options }];
		return new HttpResponse(null, { status: 204 });
	}),

	http.delete('/api/ssh-keys/:user/:fingerprint', async ({ params }) => {
		const user = String(params.user);
		const denied = requireElevation(`Видалити SSH-ключ користувача ${user}`);
		if (denied) {
			return denied;
		}
		await delay(400);
		const list = keys[user] ?? [];
		const fingerprint = decodeURIComponent(String(params.fingerprint));
		const rest = list.filter((key) => key.fingerprint !== fingerprint);
		if (rest.length === list.length) {
			return apiError(404, 'NOT_FOUND', 'Ключ не знайдено: можливо, його вже видалили');
		}
		keys[user] = rest;
		return new HttpResponse(null, { status: 204 });
	}),

	http.get('/api/ssh/config', async () => {
		await delay(300);
		return requireSession() ?? HttpResponse.json(config);
	}),

	http.put('/api/ssh/config', async ({ request }) => {
		const denied = requireElevation('Змінити налаштування SSH-сервера й перезапустити sshd');
		if (denied) {
			return denied;
		}
		await delay(1200);
		const body = sshConfigSchema.safeParse(await readJson(request));
		if (!body.success) {
			return apiError(422, 'VALIDATION_FAILED', body.error.issues[0]?.message ?? 'Перевірте введені дані');
		}
		config = { ...config, config: body.data };
		return new HttpResponse(null, { status: 204 });
	}),
];
