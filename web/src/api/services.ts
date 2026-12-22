import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { serviceSchema } from 'swebpanel-shared';
import { apiGet, apiPost } from './client';
import { queryKeys } from './keys';

export function getServices() {
	return apiGet('/services', serviceSchema.array());
}

export function restartService(name: string) {
	return apiPost(`/services/${encodeURIComponent(name)}/restart`);
}

export function useServices() {
	return useQuery({
		queryKey: queryKeys.services,
		queryFn: getServices,
	});
}

// Errors are shown by the global handler (see queryClient.ts); the page only reports success.
export function useRestartService() {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: restartService,
		onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.services }),
	});
}
