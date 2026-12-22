import { Controller, Get, Header, Query, Res, Sse } from '@nestjs/common';
import type { MessageEvent } from '@nestjs/common';
import type { Response } from 'express';
import { logsQuerySchema } from 'swebpanel-shared';
import type { LogsPage, LogsQuery } from 'swebpanel-shared';
import { interval, map, merge, Observable, takeWhile } from 'rxjs';
import { CurrentSession } from '../auth/decorators.js';
import type { Session } from '../auth/sessions.repository.js';
import { SessionsRepository } from '../auth/sessions.repository.js';
import { ZodPipe } from '../common/zod.js';
import { LogsService } from './logs.service.js';

@Controller('logs')
export class LogsController {
	constructor(private readonly logs: LogsService, private readonly sessions: SessionsRepository) {}

	@Get()
	page(@Query(new ZodPipe(logsQuerySchema)) query: LogsQuery): Promise<LogsPage> {
		return this.logs.page(query);
	}

	@Get('sources')
	sources(): Promise<string[]> {
		return this.logs.sources();
	}

	@Get('export')
	@Header('Content-Type', 'text/plain; charset=utf-8')
	async export(@Query(new ZodPipe(logsQuerySchema)) query: LogsQuery, @Res({ passthrough: true }) response: Response): Promise<string> {
		const name = `journal-${query.source || 'all'}-${new Date().toISOString().slice(0, 19).replaceAll(':', '-')}.log`;
		response.setHeader('Content-Disposition', `attachment; filename="${name}"`);
		return this.logs.export(query);
	}

	// Server-Sent Events: one "entry" event per new journal line, plus a comment every 20 s
	// so proxies keep the connection. The stream ends when the session does (sign-out, expiry).
	@Sse('stream')
	stream(@Query(new ZodPipe(logsQuerySchema)) query: LogsQuery, @CurrentSession() session: Session): Observable<MessageEvent> {
		const entries = this.logs.follow(query).pipe(map((entry): MessageEvent => ({ type: 'entry', data: entry })));
		const heartbeat = interval(20_000).pipe(map((): MessageEvent => ({ type: 'ping', data: '' })));
		return merge(entries, heartbeat).pipe(takeWhile(() => this.sessions.exists(session.id)));
	}
}
