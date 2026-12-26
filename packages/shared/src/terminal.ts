import { z } from 'zod';

// Accounts a terminal can be opened as. Another account needs sudo rights of the signed-in user.
export const terminalUsersSchema = z.object({
	self: z.string(),
	canSwitch: z.boolean(),
	users: z.array(z.object({ login: z.string(), name: z.string(), isAdmin: z.boolean() })),
});

export const terminalTicketRequestSchema = z.object({ as: z.string().regex(/^[a-z_][a-z0-9_-]{0,31}$/) });
export const terminalTicketSchema = z.object({ ticket: z.string() });

export type TerminalUsers = z.infer<typeof terminalUsersSchema>;
export type TerminalTicketRequest = z.infer<typeof terminalTicketRequestSchema>;
