import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { apiGet } from './client';
import { queryKeys } from './keys';

// Names only, for "belongs to project" selects in other sections' forms.
export function useProjectNames(): string[] {
	const { data } = useQuery({
		queryKey: queryKeys.projects,
		queryFn: () => apiGet('/projects', z.array(z.object({ name: z.string() }).loose())),
	});
	return (data ?? []).map((project) => project.name);
}
