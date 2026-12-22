import { HttpResponse } from 'msw';
import type { ApiErrorBody, ApiErrorCode } from 'swebpanel-shared';

// An error answer in the panel's error format (packages/shared/src/api-error.ts).
export function apiError(statusCode: number, code: ApiErrorCode, message: string, details?: Record<string, string>) {
	const body: ApiErrorBody = { statusCode, code, message, details };
	return HttpResponse.json(body, { status: statusCode });
}
