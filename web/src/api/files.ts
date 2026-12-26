import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { fileContentSchema, folderListingSchema } from 'swebpanel-shared';
import type { CopyRequest, SaveFileRequest } from 'swebpanel-shared';
import { z } from 'zod';
import { apiGet, apiPost, apiSend, apiUpload } from './client';
import { queryKeys } from './keys';

const pathResultSchema = z.object({ path: z.string() });
const countSchema = z.object({ count: z.number() });
const query = (path: string) => `path=${encodeURIComponent(path)}`;

// null: not known yet (the home folder waits for the current user).
export function useFolder(path: string | null) {
	return useQuery({ queryKey: queryKeys.folder(path ?? ''), queryFn: () => apiGet(`/files?${query(path ?? '/')}`, folderListingSchema), enabled: path !== null });
}

export function useFileContent(path: string) {
	// The editor keeps its own copy: refetching on focus would not replace what is being typed anyway.
	return useQuery({ queryKey: queryKeys.fileContent(path), queryFn: () => apiGet(`/files/content?${query(path)}`, fileContentSchema), refetchOnWindowFocus: false });
}

export function downloadUrl(path: string): string {
	return `/api/files/download?${query(path)}`;
}

// Any change refreshes every listed folder (a move touches two).
function useInvalidateFolders() {
	const queryClient = useQueryClient();
	return () => queryClient.invalidateQueries({ queryKey: ['files', 'folder'] });
}

export function useSaveFile() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (body: SaveFileRequest) => apiSend('PUT', '/files/content', body, fileContentSchema),
		onSuccess: (content) => {
			queryClient.setQueryData(queryKeys.fileContent(content.path), content);
			void queryClient.invalidateQueries({ queryKey: ['files', 'folder'] });
		},
	});
}

export function useCreateEntry() {
	const invalidate = useInvalidateFolders();
	return useMutation({
		mutationFn: ({ kind, parent, name }: { kind: 'folder' | 'file'; parent: string; name: string }) => apiPost(`/files/${kind}`, { parent, name }, pathResultSchema),
		onSuccess: invalidate,
	});
}

export function useRenameEntry() {
	const invalidate = useInvalidateFolders();
	return useMutation({
		mutationFn: (body: { path: string; name: string }) => apiPost('/files/rename', body, pathResultSchema),
		onSuccess: invalidate,
	});
}

export function useCopyEntries() {
	const invalidate = useInvalidateFolders();
	return useMutation({
		mutationFn: (body: CopyRequest) => apiPost('/files/copy', body, countSchema),
		onSuccess: invalidate,
	});
}

export function useDeleteEntries() {
	const invalidate = useInvalidateFolders();
	return useMutation({
		mutationFn: (paths: string[]) => apiPost('/files/delete', { paths }, countSchema),
		onSuccess: invalidate,
	});
}

export function useUploadFiles() {
	const invalidate = useInvalidateFolders();
	return useMutation({
		mutationFn: async ({ folder, files, overwrite }: { folder: string; files: File[]; overwrite: boolean }) => {
			for (const file of files) {
				const target = `${folder === '/' ? '' : folder}/${file.name}`;
				await apiUpload(`/files/upload?${query(target)}&overwrite=${overwrite}`, file);
			}
			return files.length;
		},
		onSettled: invalidate,
	});
}
