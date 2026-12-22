import { z } from 'zod';

export const serviceStateSchema = z.enum(['running', 'stopped', 'failed']);

export const serviceSchema = z.object({
	name: z.string(),
	description: z.string(),
	state: serviceStateSchema,
	isEnabled: z.boolean(),
	since: z.iso.datetime().optional(),
	pid: z.int().positive().optional(),
	cpu: z.number().nonnegative().optional(),
	memory: z.int().nonnegative().optional(),
});

export type Service = z.infer<typeof serviceSchema>;
export type ServiceState = z.infer<typeof serviceStateSchema>;

// PATCH /api/services/:name
export const updateServiceRequestSchema = z.object({
	isEnabled: z.boolean(),
});

export type UpdateServiceRequest = z.infer<typeof updateServiceRequestSchema>;

export const serviceActionSchema = z.enum(['start', 'stop', 'restart']);
export type ServiceAction = z.infer<typeof serviceActionSchema>;
