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
		// A Blob (an upload) goes as is and may take as long as it needs.
		const isRaw = body instanceof Blob;
		return await fetch(`/api${path}`, {
			method,
			headers: body === undefined ? undefined : { 'Content-Type': isRaw ? 'application/octet-stream' : 'application/json' },
			body: body === undefined ? undefined : isRaw ? body : JSON.stringify(body),
			signal: isRaw ? undefined : AbortSignal.timeout(timeoutMs),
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
	// The sign-in page says why the user is there.
	sessionStorage.setItem('session-expired', '1');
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

async function parse<T>(method: string, path: string, response: Response, schema: Schema<T>): Promise<T> {
	try {
		return schema.parse(await response.json());
	} catch (error) {
		console.error(`${method} /api${path}: the answer does not match the schema`, error);
		throw new InvalidResponseError(error);
	}
}

export async function apiGet<T>(path: string, schema: Schema<T>): Promise<T> {
	return parse('GET', path, await request('GET', path), schema);
}

type Method = 'POST' | 'PUT' | 'PATCH' | 'DELETE';

// An action. Without a schema the answer body is ignored (204 No Content).
export function apiSend(method: Method, path: string, body?: unknown): Promise<void>;
export function apiSend<T>(method: Method, path: string, body: unknown, schema: Schema<T>): Promise<T>;
export async function apiSend<T>(method: Method, path: string, body?: unknown, schema?: Schema<T>): Promise<T | void> {
	const response = await request(method, path, body);
	if (schema !== undefined) {
		return parse(method, path, response, schema);
	}
}

export function apiPost(path: string, body?: unknown): Promise<void>;
export function apiPost<T>(path: string, body: unknown, schema: Schema<T>): Promise<T>;
export function apiPost<T>(path: string, body?: unknown, schema?: Schema<T>): Promise<T | void> {
	return schema === undefined ? apiSend('POST', path, body) : apiSend('POST', path, body, schema);
}

export function apiPut(path: string, body: unknown) {
	return apiSend('PUT', path, body);
}

// The file is the request body (PUT); 2FA is asked for like for any other request.
export function apiUpload(path: string, file: Blob) {
	return apiSend('PUT', path, file);
}

export function apiPatch(path: string, body: unknown) {
	return apiSend('PATCH', path, body);
}

export function apiDelete(path: string, body?: unknown) {
	return apiSend('DELETE', path, body);
}
