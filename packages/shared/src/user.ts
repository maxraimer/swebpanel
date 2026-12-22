import { z } from 'zod';
import { linuxLoginSchema } from './common.js';

export const userKindSchema = z.enum(['admin', 'regular', 'service', 'system']);

// GET /api/users: a Linux account (NSS: /etc/passwd, LDAP…) with what the panel knows about it.
export const serverUserSchema = z.object({
	login: z.string(),
	uid: z.int(),
	kind: userKindSchema,
	name: z.string(),
	groups: z.array(z.string()),
	home: z.string(),
	shell: z.string(),
	sshKeys: z.int().nonnegative(),
	lastLogin: z.iso.datetime().optional(),
	isLocked: z.boolean(),
	panelAccess: z.boolean(),
	// Why this account can never sign in to the panel; null when it may.
	panelBlockReason: z.string().nullable(),
	// A systemd service that runs as this user.
	service: z.object({ name: z.string(), isRunning: z.boolean() }).optional(),
});

// Groups offered when creating a person (each has a reason to exist on a web server).
export const userGroupSchema = z.enum(['sudo', 'docker', 'www-data', 'adm']);

export const sshPublicKeySchema = z.string().trim()
	.regex(/^(ssh-(ed25519|rsa)|ecdsa-sha2-nistp(256|384|521)|sk-(ssh-ed25519|ecdsa-sha2-nistp256)@openssh\.com) [A-Za-z0-9+/]+={0,3}( [^\n]{0,200})?$/, 'Це не схоже на публічний SSH-ключ (ssh-ed25519 AAAA… коментар)');

// POST /api/users
export const createUserRequestSchema = z.object({
	kind: z.enum(['person', 'service']),
	login: linuxLoginSchema,
	groups: z.array(userGroupSchema),
	sshKey: z.union([z.literal(''), sshPublicKeySchema]),
	panelAccess: z.boolean(),
});

// PATCH /api/users/:login
export const updateUserRequestSchema = z.object({
	panelAccess: z.boolean().optional(),
	isLocked: z.boolean().optional(),
});

export type ServerUser = z.infer<typeof serverUserSchema>;
export type UserKind = z.infer<typeof userKindSchema>;
export type UserGroup = z.infer<typeof userGroupSchema>;
export type CreateUserRequest = z.infer<typeof createUserRequestSchema>;
export type UpdateUserRequest = z.infer<typeof updateUserRequestSchema>;
