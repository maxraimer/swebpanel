import { z } from 'zod';

export const logLevelSchema = z.enum(['error', 'warning', 'info', 'debug']);
export const logPeriodSchema = z.enum(['15m', 'hour', 'day', 'week']);
export const logLevelFilterSchema = z.enum(['all', 'error', 'warning', 'info']);

export const logEntrySchema = z.object({
	// journald cursor: the entry's place in the journal, for "load older".
	cursor: z.string(),
	time: z.iso.datetime(),
	level: logLevelSchema,
	source: z.string(),
	message: z.string(),
});

// GET /api/logs?source=&level=&period=&q=&before= — newest last, `before` loads older ones.
export const logsQuerySchema = z.object({
	source: z.string().regex(/^[\w@.:-]*$/).max(100).default(''),
	level: logLevelFilterSchema.default('all'),
	period: logPeriodSchema.default('hour'),
	q: z.string().max(200).default(''),
	before: z.string().max(500).default(''),
});

export const logsPageSchema = z.object({
	entries: z.array(logEntrySchema),
	// Pass as `before` to get the entries just older than these; null when there are none.
	olderCursor: z.string().nullable(),
});

export type LogEntry = z.infer<typeof logEntrySchema>;
export type LogLevel = z.infer<typeof logLevelSchema>;
export type LogsQuery = z.infer<typeof logsQuerySchema>;
export type LogsPage = z.infer<typeof logsPageSchema>;
export type LogPeriod = z.infer<typeof logPeriodSchema>;
export type LogLevelFilter = z.infer<typeof logLevelFilterSchema>;
