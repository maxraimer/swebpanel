import { serviceSchema } from 'swebpanel-shared';
import { apiGet } from './client';
import { queryKeys } from './keys';
import { useQuery } from '@tanstack/react-query';

export function getServices() {
	return apiGet('/services', serviceSchema.array());
}

export function useServices() {
	return useQuery({
		queryKey: queryKeys.services,
		queryFn: getServices,
	});
}
