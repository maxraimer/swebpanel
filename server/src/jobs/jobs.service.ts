import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import type { Job } from 'swebpanel-shared';
import { notFound } from '../common/api-exception.js';
import { CommandError } from '../system/command-runner.js';

export interface JobStep {
	title: string;
	// Returns text for the step's output (shown under it), or nothing.
	run: (log: (line: string) => void) => Promise<string | void>;
	// Skipped when it says so at the moment the step's turn comes.
	skip?: () => boolean;
}

export interface JobOptions {
	title: string;
	link?: string | null;
	// Runs when a step fails, to undo what the earlier ones did.
	rollback?: () => Promise<void>;
	onDone?: () => void;
}

const keepMs = 3600_000;
const outputLimit = 4000;

function tail(text: string): string {
	return text.length > outputLimit ? `…${text.slice(-outputLimit)}` : text;
}

// Long actions run in the background, step by step; pages poll them by id.
// Jobs live in memory for an hour: after a restart only the result of the action remains.
@Injectable()
export class JobsService {
	private readonly logger = new Logger(JobsService.name);
	private readonly jobs = new Map<string, Job>();

	start(steps: JobStep[], options: JobOptions): string {
		this.cleanup();
		const job: Job = {
			id: randomUUID(),
			title: options.title,
			state: 'running',
			startedAt: new Date().toISOString(),
			finishedAt: null,
			steps: steps.map((step) => ({ title: step.title, state: 'pending', output: '' })),
			link: options.link ?? null,
		};
		this.jobs.set(job.id, job);
		void this.run(job, steps, options);
		return job.id;
	}

	get(id: string): Job {
		const job = this.jobs.get(id);
		if (!job) {
			throw notFound('Задачу не знайдено: можливо, панель перезапускалась');
		}
		return job;
	}

	isRunning(title: string): boolean {
		return [...this.jobs.values()].some((job) => job.state === 'running' && job.title === title);
	}

	private async run(job: Job, steps: JobStep[], options: JobOptions) {
		for (const [index, step] of steps.entries()) {
			const view = job.steps[index];
			if (step.skip?.()) {
				view.state = 'skipped';
				continue;
			}
			view.state = 'running';
			try {
				const output = await step.run((line) => {
					view.output = tail(`${view.output}${line}\n`);
				});
				if (typeof output === 'string' && output.trim() !== '') {
					view.output = tail(`${view.output}${output.trim()}`);
				}
				view.state = 'done';
			} catch (error) {
				view.state = 'failed';
				const message = error instanceof CommandError ? error.stderr.trim() || error.message : error instanceof Error ? error.message : String(error);
				view.output = tail(`${view.output}${message}`);
				this.logger.warn(`${job.title}: «${step.title}» не вдалося: ${message}`);
				for (const rest of job.steps.slice(index + 1)) {
					rest.state = 'skipped';
				}
				await options.rollback?.().catch((rollbackError: unknown) => this.logger.error(`Відкат «${job.title}» не вдався: ${String(rollbackError)}`));
				job.state = 'failed';
				job.finishedAt = new Date().toISOString();
				return;
			}
		}
		job.state = 'done';
		job.finishedAt = new Date().toISOString();
		options.onDone?.();
	}

	private cleanup() {
		const now = Date.now();
		for (const [id, job] of this.jobs) {
			if (job.finishedAt && now - Date.parse(job.finishedAt) > keepMs) {
				this.jobs.delete(id);
			}
		}
	}
}
