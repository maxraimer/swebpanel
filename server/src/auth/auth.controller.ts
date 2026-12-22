import { Body, Controller, Delete, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { elevateRequestSchema, loginRequestSchema, totpRequestSchema } from 'swebpanel-shared';
import type { CurrentUser, ElevateRequest, LoginRequest, LoginResponse, TotpRequest, TotpSetupResponse } from 'swebpanel-shared';
import { unauthenticated } from '../common/api-exception.js';
import { ZodPipe } from '../common/zod.js';
import type { Env } from '../config/env.js';
import { sessionCookie } from './auth.guard.js';
import { AuthService } from './auth.service.js';
import type { Client } from './auth.service.js';
import { AllowPending, CurrentSession, Elevated, Public } from './decorators.js';
import type { Session } from './sessions.repository.js';

@Controller('auth')
export class AuthController {
	constructor(private readonly auth: AuthService, private readonly config: ConfigService<Env, true>) {}

	@Public()
	@Post('login')
	@HttpCode(200)
	async login(@Body(new ZodPipe(loginRequestSchema)) body: LoginRequest, @Req() request: Request, @Res({ passthrough: true }) response: Response): Promise<LoginResponse> {
		const result = await this.auth.login(body.login, body.password, this.client(request));
		this.setCookie(response, result.token);
		return result.response;
	}

	@AllowPending()
	@Post('totp/setup')
	@HttpCode(200)
	setup(@CurrentSession() session: Session): TotpSetupResponse {
		if (session.state !== 'totp-setup') {
			throw unauthenticated('2FA вже налаштовано');
		}
		return this.auth.startTotpSetup(session);
	}

	@AllowPending()
	@Post('totp')
	@HttpCode(204)
	totp(@CurrentSession() session: Session, @Body(new ZodPipe(totpRequestSchema)) body: TotpRequest, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
		if (session.state === 'active') {
			return;
		}
		const token = this.auth.completeLogin(session, body.code, this.client(request));
		this.setCookie(response, token);
	}

	@Elevated('Підключити інший пристрій для 2FA')
	@Post('totp/replace')
	@HttpCode(200)
	replace(@CurrentSession() session: Session): TotpSetupResponse {
		return this.auth.startTotpSetup(session);
	}

	@Post('totp/replace/confirm')
	@HttpCode(204)
	confirmReplace(@CurrentSession() session: Session, @Body(new ZodPipe(elevateRequestSchema)) body: ElevateRequest) {
		this.auth.confirmTotpReplace(session, body.code);
	}

	@Elevated('Створити нові резервні коди')
	@Post('recovery-codes')
	@HttpCode(200)
	recoveryCodes(@CurrentSession() session: Session): { recoveryCodes: string[] } {
		return { recoveryCodes: this.auth.regenerateRecoveryCodes(session) };
	}

	@Get('me')
	me(@CurrentSession() session: Session): Promise<CurrentUser> {
		return this.auth.me(session);
	}

	@Post('elevate')
	@HttpCode(204)
	elevate(@CurrentSession() session: Session, @Body(new ZodPipe(elevateRequestSchema)) body: ElevateRequest) {
		this.auth.elevate(session, body.code);
	}

	@Delete('elevate')
	@HttpCode(204)
	dropElevation(@CurrentSession() session: Session) {
		this.auth.dropElevation(session);
	}

	@AllowPending()
	@Post('logout')
	@HttpCode(204)
	logout(@CurrentSession() session: Session, @Res({ passthrough: true }) response: Response) {
		this.auth.logout(session);
		response.clearCookie(sessionCookie, { path: '/api' });
	}

	private client(request: Request): Client {
		return { ip: request.ip ?? '', userAgent: request.headers['user-agent'] ?? '' };
	}

	// HttpOnly: JavaScript never sees the token. SameSite=Strict: other sites can't send it.
	// No Max-Age: the server decides when the session ends (sliding, from Settings).
	private setCookie(response: Response, token: string) {
		response.cookie(sessionCookie, token, {
			httpOnly: true,
			sameSite: 'strict',
			secure: this.config.get('COOKIE_SECURE', { infer: true }),
			path: '/api',
		});
	}
}
