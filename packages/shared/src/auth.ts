import { z } from 'zod';

// POST /api/auth/elevate: the current TOTP code, to confirm privileged actions for a while.
export const elevateRequestSchema = z.object({
	code: z.string().regex(/^\d{6}$/, 'Код має складатися з 6 цифр'),
});

export type ElevateRequest = z.infer<typeof elevateRequestSchema>;
