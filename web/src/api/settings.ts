import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { settingsInfoSchema } from 'swebpanel-shared';
import type { Settings } from 'swebpanel-shared';
import { z } from 'zod';
import { apiGet, apiPost, apiPut } from './client';
import { queryKeys } from './keys';

export function useSettings() {
	return useQuery({ queryKey: queryKeys.settings, queryFn: () => apiGet('/settings', settingsInfoSchema) });
}

export function useSaveSettings() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (settings: Settings) => apiPut('/settings', settings),
		// The session length, code window and server name are also in "me".
		onSuccess: () => Promise.all([
			queryClient.invalidateQueries({ queryKey: queryKeys.settings }),
			queryClient.invalidateQueries({ queryKey: queryKeys.me }),
		]),
		meta: { silent: true },
	});
}

export function useTestNotification() {
	return useMutation({ mutationFn: (settings: Settings) => apiPost('/settings/test-notification', settings, z.object({ channels: z.array(z.string()) })) });
}
