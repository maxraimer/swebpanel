import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { nginxSiteContentSchema, nginxStatusSchema, nginxTestSchema } from 'swebpanel-shared';
import type { CreateSiteRequest, SaveNginxSite } from 'swebpanel-shared';
import { apiDelete, apiGet, apiPost, apiPut } from './client';
import { queryKeys } from './keys';

export function useNginx() {
	return useQuery({ queryKey: queryKeys.nginx, queryFn: () => apiGet('/nginx', nginxStatusSchema), refetchInterval: 15_000 });
}

export function useNginxSite(file: string | null) {
	return useQuery({
		queryKey: queryKeys.nginxSite(file ?? ''),
		queryFn: () => apiGet(`/nginx/sites/${encodeURIComponent(file!)}`, nginxSiteContentSchema),
		enabled: file !== null,
		staleTime: Infinity,
	});
}

export function useSaveSite() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({ file, body }: { file: string; body: SaveNginxSite }) => apiPut(`/nginx/sites/${encodeURIComponent(file)}`, body),
		onSuccess: (_data, { file }) => Promise.all([
			queryClient.invalidateQueries({ queryKey: queryKeys.nginx, exact: true }),
			queryClient.invalidateQueries({ queryKey: queryKeys.nginxSite(file) }),
		]),
		meta: { silent: true },
	});
}

export function useCreateSite() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (body: CreateSiteRequest) => apiPost('/nginx/sites', body),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.nginx }),
		meta: { silent: true },
	});
}

export function useRemoveSite() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (file: string) => apiDelete(`/nginx/sites/${encodeURIComponent(file)}`),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.nginx }),
	});
}

export function useTestNginx() {
	return useMutation({ mutationFn: () => apiPost('/nginx/test', undefined, nginxTestSchema) });
}

export function useReloadNginx() {
	const queryClient = useQueryClient();
	return useMutation({ mutationFn: () => apiPost('/nginx/reload'), onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.nginx }) });
}
