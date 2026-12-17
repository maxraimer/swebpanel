import type { ApiErrorBody, ApiErrorCode } from 'swebpanel-shared';
import { apiErrorSchema } from 'swebpanel-shared';

export class ApiError extends Error {
	readonly statusCode: number;
	readonly code: ApiErrorCode;
	readonly details?: Record<string, string>;

	constructor(body: ApiErrorBody) {
		super(body.message);
		this.name = 'ApiError';
		this.statusCode = body.statusCode;
		this.code = body.code;
		this.details = body.details;
	}
}

export async function toApiError(response: Response): Promise<ApiError> {
	const body: unknown = await response.json().catch(() => null);
	const result = apiErrorSchema.safeParse(body);

	if (result.success) {
		return new ApiError(result.data);
	}

	return new ApiError({ statusCode: response.status, code: 'INTERNAL', message: `Сервер відповів помилкою ${response.status}` });
}
