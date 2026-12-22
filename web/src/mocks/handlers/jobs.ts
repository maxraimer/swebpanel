import { http, HttpResponse } from 'msw';
import type { Job } from 'swebpanel-shared';
import { apiError } from '../apiError';
import { requireSession } from './auth';

const jobs = new Map<string, Job>();
let nextId = 1;

// A fake job: one step finishes every 700 ms; `failAt` makes that step fail.
export function startJob(title: string, steps: string[], options: { link?: string; failAt?: number; onDone?: () => void } = {}): string {
	const id = `job-${nextId++}`;
	const job: Job = { id, title, state: 'running', startedAt: new Date().toISOString(), finishedAt: null, steps: steps.map((step) => ({ title: step, state: 'pending', output: '' })), link: options.link ?? null };
	jobs.set(id, job);
	let index = 0;
	const tick = () => {
		if (index > 0) {
			const previous = job.steps[index - 1];
			if (options.failAt === index - 1) {
				previous.state = 'failed';
				previous.output = 'certbot: Some challenges have failed. (DNS problem: NXDOMAIN looking up A for the domain)';
				job.steps.slice(index).forEach((step) => (step.state = 'skipped'));
				job.state = 'failed';
				job.finishedAt = new Date().toISOString();
				return;
			}
			previous.state = 'done';
			previous.output = 'OK';
		}
		if (index === job.steps.length) {
			job.state = 'done';
			job.finishedAt = new Date().toISOString();
			options.onDone?.();
			return;
		}
		job.steps[index].state = 'running';
		index++;
		setTimeout(tick, 700);
	};
	tick();
	return id;
}

export const jobsHandlers = [
	http.get('/api/jobs/:id', ({ params }) => {
		const job = jobs.get(String(params.id));
		return requireSession() ?? (job ? HttpResponse.json(job) : apiError(404, 'NOT_FOUND', 'Задачу не знайдено'));
	}),
];
