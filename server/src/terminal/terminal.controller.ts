import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { terminalTicketRequestSchema } from 'swebpanel-shared';
import type { TerminalTicketRequest, TerminalUsers } from 'swebpanel-shared';
import { bodyField, CurrentSession, Elevated } from '../auth/decorators.js';
import type { Session } from '../auth/sessions.repository.js';
import { ZodPipe } from '../common/zod.js';
import { TerminalAccess } from './terminal-access.service.js';

@Controller('terminal')
export class TerminalController {
	constructor(private readonly access: TerminalAccess) {}

	@Get('users')
	users(@CurrentSession() session: Session): Promise<TerminalUsers> {
		return this.access.users(session.login);
	}

	@Elevated((request) => `Відкрити термінал від імені ${bodyField(request, 'as')}`)
	@Post('ticket')
	@HttpCode(200)
	async ticket(@CurrentSession() session: Session, @Body(new ZodPipe(terminalTicketRequestSchema)) body: TerminalTicketRequest) {
		return { ticket: await this.access.issue(session.id, session.login, body.as) };
	}
}
