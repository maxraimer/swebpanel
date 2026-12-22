import { Injectable } from '@nestjs/common';
import type { LogEntry, LogsPage, LogsQuery } from 'swebpanel-shared';
import { Observable } from 'rxjs';
import { CommandRunner } from '../system/command-runner.js';
import { Systemd } from '../system/systemd.js';
import { filterArgs, periodArg, toEntry } from './journal.js';
import type { JournalRecord } from './journal.js';

const pageSize = 200;
const baseArgs = ['--no-pager', '--output=json', '--output-fields=__CURSOR,__REALTIME_TIMESTAMP,PRIORITY,MESSAGE,SYSLOG_IDENTIFIER,_SYSTEMD_UNIT,_COMM,_TRANSPORT'];

function parseLines(stdout: string): JournalRecord[] {
	return stdout.split('\n').filter(Boolean).map((line) => JSON.parse(line) as JournalRecord);
}

@Injectable()
export class LogsService {
	constructor(private readonly runner: CommandRunner, private readonly systemd: Systemd) {}

	// The newest page (or the one older than `before`), returned oldest first.
	async page(query: LogsQuery): Promise<LogsPage> {
		const args = [...baseArgs, '--reverse', `--lines=${pageSize + 1}`, periodArg(query.period), ...filterArgs(query)];
		if (query.before !== '') {
			args.push(`--after-cursor=${query.before}`);
		}
		// journalctl --grep answers 1 when nothing matches.
		const { stdout } = await this.runner.run('journalctl', args, { okExitCodes: [1], timeoutMs: 20_000 });
		const records = parseLines(stdout);
		const hasMore = records.length > pageSize;
		const entries = records.slice(0, pageSize).map(toEntry).reverse();
		return { entries, olderCursor: hasMore ? entries[0]?.cursor ?? null : null };
	}

	async sources(): Promise<string[]> {
		const units = await this.systemd.listServiceUnits();
		const names = units.map((unit) => unit.replace(/\.service$/, '')).filter((name) => !name.includes('@'));
		return [...new Set(['kernel', 'sshd', 'sshd-session', 'sudo', 'CRON', ...names])].sort((a, b) => a.localeCompare(b));
	}

	// Plain text for "Завантажити журнал": the same filters, up to 20 000 lines.
	async export(query: LogsQuery): Promise<string> {
		const args = ['--no-pager', '--output=short-iso', '--lines=20000', periodArg(query.period), ...filterArgs(query)];
		const { stdout } = await this.runner.run('journalctl', args, { okExitCodes: [1], timeoutMs: 60_000, maxBuffer: 64 * 1024 * 1024 });
		return stdout;
	}

	// New entries as they are written (journalctl --follow); the process ends with the subscription.
	follow(query: Pick<LogsQuery, 'source' | 'level' | 'q'>): Observable<LogEntry> {
		return new Observable<LogEntry>((subscriber) => {
			const child = this.runner.spawn('journalctl', [...baseArgs, '--follow', '--lines=0', ...filterArgs(query)]);
			let buffer = '';
			child.stdout.setEncoding('utf8');
			child.stdout.on('data', (chunk: string) => {
				buffer += chunk;
				const lines = buffer.split('\n');
				buffer = lines.pop() ?? '';
				for (const line of lines) {
					if (line !== '') {
						subscriber.next(toEntry(JSON.parse(line) as JournalRecord));
					}
				}
			});
			child.on('exit', () => subscriber.complete());
			child.on('error', (error) => subscriber.error(error));
			return () => {
				child.kill('SIGTERM');
			};
		});
	}
}
