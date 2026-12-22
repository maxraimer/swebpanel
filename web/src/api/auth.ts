import type { ElevateRequest } from 'swebpanel-shared';
import { apiPost } from './client';

// Confirms privileged actions with a TOTP code. A wrong code is a 422 with details.code.
export function elevate(code: string) {
	const body: ElevateRequest = { code };
	return apiPost('/auth/elevate', body);
}
