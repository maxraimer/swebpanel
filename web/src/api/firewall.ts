import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { bannedSchema, firewallStatusSchema, portsSchema } from 'swebpanel-shared';
import type { FirewallRuleRequest, FirewallStatus } from 'swebpanel-shared';
import { apiDelete, apiGet, apiPatch, apiPost, apiPut } from './client';
import { queryKeys } from './keys';

export function useFirewall() {
	return useQuery({ queryKey: queryKeys.firewall, queryFn: () => apiGet('/firewall/rules', firewallStatusSchema) });
}

export function usePorts() {
	return useQuery({ queryKey: queryKeys.ports, queryFn: () => apiGet('/firewall/ports', portsSchema), refetchInterval: 15_000 });
}

export function useBanned() {
	return useQuery({ queryKey: queryKeys.banned, queryFn: () => apiGet('/firewall/banned', bannedSchema), refetchInterval: 30_000 });
}

function useInvalidateFirewall() {
	const queryClient = useQueryClient();
	return () => Promise.all([
		queryClient.invalidateQueries({ queryKey: queryKeys.firewall }),
		queryClient.invalidateQueries({ queryKey: queryKeys.ports }),
	]);
}

export function useSaveRule() {
	const invalidate = useInvalidateFirewall();
	return useMutation({
		mutationFn: ({ id, body }: { id: string | null; body: FirewallRuleRequest }) => (id === null ? apiPost('/firewall/rules', body) : apiPut(`/firewall/rules/${id}`, body)),
		onSuccess: invalidate,
		meta: { silent: true },
	});
}

// The switch moves at once and goes back if the server refuses.
export function useSetRuleEnabled() {
	const queryClient = useQueryClient();
	const invalidate = useInvalidateFirewall();
	return useMutation({
		mutationFn: ({ id, isEnabled }: { id: string; isEnabled: boolean }) => apiPatch(`/firewall/rules/${id}`, { isEnabled }),
		onMutate: async ({ id, isEnabled }) => {
			await queryClient.cancelQueries({ queryKey: queryKeys.firewall });
			const previous = queryClient.getQueryData<FirewallStatus>(queryKeys.firewall);
			queryClient.setQueryData<FirewallStatus>(queryKeys.firewall, (status) => status && { ...status, rules: status.rules.map((rule) => (rule.id === id ? { ...rule, isEnabled } : rule)) });
			return { previous };
		},
		onError: (_error, _variables, context) => queryClient.setQueryData(queryKeys.firewall, context?.previous),
		onSettled: invalidate,
	});
}

export function useRemoveRule() {
	const invalidate = useInvalidateFirewall();
	return useMutation({ mutationFn: (id: string) => apiDelete(`/firewall/rules/${id}`), onSuccess: invalidate });
}

export function useSetFirewallEnabled() {
	const invalidate = useInvalidateFirewall();
	return useMutation({ mutationFn: (isEnabled: boolean) => apiPut('/firewall/enabled', { isEnabled }), onSettled: invalidate });
}

export function useUnban() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (ip: string) => apiDelete(`/firewall/banned/${encodeURIComponent(ip)}`),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.banned }),
	});
}
