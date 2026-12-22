import { createParamDecorator, SetMetadata } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { Session } from './sessions.repository.js';

export const PUBLIC = 'swebpanel:public';
export const PENDING = 'swebpanel:pending';
export const ELEVATED = 'swebpanel:elevated';

export type AuthedRequest = Request & { session?: Session };

// No session needed (sign-in, health).
export const Public = () => SetMetadata(PUBLIC, true);

// Reachable while the session still waits for its TOTP code (sign-in steps).
export const AllowPending = () => SetMetadata(PENDING, true);

// Privileged action: needs a TOTP confirmation in the last few minutes, otherwise
// 403 ELEVATION_REQUIRED with the text the confirmation dialog shows ("Перезапустити сервіс nginx").
export type DescribeAction = (request: Request) => string;
export const Elevated = (describe: DescribeAction | string) =>
	SetMetadata(ELEVATED, typeof describe === 'string' ? () => describe : describe);

export const CurrentSession = createParamDecorator((_: unknown, context: ExecutionContext): Session => {
	const session = context.switchToHttp().getRequest<AuthedRequest>().session;
	if (!session) {
		throw new Error('CurrentSession used on a route without a session');
	}
	return session;
});

// Path parameter as a string (Express 5 gives arrays for wildcards).
export function param(request: Request, name: string): string {
	const value: unknown = request.params[name];
	if (Array.isArray(value)) {
		return value.join('/');
	}
	return typeof value === 'string' ? value : '';
}

// A string field of the raw body, for confirmation texts (the guard runs before validation).
export function bodyField(request: Request, name: string): string {
	const value: unknown = (request.body as Record<string, unknown> | undefined)?.[name];
	return typeof value === 'string' ? value : '';
}
