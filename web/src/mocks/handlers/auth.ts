import { delay, http, HttpResponse } from 'msw';
import { elevateRequestSchema } from 'swebpanel-shared';
import { apiError } from '../apiError';

const elevationMinutes = 15;

// Lives until the page is reloaded, like the rest of the mocked state.
let elevatedUntil = 0;

// Privileged handlers call this first, like the real server: without a recently confirmed
// TOTP code they answer 403 ELEVATION_REQUIRED, and the message tells the dialog what is confirmed.
export function requireElevation(action: string) {
	return Date.now() < elevatedUntil ? null : apiError(403, 'ELEVATION_REQUIRED', action);
}

export const authHandlers = [
	http.post('/api/auth/elevate', async ({ request }) => {
		await delay(500);

		const body = elevateRequestSchema.safeParse(await request.json().catch(() => null));
		if (!body.success) {
			return apiError(422, 'VALIDATION_FAILED', 'Код має складатися з 6 цифр', { code: 'Код має складатися з 6 цифр' });
		}
		// "000000" plays a wrong code, any other code is accepted.
		if (body.data.code === '000000') {
			return apiError(422, 'VALIDATION_FAILED', 'Невірний код', { code: 'Невірний код. Спробуйте ще раз' });
		}

		elevatedUntil = Date.now() + elevationMinutes * 60_000;
		return new HttpResponse(null, { status: 204 });
	}),
];
