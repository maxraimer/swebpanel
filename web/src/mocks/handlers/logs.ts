import { delay, http, HttpResponse } from 'msw';
import type { LogEntry, LogLevel, LogsPage } from 'swebpanel-shared';
import { requireSession } from './auth';

const samples: [LogLevel, string, string][] = [
	['info', 'nginx', '10.0.0.12 - "GET /api/health HTTP/1.1" 200 15'],
	['info', 'sshd', 'Accepted publickey for deploy from 10.0.0.12 port 51422 ssh2: ED25519'],
	['debug', 'example-api', 'Connecting to postgres at 127.0.0.1:5432'],
	['error', 'example-api', 'Error: connect ECONNREFUSED 127.0.0.1:5433'],
	['error', 'systemd', 'example-api.service: Main process exited, code=exited, status=1/FAILURE'],
	['warning', 'systemd', 'example-api.service: Failed with result \'exit-code\'.'],
	['warning', 'fail2ban', '[sshd] Found 185.220.101.47'],
	['warning', 'fail2ban', '[sshd] Ban 185.220.101.47'],
	['info', 'CRON', '(root) CMD (/usr/local/bin/backup.sh --incremental)'],
	['info', 'nginx', '10.0.0.12 - "POST /api/projects HTTP/1.1" 201 412'],
	['warning', 'kernel', 'EXT4-fs (sda1): disk usage above 75%'],
	['info', 'nginx', '10.0.0.12 - "GET / HTTP/1.1" 200 5320'],
	['debug', 'redis', 'DB 0: 1204 keys (312 volatile) in 2048 slots HT.'],
	['error', 'nginx', 'connect() failed (111: Connection refused) while connecting to upstream, upstream: "http://127.0.0.1:4000/"'],
];

// 600 entries, one every 20 s back from now: enough for three pages.
const now = Date.now();
const journal: LogEntry[] = Array.from({ length: 600 }, (_, index) => {
	const [level, source, message] = samples[index % samples.length];
	return { cursor: `c${index}`, time: new Date(now - (600 - index) * 20_000).toISOString(), level, source, message };
});

const levelMatch: Record<string, LogLevel[]> = { all: ['error', 'warning', 'info', 'debug'], error: ['error'], warning: ['warning'], info: ['info'] };
const periodMs: Record<string, number> = { '15m': 15 * 60_000, 'hour': 3600_000, 'day': 86_400_000, 'week': 7 * 86_400_000 };

function matches(entry: LogEntry, params: URLSearchParams): boolean {
	const source = params.get('source') ?? '';
	const q = (params.get('q') ?? '').toLowerCase();
	return (source === '' || entry.source === source)
		&& levelMatch[params.get('level') ?? 'all'].includes(entry.level)
		&& (q === '' || entry.message.toLowerCase().includes(q));
}

let liveIndex = 0;

export const logsHandlers = [
	http.get('/api/logs', async ({ request }) => {
		await delay(400);
		const params = new URL(request.url).searchParams;
		const since = Date.now() - periodMs[params.get('period') ?? 'hour'];
		const before = params.get('before') ?? '';
		let list = journal.filter((entry) => Date.parse(entry.time) >= since && matches(entry, params));
		if (before !== '') {
			list = list.slice(0, list.findIndex((entry) => entry.cursor === before));
		}
		const entries = list.slice(-200);
		const page: LogsPage = { entries, olderCursor: list.length > 200 ? entries[0].cursor : null };
		return requireSession() ?? HttpResponse.json(page);
	}),

	http.get('/api/logs/sources', () => requireSession() ?? HttpResponse.json(['CRON', 'example-api', 'fail2ban', 'kernel', 'nginx', 'redis', 'sshd', 'systemd'])),

	http.get('/api/logs/export', ({ request }) => {
		const params = new URL(request.url).searchParams;
		const text = journal.filter((entry) => matches(entry, params)).map((entry) => `${entry.time} ${entry.source}: ${entry.message}`).join('\n');
		return new HttpResponse(text, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Disposition': 'attachment; filename="journal.log"' } });
	}),

	// A new entry every 3 seconds while the page listens; the timer stops when the page closes the stream.
	http.get('/api/logs/stream', ({ request }) => {
		const params = new URL(request.url).searchParams;
		const encoder = new TextEncoder();
		let timer: ReturnType<typeof setInterval> | undefined;
		const body = new ReadableStream<Uint8Array>({
			start(controller) {
				timer = setInterval(() => {
					const [level, source, message] = samples[liveIndex % samples.length];
					const entry: LogEntry = { cursor: `live${liveIndex++}`, time: new Date().toISOString(), level, source, message };
					if (matches(entry, params)) {
						controller.enqueue(encoder.encode(`event: entry\ndata: ${JSON.stringify(entry)}\n\n`));
					}
				}, 3000);
			},
			cancel() {
				clearInterval(timer);
			},
		});
		return requireSession() ?? new HttpResponse(body, { headers: { 'Content-Type': 'text/event-stream' } });
	}),
];
