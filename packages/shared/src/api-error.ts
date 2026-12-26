import { z } from 'zod';

export const apiErrorCodeSchema = z.enum([
	'UNAUTHENTICATED',
	'ELEVATION_REQUIRED',
	'FORBIDDEN',
	'NOT_FOUND',
	'CONFLICT',
	'VALIDATION_FAILED',
	'RATE_LIMITED',
	// The panel's process is not root (a development run): the action cannot work here.
	'ROOT_REQUIRED',
	'INTERNAL',
]);

export const apiErrorSchema = z.object({
	statusCode: z.number().int().positive(),
	code: apiErrorCodeSchema,
	message: z.string(),
	details: z.record(z.string(), z.string()).optional(),
});

export type ApiErrorCode = z.infer<typeof apiErrorCodeSchema>;
export type ApiErrorBody = z.infer<typeof apiErrorSchema>;
