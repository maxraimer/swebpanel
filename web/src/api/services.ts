import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { serviceSchema } from 'swebpanel-shared';
import type { Service, ServiceAction, UpdateServiceRequest } from 'swebpanel-shared';
import { apiGet, apiPatch, apiPost } from './client';
import { queryKeys } from './keys';

export function getServices() {
	return apiGet('/services', serviceSchema.array());
}

export function runServiceAction(name: string, action: ServiceAction) {
	return apiPost(`/services/${encodeURIComponent(name)}/${action}`);
}

export function setServiceEnabled(name: string, isEnabled: boolean) {
	const body: UpdateServiceRequest = { isEnabled };
	return apiPatch(`/services/${encodeURIComponent(name)}`, body);
}

// Refreshed every 10 s while the page is open: services start and fail on their own.
export function useServices() {
	return useQuery({
		queryKey: queryKeys.services,
		queryFn: getServices,
		refetchInterval: 10_000,
	});
}

// Errors are shown by the global handler (see queryClient.ts); the page only reports success.
export function useServiceAction() {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: ({ name, action }: { name: string; action: ServiceAction }) => runServiceAction(name, action),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.services }),
	});
}

// The switch moves at once and goes back if the server refuses (optimistic update).
export function useSetServiceEnabled() {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: ({ name, isEnabled }: { name: string; isEnabled: boolean }) => setServiceEnabled(name, isEnabled),
		onMutate: async ({ name, isEnabled }) => {
			await queryClient.cancelQueries({ queryKey: queryKeys.services });
			const previous = queryClient.getQueryData<Service[]>(queryKeys.services);
			queryClient.setQueryData<Service[]>(queryKeys.services, (services) =>
				services?.map((service) => (service.name === name ? { ...service, isEnabled } : service)));
			return { previous };
		},
		onError: (_error, _variables, context) => {
			queryClient.setQueryData(queryKeys.services, context?.previous);
		},
		onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.services }),
	});
}
