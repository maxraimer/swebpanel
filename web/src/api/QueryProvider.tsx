import { QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { useState } from 'react';
import { useNotify } from '../components/notifications/context';
import { createQueryClient } from './queryClient';

// TanStack Query for the whole app. Lives inside NotificationsProvider: failed actions become notifications.
// The devtools button (cache inspector) shows only with VITE_QUERY_DEVTOOLS=true in development;
// the package swaps it for nothing in production anyway.
export default function QueryProvider({ children }: { children: React.ReactNode }) {
	const notify = useNotify();
	const [queryClient] = useState(() => createQueryClient(notify));

	return (
		<QueryClientProvider client={queryClient}>
			{children}
			{import.meta.env.VITE_QUERY_DEVTOOLS === 'true' && <ReactQueryDevtools buttonPosition="bottom-right" />}
		</QueryClientProvider>
	);
}
