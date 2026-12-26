import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createdDatabaseSchema, databasesSchema } from 'swebpanel-shared';
import type { CreateDatabaseRequest, DbEngine } from 'swebpanel-shared';
import { apiDelete, apiGet, apiPost, apiPut } from './client';
import { queryKeys } from './keys';

export function useDatabases() {
	return useQuery({ queryKey: queryKeys.databases, queryFn: () => apiGet('/databases', databasesSchema) });
}

export function useCreateDatabase() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (body: CreateDatabaseRequest) => apiPost('/databases', body, createdDatabaseSchema),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.databases }),
		meta: { silent: true },
	});
}

export function useSetDbServerRunning() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({ engine, isRunning }: { engine: DbEngine; isRunning: boolean }) => apiPut(`/databases/servers/${engine}`, { isRunning }),
		onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.databases }),
	});
}

export function useSetDatabaseProject() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({ engine, name, project }: { engine: DbEngine; name: string; project: string }) => apiPut(`/databases/${engine}/${encodeURIComponent(name)}/project`, { project }),
		onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.databases }),
	});
}

export function useRemoveDatabase() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({ engine, name }: { engine: DbEngine; name: string }) => apiDelete(`/databases/${engine}/${encodeURIComponent(name)}`),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.databases }),
	});
}

export function dumpUrl(engine: DbEngine, name: string): string {
	return `/api/databases/${engine}/${encodeURIComponent(name)}/dump`;
}

export function sqliteDownloadUrl(file: string): string {
	return `/api/databases/sqlite/download?file=${encodeURIComponent(file)}`;
}
