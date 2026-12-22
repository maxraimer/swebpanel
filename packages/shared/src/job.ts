import { z } from 'zod';

export const jobStepStateSchema = z.enum(['pending', 'running', 'done', 'failed', 'skipped']);

// A long action (create a project, deploy, issue a certificate) runs on the server step by step;
// the page polls GET /api/jobs/:id and shows the progress.
export const jobSchema = z.object({
	id: z.string(),
	title: z.string(),
	state: z.enum(['running', 'done', 'failed']),
	startedAt: z.iso.datetime(),
	finishedAt: z.iso.datetime().nullable(),
	steps: z.array(z.object({
		title: z.string(),
		state: jobStepStateSchema,
		// The last lines of the step's output, or its error.
		output: z.string(),
	})),
	// Where to go when it is done (the new project, the domain list).
	link: z.string().nullable(),
});

export const jobStartedSchema = z.object({ jobId: z.string() });

export type Job = z.infer<typeof jobSchema>;
export type JobStepState = z.infer<typeof jobStepStateSchema>;
export type JobStarted = z.infer<typeof jobStartedSchema>;
