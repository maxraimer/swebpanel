import { HttpException } from '@nestjs/common';
import type { ApiErrorBody, ApiErrorCode } from 'swebpanel-shared';

// An error that goes to the client as is, in the shared error format.
export class ApiException extends HttpException {
	constructor(statusCode: number, code: ApiErrorCode, message: string, details?: Record<string, string>) {
		const body: ApiErrorBody = { statusCode, code, message, details };
		super(body, statusCode);
	}
}

export const notFound = (message: string) => new ApiException(404, 'NOT_FOUND', message);
export const conflict = (message: string) => new ApiException(409, 'CONFLICT', message);
export const forbidden = (message = 'Недостатньо прав') => new ApiException(403, 'FORBIDDEN', message);
export const unauthenticated = (message = 'Потрібно увійти') => new ApiException(401, 'UNAUTHENTICATED', message);
export const validationFailed = (message: string, details?: Record<string, string>) =>
	new ApiException(422, 'VALIDATION_FAILED', message, details);
