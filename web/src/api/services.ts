import { serviceSchema } from 'swebpanel-shared';
import { apiGet } from './client';

export function getServices() {
	return apiGet('/services', serviceSchema.array());
}
