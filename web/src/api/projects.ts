import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { jobStartedSchema, previewSchema, projectSchema, projectSuggestionSchema } from 'swebpanel-shared';
import type { CreateProjectRequest } from 'swebpanel-shared';
import { z } from 'zod';
import { apiDelete, apiGet, apiPost } from './client';
import { queryKeys } from './keys';

export function useProjects() {
	return useQuery({ queryKey: queryKeys.projects, queryFn: () => apiGet('/projects', z.array(projectSchema)), refetchInterval: 10_000 });
}

// Names only, for "belongs to project" selects in other sections' forms.
export function useProjectNames(): string[] {
	const { data } = useProjects();
	return (data ?? []).map((project) => project.name);
}

export function useProjectSuggestion() {
	return useQuery({ queryKey: queryKeys.projectSuggestion, queryFn: () => apiGet('/projects/suggestion', projectSuggestionSchema) });
}

export function useCreateProject() {
	return useMutation({ mutationFn: (body: CreateProjectRequest) => apiPost('/projects', body, jobStartedSchema), meta: { silent: true } });
}

export function useProjectAction() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({ name, action }: { name: string; action: 'start' | 'stop' | 'restart' }) => apiPost(`/projects/${name}/${action}`),
		onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.projects }),
	});
}

export function useDeployProject() {
	return useMutation({ mutationFn: (name: string) => apiPost(`/projects/${name}/deploy`, undefined, jobStartedSchema) });
}

export function useDeployKey() {
	return useMutation({ mutationFn: (name: string) => apiPost(`/projects/${name}/deploy-key`, undefined, z.object({ publicKey: z.string() })) });
}

export function getRemovalPlan(name: string, removeFiles: boolean) {
	return apiGet(`/projects/${name}/removal?removeFiles=${String(removeFiles)}`, previewSchema);
}

export function useRemoveProject() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({ name, removeFiles }: { name: string; removeFiles: boolean }) => apiDelete(`/projects/${name}?removeFiles=${String(removeFiles)}`),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.projects }),
	});
}
