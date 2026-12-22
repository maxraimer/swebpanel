import { useLayoutEffect, useRef, useState } from 'react';
import { TbChevronsDown, TbDownload, TbEraser, TbFileText, TbSearch } from 'react-icons/tb';
import { logLevelFilterSchema, logPeriodSchema } from 'swebpanel-shared';
import type { LogEntry, LogLevel, LogLevelFilter, LogPeriod } from 'swebpanel-shared';
import { logsSearch, useLogs, useLogSources, useLogStream } from '../api/logs';
import type { LogFilters, StreamState } from '../api/logs';
import EmptyState from '../components/states/EmptyState';
import ErrorState from '../components/states/ErrorState';
import { useDebounced } from '../hooks/useDebounced';
import { useSearchParam } from '../hooks/useSearchParam';

const levelView: Record<LogLevel, { label: string; className: string }> = {
	error: { label: 'ERR', className: 'text-error' },
	warning: { label: 'WARN', className: 'text-warning' },
	info: { label: 'INFO', className: 'text-info' },
	debug: { label: 'DBG', className: 'text-base-content/40' },
};

const levelFilters: { id: LogLevelFilter; title: string }[] = [
	{ id: 'all', title: 'Усі' },
	{ id: 'error', title: 'Помилки' },
	{ id: 'warning', title: 'Попередження' },
	{ id: 'info', title: 'Інфо' },
];

const periods: { id: LogPeriod; title: string }[] = [
	{ id: '15m', title: 'Останні 15 хв' },
	{ id: 'hour', title: 'Остання година' },
	{ id: 'day', title: 'Останні 24 год' },
	{ id: 'week', title: 'Останній тиждень' },
];

const streamView: Record<StreamState, { label: string; status: string; isPulsing: boolean }> = {
	off: { label: 'Наживо вимкнено', status: 'status-neutral', isPulsing: false },
	connecting: { label: 'Підключення…', status: 'status-warning', isPulsing: true },
	live: { label: 'Наживо', status: 'status-success', isPulsing: true },
	closed: { label: 'Потік закрито', status: 'status-error', isPulsing: false },
};

const timeFormat = new Intl.DateTimeFormat('uk-UA', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });

function LogRow({ entry }: { entry: LogEntry }) {
	const view = levelView[entry.level];

	return (
		<div className={`flex gap-4 px-4 py-0.5 hover:bg-base-content/5 ${entry.level === 'error' ? 'bg-error/5' : ''}`}>
			<span className="shrink-0 tabular-nums text-base-content/40">{timeFormat.format(new Date(entry.time)).replace(',', '')}</span>
			<span className={`shrink-0 w-10 font-semibold ${view.className}`}>{view.label}</span>
			<span className="shrink-0 w-28 truncate text-accent" title={entry.source}>{entry.source}</span>
			<span className={`min-w-0 whitespace-pre-wrap break-all ${entry.level === 'debug' ? 'text-base-content/50' : ''}`}>{entry.message}</span>
		</div>
	);
}

function plural(count: number, one: string, few: string, many: string): string {
	const last = count % 10;
	const lastTwo = count % 100;
	if (last === 1 && lastTwo !== 11) {
		return one;
	}
	return last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14) ? few : many;
}

