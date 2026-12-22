import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { dnsCheckSchema, domainsSchema, jobStartedSchema } from 'swebpanel-shared';
import type { CreateDomainRequest } from 'swebpanel-shared';
import { apiDelete, apiGet, apiPost } from './client';
import { queryKeys } from './keys';

export function useDomains() {
	return useQuery({ queryKey: queryKeys.domains, queryFn: () => apiGet('/domains', domainsSchema) });
}

export function useDnsCheck(name: string, isEnabled: boolean) {
	return useQuery({ queryKey: ['dns', name], queryFn: () => apiGet(`/domains/dns?name=${encodeURIComponent(name)}`, dnsCheckSchema), enabled: isEnabled, staleTime: 30_000 });
}

export function useCreateDomain() {
	return useMutation({ mutationFn: (body: CreateDomainRequest) => apiPost('/domains', body, jobStartedSchema), meta: { silent: true } });
}

export function useIssueCertificate() {
	return useMutation({ mutationFn: (name: string) => apiPost(`/domains/${encodeURIComponent(name)}/certificate`, undefined, jobStartedSchema) });
}

export function useRemoveDomain() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (name: string) => apiDelete(`/domains/${encodeURIComponent(name)}`),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.domains }),
	});
}
