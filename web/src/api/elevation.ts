// Bridge between the API client (plain functions) and the TOTP dialog (React):
// ElevationProvider registers the handler that opens the dialog, the client calls requestElevation().
type ElevationHandler = (action: string) => Promise<boolean>;

let handler: ElevationHandler | null = null;
let pending: Promise<boolean> | null = null;

export function setElevationHandler(next: ElevationHandler | null) {
	handler = next;
}

// Asks the user for a TOTP code. Resolves with true once the server accepted the code,
// false if the dialog was closed. Requests that need it at the same time share one dialog.
export function requestElevation(action: string): Promise<boolean> {
	if (!handler) {
		return Promise.resolve(false);
	}
	pending ??= handler(action).finally(() => {
		pending = null;
	});
	return pending;
}
