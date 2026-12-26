import { Injectable } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ApiException, forbidden, unauthenticated } from '../common/api-exception.js';
import { SettingsStore } from '../settings/settings.store.js';
import { ELEVATED, PENDING, PUBLIC } from './decorators.js';
import type { AuthedRequest, DescribeAction } from './decorators.js';
import { isIpAllowed } from './ip-allowlist.js';
import { SessionsRepository } from './sessions.repository.js';

export const sessionCookie = 'swebpanel_sid';

export function readCookie(header: string | undefined, name: string): string | null {
	for (const part of header?.split(';') ?? []) {
		const [key, ...value] = part.trim().split('=');
		if (key === name) {
			return decodeURIComponent(value.join('='));
		}
	}
	return null;
}

// Global guard: every route needs an active session unless marked @Public() or @AllowPending();
// routes marked @Elevated() also need a fresh TOTP confirmation.
@Injectable()
export class AuthGuard implements CanActivate {
	constructor(
		private readonly reflector: Reflector,
		private readonly sessions: SessionsRepository,
		private readonly settings: SettingsStore,
	) {}

	canActivate(context: ExecutionContext): boolean {
		if (context.getType() !== 'http') {
			return true;
		}
		const request = context.switchToHttp().getRequest<AuthedRequest>();
		const settings = this.settings.get();
		if (settings.ipAllowlistEnabled && !isIpAllowed(request.ip ?? '', settings.allowedIps)) {
			throw forbidden('Доступ до панелі з цієї IP-адреси заборонено');
		}

		const targets = [context.getHandler(), context.getClass()];
		if (this.reflector.getAllAndOverride<boolean>(PUBLIC, targets)) {
			return true;
		}

		const token = readCookie(request.headers.cookie, sessionCookie);
		const session = token === null ? null : this.sessions.findByToken(token);
		if (session === null) {
			throw unauthenticated('Сесія закінчилась, увійдіть знову');
		}
		if (session.state !== 'active' && !this.reflector.getAllAndOverride<boolean>(PENDING, targets)) {
			throw unauthenticated('Завершіть вхід кодом 2FA');
		}
		this.sessions.touch(session.id, settings.sessionMinutes * 60_000);
		request.session = session;

		const describe = this.reflector.getAllAndOverride<DescribeAction | undefined>(ELEVATED, targets);
		if (describe !== undefined) {
			const until = session.elevatedUntil === null ? 0 : new Date(session.elevatedUntil).getTime();
			if (until <= Date.now()) {
				throw new ApiException(403, 'ELEVATION_REQUIRED', describe(request));
			}
			// "Ask every time": one confirmation is good for one action.
			if (settings.elevationMinutes === 0) {
				this.sessions.update(session.id, { elevatedUntil: null });
			}
		}
		return true;
	}
}
