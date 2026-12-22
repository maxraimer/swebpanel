import { useQuery } from '@tanstack/react-query';
import { jobSchema } from 'swebpanel-shared';
import { apiGet } from './client';
import { queryKeys } from './keys';

// Polls once a second until the job ends.
export function useJob(id: string) {
	return useQuery({
		queryKey: queryKeys.job(id),
		queryFn: () => apiGet(`/jobs/${id}`, jobSchema),
		refetchInterval: (query) => (query.state.data?.state === 'running' ? 1000 : false),
		retry: false,
	});
}
