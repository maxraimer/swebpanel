import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { parsedSshKeySchema, sshConfigInfoSchema, sshKeySchema } from 'swebpanel-shared';
import type { AddSshKeyRequest, SshConfig } from 'swebpanel-shared';
import { apiDelete, apiGet, apiPost, apiPut } from './client';
import { queryKeys } from './keys';

export function useSshKeys(user: string | null) {
	return useQuery({
		queryKey: [...queryKeys.sshKeys, user],
		queryFn: () => apiGet(`/ssh-keys?user=${encodeURIComponent(user ?? '')}`, sshKeySchema.array()),
		enabled: user !== null,
	});
}

export function parseSshKey(key: string) {
	return apiPost('/ssh-keys/parse', { key }, parsedSshKeySchema);
}

export function useAddSshKey() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (body: AddSshKeyRequest) => apiPost('/ssh-keys', body),
		onSuccess: () => Promise.all([
			queryClient.invalidateQueries({ queryKey: queryKeys.sshKeys }),
			queryClient.invalidateQueries({ queryKey: queryKeys.users }),
		]),
		meta: { silent: true },
	});
}

export function useRemoveSshKey() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({ user, fingerprint }: { user: string; fingerprint: string }) => apiDelete(`/ssh-keys/${encodeURIComponent(user)}/${encodeURIComponent(fingerprint)}`),
		onSuccess: () => Promise.all([
			queryClient.invalidateQueries({ queryKey: queryKeys.sshKeys }),
			queryClient.invalidateQueries({ queryKey: queryKeys.users }),
		]),
	});
}

export function useSshConfig() {
	return useQuery({ queryKey: queryKeys.sshConfig, queryFn: () => apiGet('/ssh/config', sshConfigInfoSchema) });
}

export function useSaveSshConfig() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (config: SshConfig) => apiPut('/ssh/config', config),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.sshConfig }),
	});
}
