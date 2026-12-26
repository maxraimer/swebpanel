import type { IncomingMessage, Server } from 'node:http';
import type { Duplex, Writable } from 'node:stream';
import { Injectable, Logger } from '@nestjs/common';
import type { OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { WebSocketServer } from 'ws';
import type { WebSocket } from 'ws';
import { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { readCookie, sessionCookie } from '../auth/auth.guard.js';
import { forwardedIp, isIpAllowed } from '../auth/ip-allowlist.js';
import { SessionsRepository } from '../auth/sessions.repository.js';
import { SettingsStore } from '../settings/settings.store.js';
import { CommandRunner } from '../system/command-runner.js';
import { ptyScript } from './pty-script.js';
import { TerminalAccess } from './terminal-access.service.js';

export const terminalPath = '/api/terminal';

const messageSchema = z.discriminatedUnion('type', [
	z.object({ type: z.literal('input'), data: z.string().max(65_536) }),
	z.object({ type: z.literal('resize'), cols: z.int().min(2).max(500), rows: z.int().min(2).max(300) }),
]);

const size = z.coerce.number().int().min(2).max(500);
const querySchema = z.object({
	cols: size.default(120),
	rows: size.default(32),
	// Where the shell starts (the file manager's "open terminal here"); home when missing or wrong.
	cwd: z.string().startsWith('/').max(4096).refine((value) => !value.includes('\0')).default('~'),
	// From POST /api/terminal/ticket: a shell as another account.
	ticket: z.string().max(64).optional(),
});

function parseJson(text: string): unknown {
	try {
		return JSON.parse(text) as unknown;
	} catch {
		return null;
	}
}

function reject(socket: Duplex, status: number, text: string) {
	socket.end(`HTTP/1.1 ${status} ${text}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
}

// A shell in the browser over a WebSocket (xterm.js on the page). The shell belongs to the
// signed-in panel user: what they can do there is what their Linux account can do, sudo included.
@Injectable()
export class TerminalGateway implements OnApplicationBootstrap, OnModuleDestroy {
	private readonly logger = new Logger(TerminalGateway.name);
	private readonly server = new WebSocketServer({ noServer: true, maxPayload: 128 * 1024 });

	constructor(
		private readonly adapterHost: HttpAdapterHost,
		private readonly sessions: SessionsRepository,
		private readonly settings: SettingsStore,
		private readonly runner: CommandRunner,
		private readonly audit: AuditService,
		private readonly access: TerminalAccess,
	) {}

	onApplicationBootstrap() {
		const httpServer = this.adapterHost.httpAdapter.getHttpServer() as Server;
		httpServer.on('upgrade', (request: IncomingMessage, socket: Duplex, head: Buffer) => {
			const url = new URL(request.url ?? '/', 'http://panel');
			if (url.pathname !== terminalPath) {
				return;
			}
			// Browsers send cookies with cross-site WebSocket requests: only the panel's own pages may connect.
			const origin = request.headers.origin;
			if (origin === undefined || new URL(origin).host !== request.headers.host) {
				reject(socket, 403, 'Forbidden');
				return;
			}
			const settings = this.settings.get();
			if (settings.ipAllowlistEnabled && !isIpAllowed(forwardedIp(request.socket.remoteAddress ?? '', request.headers['x-forwarded-for']), settings.allowedIps)) {
				reject(socket, 403, 'Forbidden');
				return;
			}
			const token = readCookie(request.headers.cookie, sessionCookie);
			const session = token === null ? null : this.sessions.findByToken(token);
			const query = querySchema.safeParse(Object.fromEntries(url.searchParams));
			if (session?.state !== 'active' || !query.success) {
				reject(socket, session?.state === 'active' ? 400 : 401, session?.state === 'active' ? 'Bad Request' : 'Unauthorized');
				return;
			}
			let login = session.login;
			if (query.data.ticket !== undefined) {
				const as = this.access.redeem(query.data.ticket, session.id);
				if (as === null) {
					reject(socket, 403, 'Forbidden');
					return;
				}
				login = as;
			}
			this.server.handleUpgrade(request, socket, head, (ws) => this.open(ws, session.id, session.login, login, query.data));
		});
	}

	onModuleDestroy() {
		for (const client of this.server.clients) {
			client.close(1001, 'Панель зупиняється');
		}
		this.server.close();
	}

	private open(ws: WebSocket, sessionId: string, panelUser: string, login: string, query: z.infer<typeof querySchema>) {
		const child = this.runner.spawnInteractive('python3', ['-I', '-c', ptyScript, login, String(query.cols), String(query.rows), query.cwd]);
		const control = child.stdio[3] as Writable;
		this.audit.record(panelUser, login === panelUser ? 'Відкрив термінал' : `Відкрив термінал від імені ${login}`, true, `terminal:${login}:${query.cwd}`);

		const send = (chunk: Buffer) => {
			if (ws.readyState === ws.OPEN) {
				ws.send(chunk);
			}
		};
		child.stdout?.on('data', send);
		child.stderr?.on('data', send);
		child.on('close', () => ws.close(1000, 'Сесію завершено'));
		child.on('error', (error) => {
			this.logger.warn(`Термінал ${login}: ${error.message}`);
			ws.close(1011, 'Не вдалося запустити оболонку');
		});

		ws.on('message', (raw: Buffer, isBinary) => {
			if (isBinary) {
				return;
			}
			const parsed = messageSchema.safeParse(parseJson(raw.toString('utf8')));
			if (!parsed.success) {
				return;
			}
			if (parsed.data.type === 'input') {
				child.stdin?.write(parsed.data.data);
			} else {
				control.write(`${JSON.stringify({ cols: parsed.data.cols, rows: parsed.data.rows })}\n`);
			}
		});

		// Signing out (or the session running out) ends the shell too.
		const watch = setInterval(() => {
			if (!this.sessions.exists(sessionId)) {
				ws.close(4001, 'Сесія закінчилась');
			}
		}, 15_000);
		ws.on('close', () => {
			clearInterval(watch);
			child.stdin?.end();
			child.kill('SIGTERM');
		});
	}
}
