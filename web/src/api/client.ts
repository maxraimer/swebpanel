import { ApiError, toApiError } from './ApiError';
import { requestElevation } from './elevation';
import { InvalidResponseError, NetworkError } from './errors';

const timeoutMs = 15_000;

// Any Zod schema fits: the client only needs its parse method.
interface Schema<T> {
	parse: (data: unknown) => T;
}

async function send(method: string, path: string, body?: unknown): Promise<Response> {
	try {
		return await fetch(`/api${path}`, {
			method,
			headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
			body: body === undefined ? undefined : JSON.stringify(body),
			signal: AbortSignal.timeout(timeoutMs),
		});
	} catch (error) {
		// fetch rejects only when there is no answer at all.
		throw new NetworkError(error);
	}
}

function goToSignIn() {
	if (window.location.pathname === '/login') {
		return;
	}
	const next = window.location.pathname + window.location.search;
	window.location.assign(`/login?next=${encodeURIComponent(next)}`);
}

// Sends the request once and turns any non-2xx answer into an ApiError.
async function sendChecked(method: string, path: string, body?: unknown): Promise<Response> {
	const response = await send(method, path, body);
	if (response.ok) {
		return response;
	}

	const error = await toApiError(response);
	if (error.code === 'UNAUTHENTICATED') {
		goToSignIn();
	}
	throw error;
}

// Pages never deal with 2FA themselves: on 403 ELEVATION_REQUIRED the client asks for a TOTP code
// and sends the same request once more. The server's message says what is being confirmed.
// If the dialog is closed, the original error goes to the caller (and is not shown as a failure).
async function request(method: string, path: string, body?: unknown): Promise<Response> {
	try {
		return await sendChecked(method, path, body);
	} catch (error) {
		if (!(error instanceof ApiError) || error.code !== 'ELEVATION_REQUIRED') {
			throw error;
		}
		const isConfirmed = await requestElevation(error.message);
		if (!isConfirmed) {
			throw error;
		}
		return sendChecked(method, path, body);
	}
}

export async function apiGet<T>(path: string, schema: Schema<T>): Promise<T> {
	const response = await request('GET', path);
	try {
		return schema.parse(await response.json());
	} catch (error) {
		console.error(`GET /api${path}: the answer does not match the schema`, error);
		throw new InvalidResponseError(error);
	}
}

export async function apiPost(path: string, body?: unknown): Promise<void> {
	await request('POST', path, body);
}
