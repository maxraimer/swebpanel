import { MutationCache, QueryClient } from '@tanstack/react-query';
import type { NotificationInput } from '../components/notifications/context';
import { ApiError } from './ApiError';
import { InvalidResponseError } from './errors';

const maxRetries = 2;

// Queries only: actions (mutations) are never retried, a restart must not run twice.
function shouldRetry(failureCount: number, error: Error): boolean {
	// The answer will not change on a retry.
	if (error instanceof ApiError && (error.statusCode < 500 || error.code === 'ROOT_REQUIRED')) return false;
	if (error instanceof InvalidResponseError) return false;

	return failureCount < maxRetries;
}

// Every failed action is reported here, so pages only handle success.
function notifyError(notify: (notification: NotificationInput) => void, error: Error) {
	if (error instanceof ApiError) {
		// The TOTP dialog was closed, or the browser is going to the sign-in page: nothing to report.
		if (error.code === 'ELEVATION_REQUIRED' || error.code === 'UNAUTHENTICATED') {
			return;
		}
		if (error.code === 'ROOT_REQUIRED') {
			notify({ type: 'error', title: 'Потрібні права root', message: error.message });
			return;
		}
		if (error.code === 'FORBIDDEN') {
			notify({ type: 'error', title: 'Недостатньо прав', message: error.message });
			return;
		}
	}
	notify({ type: 'error', title: 'Не вдалося виконати дію', message: error.message });
}

export function createQueryClient(notify: (notification: NotificationInput) => void) {
	return new QueryClient({
		defaultOptions: { queries: { retry: shouldRetry } },
		mutationCache: new MutationCache({
			// Forms set meta.silent: they show the error under their fields instead.
			onError: (error, _variables, _context, mutation) => {
				if (mutation.meta?.silent !== true) {
					notifyError(notify, error);
				}
			},
		}),
	});
}
