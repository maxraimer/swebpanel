import { delay, http, HttpResponse } from 'msw';
import { settingsSchema } from 'swebpanel-shared';
import type { Settings, SettingsInfo } from 'swebpanel-shared';
import { apiError } from '../apiError';
import { readJson } from '../readJson';
import { requireElevation, requireSession } from './auth';

export const mockSettings: Settings = {
	serverName: 'server-01',
	timezone: 'Europe/Kyiv',
	elevationMinutes: 15,
	sessionMinutes: 60,
	ipAllowlistEnabled: true,
	allowedIps: ['10.0.0.0/24', '203.0.113.50'],
	notifyEmail: 'admin@example.com',
	telegramEnabled: false,
	telegramBotToken: '',
	telegramChatId: '',
	notifyEvents: ['service-failed', 'ssl-expiring', 'disk-full'],
	autoSecurityUpdates: true,
};

function info(): SettingsInfo {
	return {
		settings: mockSettings,
		panelVersion: '0.0.1',
		clientIp: '10.0.0.12',
		panelPort: 3000,
		allowedLogins: ['maxim'],
		timezones: ['UTC', 'Europe/Kyiv', 'Europe/Warsaw', 'Europe/Berlin', 'America/New_York'],
		totpConfiguredAt: '2026-12-03T10:15:00.000Z',
		recoveryCodesLeft: 8,
	};
}

export const settingsHandlers = [
	http.get('/api/settings', async () => {
		await delay(400);
		return requireSession() ?? HttpResponse.json(info());
	}),

	http.put('/api/settings', async ({ request }) => {
		const denied = requireElevation('Змінити налаштування панелі');
		if (denied) {
			return denied;
		}
		await delay(600);
		const body = settingsSchema.safeParse(await readJson(request));
		if (!body.success) {
			return apiError(422, 'VALIDATION_FAILED', 'Перевірте введені дані');
		}
		// The browser here is 10.0.0.12: a list without it would lock the user out.
		if (body.data.ipAllowlistEnabled && !body.data.allowedIps.some((ip) => ip === '10.0.0.12' || ip === '10.0.0.0/24')) {
			return apiError(422, 'VALIDATION_FAILED', 'Ви заблокуєте себе', { allowedIps: 'Ваша адреса 10.0.0.12 не входить у список: додайте її, інакше втратите доступ до панелі' });
		}
		Object.assign(mockSettings, body.data);
		return new HttpResponse(null, { status: 204 });
	}),

	http.post('/api/settings/test-notification', async ({ request }) => {
		await delay(800);
		const body = settingsSchema.safeParse(await readJson(request));
		const channels = [];
		if (body.success && body.data.telegramEnabled && body.data.telegramBotToken !== '') {
			channels.push('Telegram');
		}
		if (body.success && body.data.notifyEmail !== '') {
			channels.push('email');
		}
		if (channels.length === 0) {
			return apiError(422, 'VALIDATION_FAILED', 'Вкажіть email або увімкніть Telegram з токеном бота й ID чату');
		}
		return HttpResponse.json({ channels });
	}),
];
