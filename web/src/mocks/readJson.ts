// A request body as JSON, or null when it isn't JSON (the handler then answers 422).
export async function readJson(request: Request): Promise<unknown> {
	return request.json().catch(() => null);
}
