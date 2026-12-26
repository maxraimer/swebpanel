import { useCallback, useEffect, useRef, useState } from 'react';
import { TbChevronDown, TbCopy, TbEraser, TbMaximize, TbPlugConnected, TbPlus, TbShieldHalfFilled, TbTerminal2, TbTextDecrease, TbTextIncrease, TbUser, TbX } from 'react-icons/tb';
import { useLocation } from 'react-router';
import { ApiError } from '../../api/ApiError';
import { useCurrentUser } from '../../api/auth';
import { requestTerminalTicket, useTerminalUsers } from '../../api/terminal';
import ActionsMenu from '../../components/ActionsMenu';
import { useNotify } from '../../components/notifications/context';
import TerminalSession from './TerminalSession';
import type { ConnectionState, TerminalHandle } from './TerminalSession';
import { copyText } from '../../utils/clipboard';

interface Tab {
	// A new id means a new connection (the session component remounts).
	id: number;
	// What the user sees in the tab; stays the same when other tabs close.
	number: number;
	cwd: string | null;
	// Another account (from the "Від імені…" menu) and its pass; null — the signed-in user.
	as: string | null;
	ticket: string | null;
	state: ConnectionState;
	reason?: string;
	cols: number;
	rows: number;
}

const fontSizeKey = 'swebpanel:terminal-font';
const stateView: Record<ConnectionState, { label: string; status: string }> = {
	connecting: { label: 'Підключення…', status: 'status-warning' },
	open: { label: 'Підключено', status: 'status-success' },
	closed: { label: 'Відключено', status: 'status-error' },
};

function readFontSize(): number {
	const stored = Number(localStorage.getItem(fontSizeKey));
	return stored >= 10 && stored <= 24 ? stored : 14;
}

let nextId = 1;

// The smallest number no open tab has, as browsers number new windows.
function freeNumber(tabs: Tab[]): number {
	let number = 1;
	while (tabs.some((tab) => tab.number === number)) {
		number++;
	}
	return number;
}

// `id` comes from outside when the tab is made inside a state updater (React may call it twice).
function newTab(tabs: Tab[], cwd: string | null, as: { login: string; ticket: string } | null = null, id = nextId++): Tab {
	return { id, number: freeNumber(tabs), cwd, as: as?.login ?? null, ticket: as?.ticket ?? null, state: 'connecting', cols: 0, rows: 0 };
}

