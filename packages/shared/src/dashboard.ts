import { z } from 'zod';

export const updateJobSchema = z.object({
	state: z.enum(['running', 'done', 'failed']),
	startedAt: z.iso.datetime(),
	finishedAt: z.iso.datetime().nullable(),
	// The last lines of apt's output.
	output: z.string(),
});

export const updatesSchema = z.object({
	// null — not checked yet (the first check runs a minute after start).
	checkedAt: z.iso.datetime().nullable(),
	packages: z.array(z.object({ name: z.string(), from: z.string(), to: z.string(), isSecurity: z.boolean() })),
	job: updateJobSchema.nullable(),
	isRebootRequired: z.boolean(),
});

export const dashboardSchema = z.object({
	cpu: z.object({ percent: z.number(), cores: z.int(), load: z.tuple([z.number(), z.number(), z.number()]) }),
	memory: z.object({ used: z.int(), total: z.int() }),
	disk: z.object({ used: z.int(), total: z.int(), mount: z.string() }),
	bootedAt: z.iso.datetime(),
	// Bytes per second now, and bytes over the last 24 hours (since the panel started, if later).
	network: z.object({ rxRate: z.number(), txRate: z.number(), rxDay: z.int(), txDay: z.int(), addresses: z.array(z.string()) }),
	// Hourly CPU averages, oldest first, the last one is the current hour; null — the panel wasn't running.
	cpuHistory: z.array(z.number().nullable()),
	projects: z.array(z.object({ name: z.string(), title: z.string(), state: z.enum(['running', 'failed', 'stopped']) })),
	events: z.array(z.object({ id: z.int(), at: z.iso.datetime(), login: z.string(), action: z.string(), ok: z.boolean() })),
	failedServices: z.array(z.object({ name: z.string(), since: z.int().nullable() })),
	certificates: z.array(z.object({ domain: z.string(), daysLeft: z.int() })),
	updates: z.object({ total: z.int(), security: z.int() }).nullable(),
});

export type Dashboard = z.infer<typeof dashboardSchema>;
export type Updates = z.infer<typeof updatesSchema>;
export type UpdateJob = z.infer<typeof updateJobSchema>;