export default function LogsPage() {
	const [source, setSource] = useSearchParam<string>('source', '');
	const [level, setLevel] = useSearchParam<LogLevelFilter>('level', 'all', logLevelFilterSchema.options);
	const [period, setPeriod] = useSearchParam<LogPeriod>('period', 'hour', logPeriodSchema.options);
	const [query, setQuery] = useSearchParam<string>('q', '');
	const [isLive, setIsLive] = useState(true);
	const [clearedAt, setClearedAt] = useState<string | null>(null);
	const debouncedQuery = useDebounced(query);
	const filters: LogFilters = { source, level, period, q: debouncedQuery.trim() };

	const sources = useLogSources();
	const logs = useLogs(filters);
	const stream = useLogStream(filters, isLive);
	const scroller = useRef<HTMLDivElement>(null);
	const isAtBottom = useRef(true);
	const heightBeforeOlder = useRef<number | null>(null);

	const loaded = (logs.data?.pages ?? []).toReversed().flatMap((page) => page.entries);
	const lastLoaded = loaded.at(-1)?.cursor;
	const live = lastLoaded === undefined ? stream.entries : stream.entries.filter((entry) => entry.time >= (loaded.at(-1)?.time ?? ''));
	const all = [...loaded, ...live.filter((entry) => entry.cursor !== lastLoaded)];
	const entries = clearedAt === null ? all : all.filter((entry) => entry.time > clearedAt);
	const errorCount = entries.filter((entry) => entry.level === 'error').length;
	const warningCount = entries.filter((entry) => entry.level === 'warning').length;

	// New entries keep the view at the bottom, unless the user scrolled up to read.
	// Older ones loaded on top keep what the user was looking at in place.
	useLayoutEffect(() => {
		const element = scroller.current;
		if (!element) {
			return;
		}
		if (heightBeforeOlder.current !== null) {
			element.scrollTop += element.scrollHeight - heightBeforeOlder.current;
			heightBeforeOlder.current = null;
		} else if (isAtBottom.current) {
			element.scrollTop = element.scrollHeight;
		}
	}, [entries.length]);

	function handleScroll() {
		const element = scroller.current;
		if (element) {
			isAtBottom.current = element.scrollHeight - element.scrollTop - element.clientHeight < 40;
		}
	}

	function scrollToBottom() {
		isAtBottom.current = true;
		scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
	}

	function loadOlder() {
		heightBeforeOlder.current = scroller.current?.scrollHeight ?? null;
		void logs.fetchNextPage();
	}

	function clearScreen() {
		setClearedAt(entries.at(-1)?.time ?? new Date().toISOString());
	}

	const view = streamView[stream.state];
	const sourceOptions = sources.data ?? [];

	let content: React.ReactNode;
	if (logs.isLoadingError) {
		content = <ErrorState message={logs.error.message} onRetry={() => void logs.refetch()} />;
	} else if (logs.isPending) {
		content = (
			<div className="flex flex-col gap-2 p-4">
				{Array.from({ length: 12 }, (_, index) => <div key={index} className="skeleton h-4" style={{ width: `${50 + ((index * 37) % 45)}%` }} />)}
			</div>
		);
	} else if (entries.length === 0) {
		content = <EmptyState icon={TbFileText} title="Записів немає" description={clearedAt ? 'Екран очищено: нові записи з\'являться тут.' : 'Спробуйте інший період, рівень або джерело.'} />;
	} else {
		content = (
			<>
				{logs.hasNextPage && clearedAt === null && (
					<div className="flex justify-center py-1">
						<button className="btn btn-ghost btn-xs" disabled={logs.isFetchingNextPage} onClick={loadOlder}>
							{logs.isFetchingNextPage ? <span className="loading loading-spinner loading-xs" /> : 'Завантажити старіші'}
						</button>
					</div>
				)}
				{entries.map((entry) => <LogRow key={entry.cursor} entry={entry} />)}
			</>
		);
	}

	return (
		<div className="bg-base-200 border-base-300 rounded-box h-full border p-4 flex flex-col min-h-0">
			<div className="flex flex-col flex-1 min-h-0 rounded-box border border-base-content/10 bg-base-300 overflow-hidden">
				<div className="flex items-center gap-2 p-2 bg-base-200/60">
					<select className="select select-sm w-44 bg-base-300" value={source} aria-label="Джерело" onChange={(event) => setSource(event.target.value)}>
						<option value="">Усі джерела</option>
						{source !== '' && !sourceOptions.includes(source) && <option value={source}>{source}</option>}
						{sourceOptions.map((name) => <option key={name} value={name}>{name}</option>)}
					</select>

					<div className="join">
						{levelFilters.map((filter) => (
							<button key={filter.id} className={`btn btn-sm join-item ${level === filter.id ? 'btn-primary btn-soft' : 'btn-neutral'}`} aria-pressed={level === filter.id} onClick={() => setLevel(filter.id)}>
								{filter.title}
							</button>
						))}
					</div>

					<select className="select select-sm w-40 bg-base-300" value={period} aria-label="Період" onChange={(event) => setPeriod(event.target.value as LogPeriod)}>
						{periods.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
					</select>

					<label className="input input-sm flex-1 min-w-40 bg-base-300">
						<TbSearch className="size-4 opacity-50" />
						<input type="search" placeholder="Пошук у журналі" value={query} onChange={(event) => setQuery(event.target.value)} />
					</label>

					<label className="label gap-2 text-sm text-base-content/70 px-2 cursor-pointer">
						<input type="checkbox" className="toggle toggle-sm toggle-success" checked={isLive} onChange={(event) => setIsLive(event.target.checked)} />
						Наживо
					</label>

					<button className="btn btn-neutral btn-sm btn-square" aria-label="Прокрутити донизу" title="Прокрутити донизу" onClick={scrollToBottom}>
						<TbChevronsDown className="size-4" />
					</button>
					<button className="btn btn-neutral btn-sm btn-square" aria-label="Очистити екран" title="Очистити екран" onClick={clearScreen}>
						<TbEraser className="size-4" />
					</button>
					<a className="btn btn-neutral btn-sm btn-square" href={`/api/logs/export?${logsSearch(filters)}`} download aria-label="Завантажити журнал" title="Завантажити журнал (до 20 000 рядків)">
						<TbDownload className="size-4" />
					</a>
				</div>

				<div ref={scroller} className="flex-1 min-h-0 overflow-auto py-2 font-mono text-xs leading-relaxed" onScroll={handleScroll} aria-live="off">
					{content}
				</div>

				<footer className="flex items-center gap-4 px-4 h-8 border-t border-base-content/10 text-xs text-base-content/60">
					<span className="flex items-center gap-2">
						<span className="inline-grid *:[grid-area:1/1]" aria-hidden="true">
							{view.isPulsing && <span className={`status ${view.status} animate-ping`} />}
							<span className={`status ${view.status}`} />
						</span>
						{view.label}
					</span>
					<span>
						{'Показано '}
						{entries.length}
						{logs.hasNextPage ? ', є старіші' : ''}
					</span>
					{clearedAt && <button className="link link-hover" onClick={() => setClearedAt(null)}>Показати очищені</button>}
					<span className="ml-auto text-error">{`${errorCount} ${plural(errorCount, 'помилка', 'помилки', 'помилок')}`}</span>
					<span className="text-warning">{`${warningCount} ${plural(warningCount, 'попередження', 'попередження', 'попереджень')}`}</span>
				</footer>
			</div>
		</div>
	);
}