export default function TerminalPage({ isVisible }: { isVisible: boolean }) {
	const location = useLocation();
	const cwd = new URLSearchParams(location.search).get('cwd');
	const { data: user } = useCurrentUser();
	const { data: terminalUsers } = useTerminalUsers();
	const notify = useNotify();
	// ?cwd= comes from the file manager ("open terminal here"): the first session starts there,
	// a later visit with ?cwd= opens one more session in that folder.
	const [tabs, setTabs] = useState<Tab[]>(() => [newTab([], cwd)]);
	const [handledKey, setHandledKey] = useState(location.key);
	const [activeId, setActiveId] = useState(tabs[0].id);
	const [fontSize, setFontSize] = useState(readFontSize);
	// Bumped when keyboard focus should go back to the active terminal (after closing a tab).
	const [focusRequest, setFocusRequest] = useState(0);
	const handles = useRef(new Map<number, TerminalHandle>());
	const frameRef = useRef<HTMLDivElement>(null);
	if (isVisible && cwd !== null && location.key !== handledKey) {
		const tab = newTab(tabs, cwd);
		setHandledKey(location.key);
		setTabs([...tabs, tab]);
		setActiveId(tab.id);
	}
	const active = tabs.find((tab) => tab.id === activeId) ?? tabs[0];
	const titleOf = (tab: Tab) => `${tab.as ?? user?.login ?? ''}@${user?.serverName ?? 'server'}`;

	const update = useCallback((id: number, fields: Partial<Tab>) => {
		setTabs((current) => current.map((tab) => (tab.id === id ? { ...tab, ...fields } : tab)));
	}, []);

	// The child registers its handle in its own effect, which runs before this one.
	useEffect(() => {
		if (isVisible) {
			handles.current.get(activeId)?.focus();
		}
	}, [activeId, focusRequest, isVisible]);

	function addTab() {
		const tab = newTab(tabs, null);
		setTabs([...tabs, tab]);
		setActiveId(tab.id);
	}

	// The pass is asked for first (with a 2FA code when needed); the tab opens only with it.
	async function ticketFor(login: string): Promise<string | null> {
		try {
			return await requestTerminalTicket(login);
		} catch (error) {
			if (!(error instanceof ApiError && error.code === 'ELEVATION_REQUIRED')) {
				notify({ type: 'error', title: `Не вдалося відкрити термінал від імені ${login}`, message: error instanceof Error ? error.message : undefined });
			}
			return null;
		}
	}

	async function addTabAs(login: string) {
		const ticket = await ticketFor(login);
		if (ticket === null) {
			return;
		}
		const id = nextId++;
		setTabs((current) => [...current, newTab(current, null, { login, ticket }, id)]);
		setActiveId(id);
	}

	function selectTab(id: number) {
		setActiveId(id);
		setFocusRequest((value) => value + 1);
	}

	function closeTab(id: number, event: React.MouseEvent) {
		// The click would also select the tab being closed.
		event.stopPropagation();
		const index = tabs.findIndex((tab) => tab.id === id);
		const rest = tabs.filter((tab) => tab.id !== id);
		if (rest.length === 0) {
			const tab = newTab([], null);
			setTabs([tab]);
			setActiveId(tab.id);
			return;
		}
		// The neighbour on the right takes the place of a closed active tab, like in a browser.
		if (id === activeId) {
			setActiveId(rest[Math.min(index, rest.length - 1)].id);
		}
		setTabs(rest);
		setFocusRequest((value) => value + 1);
	}

	// A closed session starts again in the same tab: a new id remounts it with a new connection.
	async function reconnect() {
		const oldId = active.id;
		const ticket = active.as === null ? null : await ticketFor(active.as);
		if (active.as !== null && ticket === null) {
			return;
		}
		const id = nextId++;
		setTabs((current) => current.map((tab) => (tab.id === oldId ? { ...tab, id, ticket, state: 'connecting', reason: undefined } : tab)));
		setActiveId(id);
	}

	function changeFont(delta: number) {
		const size = Math.min(24, Math.max(10, fontSize + delta));
		localStorage.setItem(fontSizeKey, String(size));
		setFontSize(size);
	}

	function copySelection() {
		const text = handles.current.get(active.id)?.copySelection() ?? '';
		if (text === '') {
			notify({ type: 'info', title: 'Нічого не виділено', message: 'Виділіть текст у терміналі мишею' });
			return;
		}
		void copyText(text).then(() => notify({ type: 'info', title: 'Скопійовано' }));
	}

	function clearScreen() {
		const handle = handles.current.get(active.id);
		handle?.clear();
		handle?.focus();
	}

	const view = stateView[active.state];
	const switchItems = (terminalUsers?.users ?? []).map((account) => ({
		icon: account.login === 'root' ? TbShieldHalfFilled : TbUser,
		label: account.login === 'root' ? 'root (адміністратор)' : account.name ? `${account.login} (${account.name})` : account.login,
		onSelect: () => void addTabAs(account.login),
	}));

	return (
		<div className="bg-base-200 border-base-300 rounded-box h-full border p-4 flex flex-col min-h-0">
			<div ref={frameRef} className="flex flex-col flex-1 min-h-0 rounded-box border border-base-content/10 bg-base-300 overflow-hidden">
				<div className="flex items-stretch h-9 bg-base-200/60">
					<div role="tablist" className="flex items-stretch min-w-0 overflow-x-auto">
						{tabs.map((tab) => (
							<div key={tab.id} role="tab" aria-selected={tab.id === active.id} className={`group flex shrink-0 items-center gap-2 max-w-56 pl-3 pr-1.5 text-sm border-r border-r-base-content/10 border-t-2 cursor-pointer ${tab.id === active.id ? 'bg-base-300 text-base-content border-t-primary' : 'border-t-transparent text-base-content/60 hover:bg-base-300/50'}`} onClick={() => selectTab(tab.id)} onAuxClick={(event) => event.button === 1 && closeTab(tab.id, event)}>
								<TbTerminal2 className={`size-4 shrink-0 ${tab.state === 'closed' ? 'text-error' : tab.as === 'root' ? 'text-warning' : ''}`} />
								<span className="font-mono truncate">{tabs.length > 1 ? `${titleOf(tab)} (${tab.number})` : titleOf(tab)}</span>
								<button className={`btn btn-ghost btn-xs btn-square shrink-0 focus-visible:opacity-100 ${tab.id === active.id ? '' : 'opacity-0 group-hover:opacity-100'}`} aria-label={`Закрити сесію ${tab.number}`} title="Закрити (або середня кнопка миші)" onClick={(event) => closeTab(tab.id, event)}>
									<TbX className="size-3" />
								</button>
							</div>
						))}
						<div className="flex items-center shrink-0 mx-1">
							<button className="btn btn-ghost btn-xs btn-square" aria-label="Нова сесія" title={`Нова сесія (${user?.login ?? ''})`} onClick={addTab}>
								<TbPlus className="size-4" />
							</button>
							{switchItems.length > 0 && <ActionsMenu label="Нова сесія від імені іншого користувача" title="Від імені…" icon={TbChevronDown} items={switchItems} />}
						</div>
					</div>

					<div className="flex shrink-0 items-center gap-1 ml-auto px-2">
						<div className="join">
							<button className="btn btn-neutral btn-xs btn-square join-item" aria-label="Зменшити шрифт" title="Зменшити шрифт" disabled={fontSize <= 10} onClick={() => changeFont(-1)}>
								<TbTextDecrease className="size-4" />
							</button>
							<button className="btn btn-neutral btn-xs btn-square join-item" aria-label="Збільшити шрифт" title="Збільшити шрифт" disabled={fontSize >= 24} onClick={() => changeFont(1)}>
								<TbTextIncrease className="size-4" />
							</button>
						</div>

						<button className="btn btn-neutral btn-xs btn-square" aria-label="Копіювати виділене" title="Копіювати виділене" onClick={copySelection}>
							<TbCopy className="size-4" />
						</button>
						<button className="btn btn-neutral btn-xs btn-square" aria-label="Очистити екран" title="Очистити екран" onClick={clearScreen}>
							<TbEraser className="size-4" />
						</button>
						<button className="btn btn-neutral btn-xs btn-square" aria-label="На весь екран" title="На весь екран" onClick={() => void frameRef.current?.requestFullscreen()}>
							<TbMaximize className="size-4" />
						</button>
					</div>
				</div>

				<div className="relative flex-1 min-h-0">
					{tabs.map((tab) => <TerminalSession key={tab.id} cwd={tab.cwd} ticket={tab.ticket} fontSize={fontSize} isActive={isVisible && tab.id === active.id} onState={(state, reason) => update(tab.id, { state, reason })} onSize={(cols, rows) => update(tab.id, { cols, rows })} handleRef={(handle) => (handle ? handles.current.set(tab.id, handle) : handles.current.delete(tab.id))} />)}
				</div>

				<footer className="flex items-center gap-4 px-4 h-8 border-t border-base-content/10 text-xs text-base-content/60">
					<span className="flex items-center gap-2">
						<span aria-hidden="true" className={`status ${view.status}`} />
						{active.state === 'closed' && active.reason ? `${view.label}: ${active.reason}` : view.label}
					</span>
					{active.state === 'closed' && (
						<button className="btn btn-ghost btn-xs" onClick={() => void reconnect()}>
							<TbPlugConnected className="size-3.5" />
							Підключити знову
						</button>
					)}
					<span>{active.as === null ? 'Оболонка від імені вашого користувача Linux; для адміністрування — sudo' : `Оболонка від імені ${active.as}`}</span>
					<span className="ml-auto">UTF-8</span>
					<span className="tabular-nums">{`${active.cols} × ${active.rows}`}</span>
				</footer>
			</div>
		</div>
	);
}
