import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { dashboardSchema, updatesSchema } from 'swebpanel-shared';
import { apiGet, apiPost } from './client';
import { queryKeys } from './keys';

export function useDashboard() {
	return useQuery({ queryKey: queryKeys.dashboard, queryFn: () => apiGet('/dashboard', dashboardSchema), refetchInterval: 5000 });
}

// Polled faster while an upgrade runs.
export function useUpdates() {
	return useQuery({
		queryKey: queryKeys.updates,
		queryFn: () => apiGet('/updates', updatesSchema),
		refetchInterval: (query) => (query.state.data?.job?.state === 'running' ? 3000 : 60_000),
	});
}

export function useApplyUpdates() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: () => apiPost('/updates/apply'),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.updates }),
	});
}

export function useCheckUpdates() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: () => apiPost('/updates/check'),
		onSuccess: () => Promise.all([
			queryClient.invalidateQueries({ queryKey: queryKeys.updates }),
			queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
		]),
	});
}
