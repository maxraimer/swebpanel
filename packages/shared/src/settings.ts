import { z } from 'zod';

export const notificationEventSchema = z.enum(['service-failed', 'ssl-expiring', 'disk-full', 'new-ip-login', 'backup-failed']);

const ipOrCidr = z.string().trim().regex(/^(\d{1,3}(\.\d{1,3}){3}(\/\d{1,2})?|[0-9a-fA-F:]+(\/\d{1,3})?)$/, 'Невірна IP-адреса або мережа');

// GET/PUT /api/settings
export const settingsSchema = z.object({
	serverName: z.string().trim().min(1, 'Вкажіть назву').max(64),
	timezone: z.string().min(1).max(64),
	// 0 — ask for a code before every privileged action.
	elevationMinutes: z.union([z.literal(0), z.literal(5), z.literal(15), z.literal(30)]),
	sessionMinutes: z.union([z.literal(15), z.literal(60), z.literal(480)]),
	// White-list mode: only the addresses below may open the panel. The list is kept when it is off.
	ipAllowlistEnabled: z.boolean(),
	allowedIps: z.array(ipOrCidr).max(50),
	notifyEmail: z.union([z.literal(''), z.email('Невірна адреса')]),
	telegramEnabled: z.boolean(),
	telegramBotToken: z.string().trim().max(100),
	telegramChatId: z.string().trim().max(32),
	notifyEvents: z.array(notificationEventSchema),
	autoSecurityUpdates: z.boolean(),
}).refine((value) => !value.ipAllowlistEnabled || value.allowedIps.length > 0, { message: 'Додайте хоча б одну адресу, інакше режим нікого не впустить', path: ['allowedIps'] });

// Read-only facts shown next to the settings.
export const settingsInfoSchema = z.object({
	settings: settingsSchema,
	panelVersion: z.string(),
	// The address this request came from, to add it to the white list.
	clientIp: z.string(),
	panelPort: z.int(),
	allowedLogins: z.array(z.string()),
	timezones: z.array(z.string()),
	totpConfiguredAt: z.iso.datetime().nullable(),
	recoveryCodesLeft: z.int().nonnegative(),
});

export type Settings = z.infer<typeof settingsSchema>;
export type SettingsInfo = z.infer<typeof settingsInfoSchema>;
export type NotificationEvent = z.infer<typeof notificationEventSchema>;
