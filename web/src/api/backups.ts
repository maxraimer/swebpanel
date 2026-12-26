import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { backupsSchema, downloadTokenSchema, jobStartedSchema } from 'swebpanel-shared';
import type { BackupSchedule, CreateBackupRequest } from 'swebpanel-shared';
import { apiDelete, apiGet, apiPost, apiPut } from './client';
import { queryKeys } from './keys';

// Refreshes every 3 s while a copy is being made, so its state changes without a reload.
export function useBackups() {
	return useQuery({
		queryKey: queryKeys.backups,
		queryFn: () => apiGet('/backups', backupsSchema),
		refetchInterval: (query) => (query.state.data?.backups.some((backup) => backup.state === 'running') ? 3000 : false),
	});
}

export function useCreateBackup() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (body: CreateBackupRequest) => apiPost('/backups', body, jobStartedSchema),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.backups }),
	});
}

export function useSaveBackupSchedule() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (body: BackupSchedule) => apiPut('/backups/schedule', body),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.backups }),
		meta: { silent: true },
	});
}

export function useRestoreBackup() {
	return useMutation({ mutationFn: (id: string) => apiPost(`/backups/${id}/restore`, undefined, jobStartedSchema) });
}

// Asks for a one-minute link (after 2FA), then lets the browser download it without leaving the page.
export function useDownloadBackup() {
	return useMutation({
		mutationFn: (id: string) => apiPost(`/backups/${id}/download`, undefined, downloadTokenSchema),
		onSuccess: ({ url }) => {
			const link = document.createElement('a');
			link.href = url;
			link.download = '';
			link.click();
		},
	});
}

export function useRemoveBackup() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (id: string) => apiDelete(`/backups/${id}`),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.backups }),
	});
}
