import type { LogEntry, LogLevel, LogsQuery } from 'swebpanel-shared';

export interface JournalRecord {
	__CURSOR: string;
	__REALTIME_TIMESTAMP: string;
	PRIORITY?: string;
	MESSAGE?: string | number[] | null;
	SYSLOG_IDENTIFIER?: string;
	_SYSTEMD_UNIT?: string;
	_COMM?: string;
	_TRANSPORT?: string;
}

const periods: Record<LogsQuery['period'], string> = { '15m': '-15m', 'hour': '-1h', 'day': '-1d', 'week': '-7d' };
const priorities: Record<Exclude<LogsQuery['level'], 'all'>, string> = { error: '0..3', warning: '4..4', info: '5..6' };

function toLevel(priority: string | undefined): LogLevel {
	const value = Number(priority ?? 6);
	return value <= 3 ? 'error' : value === 4 ? 'warning' : value === 7 ? 'debug' : 'info';
}

// journald gives MESSAGE as an array of bytes when it isn't valid UTF-8.
function toText(message: JournalRecord['MESSAGE']): string {
	if (Array.isArray(message)) {
		return Buffer.from(message).toString('utf8');
	}
	return message ?? '';
}

export function toEntry(record: JournalRecord): LogEntry {
	const unit = record._SYSTEMD_UNIT?.replace(/\.service$/, '');
	return {
		cursor: record.__CURSOR,
		time: new Date(Number(record.__REALTIME_TIMESTAMP) / 1000).toISOString(),
		level: toLevel(record.PRIORITY),
		source: record._TRANSPORT === 'kernel' ? 'kernel' : record.SYSLOG_IDENTIFIER ?? unit ?? record._COMM ?? '?',
		message: toText(record.MESSAGE),
	};
}

// The search box is plain text; journalctl --grep takes a PCRE2 pattern.
export function escapeRegex(text: string): string {
	return text.replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&');
}

// Filters as journalctl arguments. A source matches its systemd unit or its syslog identifier
// ("nginx" → _SYSTEMD_UNIT=nginx.service or SYSLOG_IDENTIFIER=nginx); "kernel" means kernel messages.
export function filterArgs(query: Pick<LogsQuery, 'source' | 'level' | 'q'>): string[] {
	const args: string[] = [];
	if (query.level !== 'all') {
		args.push(`--priority=${priorities[query.level]}`);
	}
	if (query.q.trim() !== '') {
		args.push(`--grep=${escapeRegex(query.q.trim())}`, '--case-sensitive=false');
	}
	if (query.source === 'kernel') {
		args.push('--dmesg');
	} else if (query.source !== '') {
		const unit = query.source.includes('.') ? query.source : `${query.source}.service`;
		args.push(`_SYSTEMD_UNIT=${unit}`, '+', `SYSLOG_IDENTIFIER=${query.source}`);
	}
	return args;
}

export function periodArg(period: LogsQuery['period']): string {
	return `--since=${periods[period]}`;
}
