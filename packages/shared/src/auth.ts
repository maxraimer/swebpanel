import { z } from 'zod';

const totpCode = z.string().regex(/^\d{6}$/, 'Код має складатися з 6 цифр');

// POST /api/auth/login: a Linux account allowed in the panel.
export const loginRequestSchema = z.object({
	login: z.string().trim().min(1, 'Вкажіть логін').max(32),
	password: z.string().min(1, 'Вкажіть пароль').max(4096),
});

// After the password the session waits for the second factor:
// "totp" — a code from the app, "totp-setup" — the account has no TOTP yet.
export const loginResponseSchema = z.object({
	next: z.enum(['totp', 'totp-setup']),
});

// POST /api/auth/totp/setup: a new secret for the authenticator app (only while setting up).
export const totpSetupResponseSchema = z.object({
	secret: z.string(),
	uri: z.string(),
	recoveryCodes: z.array(z.string()),
});

// POST /api/auth/totp: a code from the app, or one of the recovery codes (sign-in only).
export const totpRequestSchema = z.object({
	code: z.union([totpCode, z.string().regex(/^[a-z0-9]{4}-[a-z0-9]{4}$/, 'Невірний формат коду')]),
});

// POST /api/auth/elevate: the current TOTP code, to confirm privileged actions for a while.
export const elevateRequestSchema = z.object({
	code: totpCode,
});

// GET /api/auth/me
export const currentUserSchema = z.object({
	login: z.string(),
	name: z.string(),
	elevatedUntil: z.iso.datetime().nullable(),
	// 0 — every privileged action asks for a code.
	elevationMinutes: z.int().nonnegative(),
	// Shown in the browser tab title.
	serverName: z.string(),
});

export type LoginRequest = z.infer<typeof loginRequestSchema>;
export type LoginResponse = z.infer<typeof loginResponseSchema>;
export type TotpSetupResponse = z.infer<typeof totpSetupResponseSchema>;
export type TotpRequest = z.infer<typeof totpRequestSchema>;
export type ElevateRequest = z.infer<typeof elevateRequestSchema>;
export type CurrentUser = z.infer<typeof currentUserSchema>;
