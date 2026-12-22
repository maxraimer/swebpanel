import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { logEntrySchema, logsPageSchema } from 'swebpanel-shared';
import type { LogEntry, LogLevelFilter, LogPeriod } from 'swebpanel-shared';
import { z } from 'zod';
import { apiGet } from './client';
import { queryKeys } from './keys';

export interface LogFilters {
	source: string;
	level: LogLevelFilter;
	period: LogPeriod;
	q: string;
}

export function logsSearch(filters: LogFilters, extra: Record<string, string> = {}): string {
	const params = new URLSearchParams({ ...filters, ...extra });
	return params.toString();
}

// Pages go back in time: the first is the newest, `fetchNextPage` loads older entries.
export function useLogs(filters: LogFilters) {
	return useInfiniteQuery({
		queryKey: [...queryKeys.logs, filters],
		queryFn: ({ pageParam }) => apiGet(`/logs?${logsSearch(filters, { before: pageParam })}`, logsPageSchema),
		initialPageParam: '',
		getNextPageParam: (page) => page.olderCursor ?? undefined,
		staleTime: Infinity,
	});
}

export function useLogSources() {
	return useQuery({ queryKey: queryKeys.logSources, queryFn: () => apiGet('/logs/sources', z.array(z.string())), staleTime: 5 * 60_000 });
}

export type StreamState = 'off' | 'connecting' | 'live' | 'closed';

const maxLiveEntries = 5000;

// New entries over Server-Sent Events while `isEnabled`. They are kept apart from the loaded pages
// and dropped when the filters change. The browser reconnects by itself after a network hiccup;
// "closed" means the server refused (the session ended).
export function useLogStream(filters: LogFilters, isEnabled: boolean) {
	const [entries, setEntries] = useState<LogEntry[]>([]);
	// What the current connection last reported, tagged with its filters so an old one doesn't count.
	const [status, setStatus] = useState<{ key: string; state: StreamState }>({ key: '', state: 'connecting' });
	const key = logsSearch(filters);
	const [lastKey, setLastKey] = useState(key);

	if (lastKey !== key) {
		setLastKey(key);
		setEntries([]);
	}

	useEffect(() => {
		if (!isEnabled) {
			return;
		}
		const source = new EventSource(`/api/logs/stream?${key}`);
		source.onopen = () => setStatus({ key, state: 'live' });
		source.onerror = () => setStatus({ key, state: source.readyState === EventSource.CLOSED ? 'closed' : 'connecting' });
		source.addEventListener('entry', (event) => {
			const parsed = logEntrySchema.safeParse(JSON.parse(String((event).data)));
			if (parsed.success) {
				setEntries((current) => [...current, parsed.data].slice(-maxLiveEntries));
			}
		});
		return () => {
			source.close();
			setStatus({ key: '', state: 'connecting' });
		};
	}, [key, isEnabled]);

	let state: StreamState = 'off';
	if (isEnabled) {
		state = status.key === key ? status.state : 'connecting';
	}

	return { entries, state, clear: () => setEntries([]) };
}
