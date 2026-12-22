import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { previewSchema } from 'swebpanel-shared';
import { apiPost } from '../../api/client';

// What the server will run for the form as it is now (commands, config files), asked for
// 400 ms after the last change. Invalid values give no preview instead of an error.
export function usePreview(path: string, values: unknown, isValid: boolean) {
	const json = JSON.stringify(values);
	const [debounced, setDebounced] = useState(json);

	useEffect(() => {
		const timer = setTimeout(() => setDebounced(json), 400);
		return () => clearTimeout(timer);
	}, [json]);

	return useQuery({
		queryKey: ['preview', path, debounced],
		queryFn: () => apiPost(path, JSON.parse(debounced) as unknown, previewSchema),
		enabled: isValid,
		placeholderData: keepPreviousData,
		retry: false,
	});
}
