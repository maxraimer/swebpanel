import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { currentUserSchema, loginResponseSchema, totpSetupResponseSchema } from 'swebpanel-shared';
import type { ElevateRequest, LoginRequest, TotpRequest } from 'swebpanel-shared';
import { z } from 'zod';
import { apiDelete, apiGet, apiPost } from './client';
import { queryKeys } from './keys';

export function login(body: LoginRequest) {
	return apiPost('/auth/login', body, loginResponseSchema);
}

export function startTotpSetup() {
	return apiPost('/auth/totp/setup', undefined, totpSetupResponseSchema);
}

export function sendTotp(code: string) {
	const body: TotpRequest = { code };
	return apiPost('/auth/totp', body);
}

// Confirms privileged actions with a TOTP code. A wrong code is a 422 with details.code.
export function elevate(code: string) {
	const body: ElevateRequest = { code };
	return apiPost('/auth/elevate', body);
}

export function replaceTotp() {
	return apiPost('/auth/totp/replace', undefined, totpSetupResponseSchema);
}

export function confirmTotpReplace(code: string) {
	const body: ElevateRequest = { code };
	return apiPost('/auth/totp/replace/confirm', body);
}

export function regenerateRecoveryCodes() {
	return apiPost('/auth/recovery-codes', undefined, z.object({ recoveryCodes: z.array(z.string()) }));
}

export function getCurrentUser() {
	return apiGet('/auth/me', currentUserSchema);
}

// Who is signed in, and until when privileged actions are confirmed.
// Without a session the client sends the browser to /login, so pages can rely on it.
export function useCurrentUser() {
	return useQuery({
		queryKey: queryKeys.me,
		queryFn: getCurrentUser,
		staleTime: 60_000,
	});
}

export function useDropElevation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: () => apiDelete('/auth/elevate'),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.me }),
	});
}

// Ends the session and forgets every cached answer: the next user must not see them.
export function useLogout() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: () => apiPost('/auth/logout'),
		onSettled: () => {
			queryClient.clear();
			window.location.assign('/login');
		},
	});
}
