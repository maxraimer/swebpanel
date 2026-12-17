import { QueryClient } from '@tanstack/react-query';
import { ApiError } from './ApiError';

const maxRetries = 2;

function shouldRetry(failureCount: number, error: Error): boolean {
	if (error instanceof ApiError && error.statusCode < 500) return false;

	return failureCount < maxRetries;
}

export const queryClient = new QueryClient({
	defaultOptions: { queries: { retry: shouldRetry } },
});
