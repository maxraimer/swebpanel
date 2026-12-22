import { delay, http, HttpResponse } from 'msw';
import { elevateRequestSchema, loginRequestSchema, totpRequestSchema } from 'swebpanel-shared';
import type { CurrentUser, LoginResponse, TotpSetupResponse } from 'swebpanel-shared';
import { mockSettings } from './settings';
import { apiError } from '../apiError';
import { readJson } from '../readJson';

// Mocked sign-in, kept in sessionStorage so a reload keeps you signed in:
// - any login with password "wrong" fails, login "new" goes through the first TOTP setup;
// - TOTP code "000000" is wrong, any other is accepted (recovery codes: any "xxxx-xxxx").
const storageKey = 'msw-session';
const elevationMinutes = 15;

interface MockSession {
	login: string;
	state: 'totp' | 'totp-setup' | 'active';
	elevatedUntil: number;
}

function readSession(): MockSession | null {
	const raw = sessionStorage.getItem(storageKey);
	return raw === null ? null : JSON.parse(raw) as MockSession;
}

function writeSession(session: MockSession | null) {
	if (session === null) {
		sessionStorage.removeItem(storageKey);
	} else {
		sessionStorage.setItem(storageKey, JSON.stringify(session));
	}
}

// Signed in from the start, so pages open without the sign-in steps; "Вийти" shows them.
if (readSession() === null && sessionStorage.getItem(`${storageKey}-out`) === null) {
	writeSession({ login: 'maxim', state: 'active', elevatedUntil: 0 });
}

const wrongCode = apiError(422, 'VALIDATION_FAILED', 'Невірний код', { code: 'Невірний код. Спробуйте ще раз' });

function unauthenticated() {
	return apiError(401, 'UNAUTHENTICATED', 'Сесія закінчилась, увійдіть знову');
}

// Every mocked API handler calls this first: null when signed in, otherwise the 401 answer.
export function requireSession() {
	return readSession()?.state === 'active' ? null : unauthenticated();
}

// Privileged handlers call this: like the real server, without a recently confirmed TOTP code
// they answer 403 ELEVATION_REQUIRED, and the message tells the dialog what is confirmed.
export function requireElevation(action: string) {
	const session = readSession();
	if (session?.state !== 'active') {
		return unauthenticated();
	}
	return Date.now() < session.elevatedUntil ? null : apiError(403, 'ELEVATION_REQUIRED', action);
}

const setup: TotpSetupResponse = {
	secret: 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP',
	uri: 'otpauth://totp/swebpanel%20server-01:new?secret=JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP&issuer=swebpanel%20server-01',
	recoveryCodes: ['k3f9-2mxa', 'p7qw-8n4c', 'h2zd-5rtv', 'm9xe-3bky', 'w4ua-7gjn', 'c8vr-6hpq', 'n5tk-2wsd', 'e3jy-9fma', 'b6gc-4xzu', 't2hn-8kre'],
};

export const authHandlers = [
	http.post('/api/auth/login', async ({ request }) => {
		await delay(700);
		const body = loginRequestSchema.safeParse(await readJson(request));
		if (!body.success || body.data.password === 'wrong') {
			return apiError(401, 'UNAUTHENTICATED', 'Невірний логін або пароль');
		}
		const response: LoginResponse = { next: body.data.login === 'new' ? 'totp-setup' : 'totp' };
		writeSession({ login: body.data.login, state: response.next, elevatedUntil: 0 });
		return HttpResponse.json(response);
	}),

	http.post('/api/auth/totp/setup', async () => {
		await delay(300);
		return readSession()?.state === 'totp-setup' ? HttpResponse.json(setup) : unauthenticated();
	}),

	http.post('/api/auth/totp', async ({ request }) => {
		await delay(500);
		const session = readSession();
		if (session === null) {
			return unauthenticated();
		}
		const body = totpRequestSchema.safeParse(await readJson(request));
		if (!body.success || body.data.code === '000000') {
			return wrongCode;
		}
		writeSession({ ...session, state: 'active', elevatedUntil: Date.now() + elevationMinutes * 60_000 });
		sessionStorage.removeItem(`${storageKey}-out`);
		return new HttpResponse(null, { status: 204 });
	}),

	http.get('/api/auth/me', async () => {
		await delay(200);
		const session = readSession();
		if (session?.state !== 'active') {
			return unauthenticated();
		}
		const user: CurrentUser = {
			login: session.login,
			name: session.login === 'maxim' ? 'Maksym' : session.login,
			elevatedUntil: session.elevatedUntil > Date.now() ? new Date(session.elevatedUntil).toISOString() : null,
			elevationMinutes,
			serverName: mockSettings.serverName,
		};
		return HttpResponse.json(user);
	}),

	http.post('/api/auth/elevate', async ({ request }) => {
		await delay(500);
		const session = readSession();
		if (session?.state !== 'active') {
			return unauthenticated();
		}
		const body = elevateRequestSchema.safeParse(await readJson(request));
		if (!body.success) {
			return apiError(422, 'VALIDATION_FAILED', 'Код має складатися з 6 цифр', { code: 'Код має складатися з 6 цифр' });
		}
		if (body.data.code === '000000') {
			return wrongCode;
		}
		writeSession({ ...session, elevatedUntil: Date.now() + elevationMinutes * 60_000 });
		return new HttpResponse(null, { status: 204 });
	}),

	http.delete('/api/auth/elevate', () => {
		const session = readSession();
		if (session === null) {
			return unauthenticated();
		}
		writeSession({ ...session, elevatedUntil: 0 });
		return new HttpResponse(null, { status: 204 });
	}),

	http.post('/api/auth/totp/replace', () => requireElevation('Підключити інший пристрій для 2FA') ?? HttpResponse.json(setup)),

	http.post('/api/auth/totp/replace/confirm', async ({ request }) => {
		await delay(400);
		const body = elevateRequestSchema.safeParse(await readJson(request));
		return !body.success || body.data.code === '000000' ? wrongCode : new HttpResponse(null, { status: 204 });
	}),

	http.post('/api/auth/recovery-codes', () => requireElevation('Створити нові резервні коди') ?? HttpResponse.json({ recoveryCodes: setup.recoveryCodes })),

	http.post('/api/auth/logout', () => {
		writeSession(null);
		sessionStorage.setItem(`${storageKey}-out`, '1');
		return new HttpResponse(null, { status: 204 });
	}),
];
