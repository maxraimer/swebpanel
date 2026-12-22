import { access } from 'node:fs/promises';
import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { UpdateJob, Updates } from 'swebpanel-shared';
import { conflict } from '../common/api-exception.js';
import { CommandRunner } from '../system/command-runner.js';

const checkEveryMs = 6 * 3600_000;
const aptEnv = { DEBIAN_FRONTEND: 'noninteractive' };

// "Inst openssl [3.0.13-0ubuntu3.4] (3.0.13-0ubuntu3.5 Ubuntu:24.04/noble-security [amd64])"
export function parseSimulation(output: string): Updates['packages'] {
	const packages: Updates['packages'] = [];
	for (const line of output.split('\n')) {
		const match = /^Inst (\S+) (?:\[(\S+)\] )?\((\S+) ([^)]*)\)/.exec(line);
		if (match) {
			packages.push({ name: match[1], from: match[2] ?? '', to: match[3], isSecurity: /-security\b/.test(match[4]) });
		}
	}
	return packages;
}

// Pending package updates (apt-get's simulation is its scripting interface) and the one
// "upgrade everything" job the dashboard can start.
@Injectable()
export class UpdatesService implements OnModuleInit, OnModuleDestroy {
	private readonly logger = new Logger(UpdatesService.name);
	private timer: NodeJS.Timeout | undefined;
	private checkedAt: string | null = null;
	private packages: Updates['packages'] = [];
	private job: UpdateJob | null = null;

	constructor(private readonly runner: CommandRunner) {}

	onModuleInit() {
		const first = setTimeout(() => void this.check(), 60_000);
		first.unref();
		this.timer = setInterval(() => void this.check(), checkEveryMs);
		this.timer.unref();
	}

	onModuleDestroy() {
		clearInterval(this.timer);
	}

	async state(): Promise<Updates> {
		const isRebootRequired = await access('/var/run/reboot-required').then(() => true, () => false);
		return { checkedAt: this.checkedAt, packages: this.packages, job: this.job, isRebootRequired };
	}

	summary() {
		return this.checkedAt === null ? null : { total: this.packages.length, security: this.packages.filter((item) => item.isSecurity).length };
	}

	// Refreshes the package lists when running as root, then simulates the upgrade.
	async check() {
		try {
			if (process.getuid?.() === 0) {
				await this.runner.run('apt-get', ['update', '-qq'], { env: aptEnv, timeoutMs: 300_000 }).catch(() => undefined);
			}
			const { stdout } = await this.runner.run('apt-get', ['-s', '-o', 'Debug::NoLocking=1', 'dist-upgrade'], { env: aptEnv, timeoutMs: 120_000, maxBuffer: 32 * 1024 * 1024 });
			this.packages = parseSimulation(stdout);
			this.checkedAt = new Date().toISOString();
		} catch (error) {
			this.logger.warn(`Не вдалося перевірити оновлення: ${String(error)}`);
		}
	}

	// Runs in the background; the page polls the state.
	start() {
		if (this.job?.state === 'running') {
			throw conflict('Оновлення вже виконується');
		}
		const job: UpdateJob = { state: 'running', startedAt: new Date().toISOString(), finishedAt: null, output: '' };
		this.job = job;
		const args = ['-y', '-o', 'Dpkg::Options::=--force-confdef', '-o', 'Dpkg::Options::=--force-confold', 'upgrade'];
		this.runner.run('apt-get', args, { env: aptEnv, timeoutMs: 3600_000, maxBuffer: 64 * 1024 * 1024 }).then((result) => {
			job.state = 'done';
			job.output = result.stdout.split('\n').slice(-30).join('\n');
		}, (error: unknown) => {
			job.state = 'failed';
			job.output = error instanceof Error ? error.message : String(error);
		}).finally(() => {
			job.finishedAt = new Date().toISOString();
			void this.check();
		});
	}
}
