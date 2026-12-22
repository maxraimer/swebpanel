// Errors of the API client besides ApiError. Their messages are written for the user:
// ErrorState and notifications show them as they are.

// No answer at all: the server is down, the network is lost or the request timed out.
export class NetworkError extends Error {
	constructor(cause: unknown) {
		const isTimeout = cause instanceof DOMException && cause.name === 'TimeoutError';
		super(isTimeout ? 'Сервер не відповів вчасно' : 'Немає з\'єднання з сервером', { cause });
		this.name = 'NetworkError';
	}
}

// The server answered 2xx, but the data does not match the shared schema (or is not JSON).
// Retrying will not help, so queries do not retry it.
export class InvalidResponseError extends Error {
	constructor(cause: unknown) {
		super('Сервер повернув дані в неочікуваному форматі', { cause });
		this.name = 'InvalidResponseError';
	}
}
