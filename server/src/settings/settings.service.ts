import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Settings, SettingsInfo } from 'swebpanel-shared';
import { AuthService } from '../auth/auth.service.js';
import { isIpAllowed } from '../auth/ip-allowlist.js';
import { PanelUsersRepository } from '../auth/panel-users.repository.js';
import { SessionsRepository } from '../auth/sessions.repository.js';
import type { Session } from '../auth/sessions.repository.js';
import { validationFailed } from '../common/api-exception.js';
import type { Env } from '../config/env.js';
import { NotifierService } from '../notifications/notifier.service.js';
import { SettingsStore } from './settings.store.js';
import { SystemSettings } from './system-settings.js';

const panelVersion = (JSON.parse(readFileSync(join(import.meta.dirname, '../../package.json'), 'utf8')) as { version: string }).version;

@Injectable()
export class SettingsService {
	constructor(
		private readonly store: SettingsStore,
		private readonly system: SystemSettings,
		private readonly auth: AuthService,
		private readonly panelUsers: PanelUsersRepository,
		private readonly sessions: SessionsRepository,
		private readonly notifier: NotifierService,
		private readonly config: ConfigService<Env, true>,
	) {}

	async info(login: string, clientIp: string): Promise<SettingsInfo> {
		const [timezone, autoSecurityUpdates] = await Promise.all([this.system.timezone(), this.system.autoSecurityUpdates()]);
		return {
			settings: { ...this.store.get(), timezone, autoSecurityUpdates },
			panelVersion,
			clientIp: clientIp.startsWith('::ffff:') ? clientIp.slice(7) : clientIp,
			panelPort: this.config.get('PORT', { infer: true }),
			allowedLogins: this.panelUsers.logins(),
			timezones: this.system.timezones(),
			totpConfiguredAt: this.auth.totpConfiguredAt(login),
			recoveryCodesLeft: this.auth.recoveryCodesLeft(login),
		};
	}

	async save(next: Settings, clientIp: string, session: Session) {
		if (!this.system.timezones().includes(next.timezone)) {
			throw validationFailed('Перевірте введені дані', { timezone: 'Невідомий часовий пояс' });
		}
		// The list must let in the one who saves it, or the next request locks them out.
		if (next.ipAllowlistEnabled && !isIpAllowed(clientIp, next.allowedIps)) {
			throw validationFailed('Ви заблокуєте себе', { allowedIps: `Ваша адреса ${clientIp} не входить у список: додайте її, інакше втратите доступ до панелі` });
		}
		const [timezone, autoSecurityUpdates] = await Promise.all([this.system.timezone(), this.system.autoSecurityUpdates()]);
		if (next.timezone !== timezone) {
			await this.system.setTimezone(next.timezone);
		}
		if (next.autoSecurityUpdates !== autoSecurityUpdates) {
			await this.system.setAutoSecurityUpdates(next.autoSecurityUpdates);
		}
		const previous = this.store.get();
		this.store.save(next);
		// Saving was itself confirmed with a code, counted by the old window: the new one applies
		// to that confirmation at once (0 — the next action asks again).
		if (next.elevationMinutes !== previous.elevationMinutes) {
			const until = next.elevationMinutes === 0 ? null : new Date(Date.now() + next.elevationMinutes * 60_000).toISOString();
			this.sessions.update(session.id, { elevatedUntil: until });
		}
	}

	async sendTest(settings: Settings): Promise<string[]> {
		const channels = await this.notifier.sendTest(settings).catch((error: unknown) => {
			throw validationFailed(error instanceof Error ? error.message : String(error));
		});
		if (channels.length === 0) {
			throw validationFailed('Вкажіть email або увімкніть Telegram з токеном бота й ID чату');
		}
		return channels;
	}
}
