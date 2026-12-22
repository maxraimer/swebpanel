import { z } from 'zod';
import { linuxLoginSchema } from './common.js';
import { sshPublicKeySchema } from './user.js';

// GET /api/ssh-keys?user=: one line of ~/.ssh/authorized_keys.
export const sshKeySchema = z.object({
	fingerprint: z.string(),
	type: z.string(),
	bits: z.int().optional(),
	comment: z.string(),
	options: z.array(z.string()),
	lastUsed: z.iso.datetime().optional(),
	// Older than OpenSSH's current defaults (RSA under 3072 bits, DSA).
	isWeak: z.boolean(),
});

export const parsedSshKeySchema = z.object({
	fingerprint: z.string(),
	type: z.string(),
	bits: z.int().optional(),
	comment: z.string(),
	isWeak: z.boolean(),
});

const cidrList = z.string().trim().regex(/^$|^[0-9a-fA-F.:/*?]+(\s*,\s*[0-9a-fA-F.:/*?]+)*$/, 'Адреси через кому: 10.0.0.0/24, 203.0.113.50');

// POST /api/ssh-keys
export const addSshKeyRequestSchema = z.object({
	user: linuxLoginSchema,
	key: sshPublicKeySchema,
	name: z.string().trim().max(100).regex(/^[^\n]*$/),
	from: cidrList,
	noForwarding: z.boolean(),
	expiresAt: z.union([z.literal(''), z.iso.date()]),
});

export const sshConfigSchema = z.object({
	passwordAuthentication: z.boolean(),
	pubkeyAuthentication: z.boolean(),
	permitRootLogin: z.enum(['yes', 'prohibit-password', 'no']),
	port: z.int().min(1).max(65535),
}).refine((config) => config.passwordAuthentication || config.pubkeyAuthentication, {
	message: 'Без пароля й без ключів по SSH не зайде ніхто',
	path: ['pubkeyAuthentication'],
});

// GET /api/ssh/config
export const sshConfigInfoSchema = z.object({
	config: sshConfigSchema,
	version: z.string(),
	// The panel wrote the settings to this file (sshd_config.d), or would.
	file: z.string(),
});

export type SshKey = z.infer<typeof sshKeySchema>;
export type ParsedSshKey = z.infer<typeof parsedSshKeySchema>;
export type AddSshKeyRequest = z.infer<typeof addSshKeyRequestSchema>;
export type SshConfig = z.infer<typeof sshConfigSchema>;
export type SshConfigInfo = z.infer<typeof sshConfigInfoSchema>;
