import { toApiError } from './ApiError';

const timeoutMs = 15_000;

interface Schema<T> {
	parse: (data: unknown) => T;
}

export async function apiGet<T>(path: string, schema: Schema<T>): Promise<T> {
	const response = await fetch(`/api${path}`, { signal: AbortSignal.timeout(timeoutMs) });

	if (!response.ok) {
		throw await toApiError(response);
	}

	return schema.parse(await response.json());
}
