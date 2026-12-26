import { Injectable } from '@nestjs/common';
import { settingsSchema } from 'swebpanel-shared';
import type { Settings } from 'swebpanel-shared';
import { DatabaseService } from '../database/database.service.js';

export const defaultSettings: Settings = {
	serverName: 'server',
	timezone: 'UTC',
	elevationMinutes: 15,
	sessionMinutes: 60,
	ipAllowlistEnabled: false,
	allowedIps: [],
	notifyEmail: '',
	telegramEnabled: false,
	telegramBotToken: '',
	telegramChatId: '',
	notifyEvents: ['service-failed', 'ssl-expiring', 'disk-full', 'backup-failed'],
	autoSecurityUpdates: true,
};

// Panel settings as one JSON document; a field added later falls back to its default.
@Injectable()
export class SettingsStore {
	private cache: Settings | null = null;

	constructor(private readonly database: DatabaseService) {}

	get(): Settings {
		if (this.cache === null) {
			const row = this.database.get<{ value: string }>('SELECT value FROM settings WHERE key = ?', 'panel');
			const stored = (row ? JSON.parse(row.value) : {}) as Partial<Settings>;
			// Saved before the switch existed: a filled list meant the mode was on.
			const ipAllowlistEnabled = stored.ipAllowlistEnabled ?? (stored.allowedIps?.length ?? 0) > 0;
			const merged = settingsSchema.safeParse({ ...defaultSettings, ...stored, ipAllowlistEnabled });
			this.cache = merged.success ? merged.data : defaultSettings;
		}
		return this.cache;
	}

	save(settings: Settings) {
		this.database.run(
			'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
			'panel',
			JSON.stringify(settings),
		);
		this.cache = settings;
	}
}
