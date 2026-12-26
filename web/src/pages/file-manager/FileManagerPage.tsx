import { useEffect, useRef, useState } from 'react';
import type { IconType } from 'react-icons';
import { TbArrowLeft, TbArrowRight, TbArrowUp, TbChevronDown, TbChevronUp, TbClipboard, TbCopy, TbCursorText, TbDownload, TbEye, TbFilePlus, TbFolderOpen, TbFolderPlus, TbFolderSearch, TbHome, TbLayoutGrid, TbList, TbLogs, TbPencil, TbRefresh, TbScissors, TbSearch, TbServer, TbSettings, TbTerminal2, TbTrash, TbUpload, TbWorldWww, TbX } from 'react-icons/tb';
import { Link, useNavigate, useSearchParams } from 'react-router';
import type { FileEntry } from 'swebpanel-shared';
import { useCurrentUser } from '../../api/auth';
import { downloadUrl, useCopyEntries, useCreateEntry, useDeleteEntries, useFolder, useRenameEntry, useUploadFiles } from '../../api/files';
import ActionsMenu from '../../components/ActionsMenu';
import type { MenuEntry } from '../../components/ActionsMenu';
import { useConfirm } from '../../components/confirm/context';
import { useNotify } from '../../components/notifications/context';
import EmptyState from '../../components/states/EmptyState';
import ErrorState from '../../components/states/ErrorState';
import SkeletonRows from '../../components/states/SkeletonRows';
import { formatBytes, formatDateTime } from '../../utils/format';
import { editorUrl, entryIcon, isFolderLike, isProbablyText, joinPath, nameError, nameOf, parentOf } from './fileTypes';

type SortKey = 'name' | 'size' | 'modified';
type Editing = { kind: 'rename'; name: string } | { kind: 'folder' | 'file' } | null;

interface Clipboard {
	paths: string[];
	isMove: boolean;
}

// Kept in the tab's session, so "copy" here and "paste" after a visit to another page still works.
const clipboardKey = 'swebpanel:file-clipboard';

function readClipboard(): Clipboard | null {
	try {
		return JSON.parse(sessionStorage.getItem(clipboardKey) ?? 'null') as Clipboard | null;
	} catch {
		return null;
	}
}

// The page remembers where it was and how it looked: the sidebar link opens the last folder again.
const lastPathKey = 'swebpanel:files-last-path';
const viewKey = 'swebpanel:files-view';
const sortKey = 'swebpanel:files-sort';

type View = 'list' | 'grid';
interface Sort {
	key: SortKey;
	isDescending: boolean;
}

function readView(): View {
	return localStorage.getItem(viewKey) === 'grid' ? 'grid' : 'list';
}

function readSort(): Sort {
	try {
		const stored = JSON.parse(localStorage.getItem(sortKey) ?? 'null') as Sort | null;
		if (stored && ['name', 'size', 'modified'].includes(stored.key)) {
			return { key: stored.key, isDescending: stored.isDescending === true };
		}
	} catch {
		// A broken value: the default below.
	}
	return { key: 'name', isDescending: false };
}

function compareBy(key: SortKey): (a: FileEntry, b: FileEntry) => number {
	const byName = (a: FileEntry, b: FileEntry) => a.name.localeCompare(b.name, 'uk', { numeric: true, sensitivity: 'base' });
	if (key === 'size') {
		return (a, b) => a.size - b.size || byName(a, b);
	}
	if (key === 'modified') {
		return (a, b) => a.modified.localeCompare(b.modified) || byName(a, b);
	}
	return byName;
}

function startDownload(path: string) {
	const link = document.createElement('a');
	link.href = downloadUrl(path);
	link.download = '';
	link.click();
}

function EntryIcon({ icon: Icon, className }: { icon: IconType; className: string }) {
	return <Icon className={className} />;
}

function ToolbarButton({ label, icon: Icon, onClick, isDisabled = false }: { label: string; icon: IconType; onClick: () => void; isDisabled?: boolean }) {
	return (
		<button className="btn btn-neutral btn-sm btn-square" aria-label={label} title={label} disabled={isDisabled} onClick={onClick}>
			<Icon className="size-4" />
		</button>
	);
}

// A name typed in place: Enter saves, Escape (or leaving the field) cancels.
function NameInput({ initial, label, isSaving, onSubmit, onCancel }: { initial: string; label: string; isSaving: boolean; onSubmit: (name: string) => void; onCancel: () => void }) {
	const [value, setValue] = useState(initial);
	const error = nameError(value);

	function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
		event.stopPropagation();
		if (event.key === 'Escape') {
			onCancel();
		} else if (event.key === 'Enter' && error === null) {
			onSubmit(value.trim());
		}
	}

	// The name without the extension is selected, as in desktop file managers.
	function selectName(input: HTMLInputElement | null) {
		if (input && document.activeElement !== input) {
			input.focus();
			const dot = initial.lastIndexOf('.');
			input.setSelectionRange(0, dot > 0 ? dot : initial.length);
		}
	}

	return (
		<input ref={selectName} className={`input input-xs w-full max-w-80 font-sans ${error && value !== '' ? 'input-error' : ''}`} value={value} aria-label={label} title={error ?? 'Enter — зберегти, Esc — скасувати'} disabled={isSaving} onChange={(event) => setValue(event.target.value)} onKeyDown={handleKeyDown} onBlur={() => !isSaving && onCancel()} onClick={(event) => event.stopPropagation()} onDoubleClick={(event) => event.stopPropagation()} />
	);
}

interface RowProps {
	entry: FileEntry;
	isSelected: boolean;
	isCut: boolean;
	menu: MenuEntry[];
	nameEditor: React.ReactNode;
	onClick: (event: React.MouseEvent) => void;
	onToggle: () => void;
	onOpen: () => void;
}

function EntryRow({ entry, isSelected, isCut, menu, nameEditor, onClick, onToggle, onOpen }: RowProps) {
	const isFolder = isFolderLike(entry);
	const rowClass = `group cursor-default select-none ${isSelected ? 'bg-primary/15' : 'hover:bg-base-content/5'} ${isCut ? 'opacity-50' : ''}`;

	return (
		<tr className={rowClass} aria-selected={isSelected} onClick={onClick} onDoubleClick={onOpen}>
			<td className="w-8">
				<input type="checkbox" className="checkbox checkbox-xs" checked={isSelected} aria-label={`Вибрати ${entry.name}`} onChange={onToggle} onClick={(event) => event.stopPropagation()} />
			</td>
			<td className="max-w-0 w-full">
				<span className="flex items-center gap-2 min-w-0">
					<EntryIcon icon={entryIcon(entry)} className={`size-4 shrink-0 ${isFolder ? 'text-warning' : 'text-base-content/60'}`} />
					{nameEditor ?? (
						<>
							<span className={`truncate ${entry.name.startsWith('.') ? 'text-base-content/70' : ''}`}>{entry.name}</span>
							{entry.target !== null && <span className="truncate font-mono text-xs text-base-content/40" title={entry.target}>{`→ ${entry.target}`}</span>}
						</>
					)}
				</span>
			</td>
			<td className="text-right tabular-nums whitespace-nowrap text-base-content/70">{isFolder ? '—' : formatBytes(entry.size)}</td>
			<td className="tabular-nums whitespace-nowrap text-base-content/70">{formatDateTime(entry.modified)}</td>
			<td className="hidden lg:table-cell font-mono text-xs text-base-content/70">{entry.mode}</td>
			<td className="hidden xl:table-cell whitespace-nowrap text-base-content/70" title={`Група: ${entry.group}`}>{entry.owner}</td>
			<td className="w-10" onClick={(event) => event.stopPropagation()} onDoubleClick={(event) => event.stopPropagation()}>
				<ActionsMenu label={`Дії з ${entry.name}`} items={menu} revealOnHover />
			</td>
		</tr>
	);
}

function EntryTile({ entry, isSelected, isCut, nameEditor, onClick, onOpen }: Omit<RowProps, 'menu' | 'onToggle'>) {
	const isFolder = isFolderLike(entry);
	const tileClass = `flex flex-col items-center gap-1 p-2 rounded-box text-center select-none ${isSelected ? 'bg-primary/15 ring-1 ring-primary/40' : 'hover:bg-base-content/5'} ${isCut ? 'opacity-50' : ''}`;

	return (
		<li className={tileClass} aria-selected={isSelected} title={entry.name} onClick={onClick} onDoubleClick={onOpen}>
			<EntryIcon icon={entryIcon(entry)} className={`size-10 ${isFolder ? 'text-warning' : 'text-base-content/50'}`} />
			{nameEditor ?? <span className="w-full text-xs break-all line-clamp-2">{entry.name}</span>}
		</li>
	);
}

function SortHeader({ label, sortKey, sort, onSort, className = '' }: { label: string; sortKey: SortKey; sort: { key: SortKey; isDescending: boolean }; onSort: (key: SortKey) => void; className?: string }) {
	const Arrow = sort.isDescending ? TbChevronDown : TbChevronUp;
	return (
		<th className={className} aria-sort={sort.key === sortKey ? (sort.isDescending ? 'descending' : 'ascending') : 'none'}>
			<button className="inline-flex items-center gap-1 hover:text-base-content" onClick={() => onSort(sortKey)}>
				{label}
				{sort.key === sortKey && <Arrow className="size-3" />}
			</button>
		</th>
	);
}

export default function FileManagerPage() {
	const { data: user } = useCurrentUser();
	const [searchParams] = useSearchParams();
	const navigate = useNavigate();
	const notify = useNotify();
	const confirm = useConfirm();
	const home = user ? `/home/${user.login}` : null;
	const [lastPath, setLastPath] = useState(() => localStorage.getItem(lastPathKey));
	const path = searchParams.get('path') ?? lastPath ?? home;
	const folder = useFolder(path);
	const create = useCreateEntry();
	const rename = useRenameEntry();
	const copy = useCopyEntries();
	const remove = useDeleteEntries();
	const upload = useUploadFiles();
	const [view, setViewState] = useState(readView);
	const [query, setQuery] = useState('');
	const [selected, setSelected] = useState<Set<string>>(new Set());
	const [anchor, setAnchor] = useState<string | null>(null);
	const [editing, setEditing] = useState<Editing>(null);
	const [sort, setSortState] = useState(readSort);
	const [clipboard, setClipboardState] = useState(readClipboard);
	const [typedPath, setTypedPath] = useState<string | null>(null);
	const [isDragging, setIsDragging] = useState(false);
	const fileInput = useRef<HTMLInputElement>(null);

	// Another folder: a fresh selection, filter and so on.
	const [shownPath, setShownPath] = useState(path);
	if (path !== shownPath) {
		setShownPath(path);
		setSelected(new Set());
		setAnchor(null);
		setQuery('');
		setEditing(null);
		setTypedPath(null);
	}

	// Back and forward follow the browser's history (React Router numbers its entries).
	const historyIndex = (window.history.state as { idx?: number } | null)?.idx ?? 0;
	const [furthest, setFurthest] = useState(historyIndex);
	if (historyIndex > furthest) {
		setFurthest(historyIndex);
	}

	const listing = folder.data;
	const shownListingPath = listing?.path;
	useEffect(() => {
		if (shownListingPath !== undefined) {
			localStorage.setItem(lastPathKey, shownListingPath);
		}
	}, [shownListingPath]);
	// The remembered folder was removed: start from the home folder instead.
	const isLastPathGone = folder.isError && !searchParams.has('path') && lastPath !== null;
	useEffect(() => {
		if (isLastPathGone) {
			localStorage.removeItem(lastPathKey);
		}
	}, [isLastPathGone]);
	if (isLastPathGone) {
		setLastPath(null);
	}
	const needle = query.trim().toLowerCase();
	const compare = compareBy(sort.key);
	const entries = (listing?.entries ?? [])
		.filter((entry) => needle === '' || entry.name.toLowerCase().includes(needle))
		.toSorted((a, b) => Number(isFolderLike(b)) - Number(isFolderLike(a)) || (sort.isDescending ? -compare(a, b) : compare(a, b)));
	const selectedEntries = entries.filter((entry) => selected.has(entry.name));
	const cutPaths = new Set(clipboard?.isMove ? clipboard.paths : []);
	const full = (entry: FileEntry) => joinPath(path ?? '/', entry.name);

	function setView(next: View) {
		localStorage.setItem(viewKey, next);
		setViewState(next);
	}

	function setSort(next: Sort) {
		localStorage.setItem(sortKey, JSON.stringify(next));
		setSortState(next);
	}

	function setClipboard(next: Clipboard | null) {
		if (next) {
			sessionStorage.setItem(clipboardKey, JSON.stringify(next));
		} else {
			sessionStorage.removeItem(clipboardKey);
		}
		setClipboardState(next);
	}

	function go(target: string) {
		if (target !== path) {
			setFurthest(historyIndex + 1);
			void navigate(`/file-manager?path=${encodeURIComponent(target)}`);
		}
	}

	function open(entry: FileEntry) {
		if (isFolderLike(entry)) {
			go(full(entry));
		} else if (isProbablyText(entry)) {
			void navigate(editorUrl(full(entry)));
		} else if (entry.type !== 'other') {
			startDownload(full(entry));
		}
	}

	function handleClick(entry: FileEntry, event: React.MouseEvent) {
		if (event.shiftKey && anchor !== null) {
			const from = entries.findIndex((item) => item.name === anchor);
			const to = entries.findIndex((item) => item.name === entry.name);
			const [start, end] = from < to ? [from, to] : [to, from];
			setSelected(new Set(entries.slice(Math.max(start, 0), end + 1).map((item) => item.name)));
			return;
		}
		setAnchor(entry.name);
		if (event.ctrlKey || event.metaKey) {
			toggle(entry.name);
		} else {
			setSelected(new Set([entry.name]));
		}
	}

	function toggle(name: string) {
		const next = new Set(selected);
		if (next.has(name)) {
			next.delete(name);
		} else {
			next.add(name);
		}
		setSelected(next);
		setAnchor(name);
	}

	function toggleAll() {
		setSelected(selectedEntries.length === entries.length ? new Set() : new Set(entries.map((entry) => entry.name)));
	}

	function changeSort(key: SortKey) {
		setSort(sort.key === key ? { key, isDescending: !sort.isDescending } : { key, isDescending: key !== 'name' });
	}

	function toClipboard(items: FileEntry[], isMove: boolean) {
		if (items.length === 0) {
			return;
		}
		setClipboard({ paths: items.map(full), isMove });
		const what = items.length === 1 ? items[0].name : `${items.length} об'єктів`;
		notify({ type: 'info', title: isMove ? `Вирізано: ${what}` : `Скопійовано: ${what}`, message: 'Відкрийте теку призначення й натисніть «Вставити»' });
	}

	function paste() {
		if (!clipboard || path === null) {
			return;
		}
		const { paths, isMove } = clipboard;
		copy.mutate({ paths, destination: path, isMove }, {
			onSuccess: ({ count }) => {
				if (isMove) {
					setClipboard(null);
				}
				setSelected(new Set(paths.map(nameOf)));
				notify({ type: 'success', title: isMove ? `Переміщено: ${count}` : `Скопійовано: ${count}` });
			},
		});
	}

	async function removeEntries(items: FileEntry[]) {
		if (items.length === 0) {
			return;
		}
		const single = items.length === 1 ? items[0] : null;
		const hasFolders = items.some((item) => item.type === 'folder');
		const isConfirmed = await confirm({
			title: single ? `Видалити ${single.name}?` : `Видалити ${items.length} об'єктів?`,
			message: `${hasFolders ? 'Теки видаляються з усім вмістом. ' : ''}Кошика немає: відновити можна лише з резервної копії.`,
			typeToConfirm: single?.type === 'folder' ? single.name : undefined,
			confirmLabel: 'Видалити',
		});
		if (!isConfirmed) {
			return;
		}
		remove.mutate(items.map(full), {
			onSuccess: ({ count }) => {
				setSelected(new Set());
				notify({ type: 'success', title: single ? `${single.name} видалено` : `Видалено: ${count}` });
			},
		});
	}

	async function uploadFiles(files: File[]) {
		if (files.length === 0 || path === null) {
			return;
		}
		const existing = new Set(listing?.entries.map((entry) => entry.name));
		const clashes = files.filter((file) => existing.has(file.name)).map((file) => file.name);
		const overwrite = clashes.length > 0;
		if (overwrite && !await confirm({ title: 'Замінити файли?', message: `У теці вже є: ${clashes.join(', ')}. Завантажені файли замінять їх.`, confirmLabel: 'Замінити' })) {
			return;
		}
		upload.mutate({ folder: path, files, overwrite }, {
			onSuccess: (count) => {
				setSelected(new Set(files.map((file) => file.name)));
				notify({ type: 'success', title: count === 1 ? `${files[0].name} завантажено` : `Завантажено файлів: ${count}` });
			},
		});
	}

	function submitName(name: string) {
		if (path === null || editing === null) {
			return;
		}
		const done = () => {
			setEditing(null);
			setSelected(new Set([name]));
			setAnchor(name);
		};
		if (editing.kind === 'rename') {
			if (name === editing.name) {
				setEditing(null);
				return;
			}
			rename.mutate({ path: joinPath(path, editing.name), name }, { onSuccess: done });
			return;
		}
		const kind = editing.kind;
		create.mutate({ kind, parent: path, name }, {
			onSuccess: ({ path: created }) => {
				done();
				if (kind === 'file') {
					void navigate(editorUrl(created));
				}
			},
		});
	}

	function handleKeyDown(event: React.KeyboardEvent) {
		if (event.target instanceof HTMLInputElement || editing !== null) {
			return;
		}
		const isCtrl = event.ctrlKey || event.metaKey;
		const key = event.key.toLowerCase();
		if (event.key === 'Delete') {
			void removeEntries(selectedEntries);
		} else if (event.key === 'F2' && selectedEntries.length === 1) {
			setEditing({ kind: 'rename', name: selectedEntries[0].name });
		} else if (event.key === 'Enter' && selectedEntries.length === 1) {
			open(selectedEntries[0]);
		} else if (event.key === 'Backspace' && listing?.parent) {
			go(listing.parent);
		} else if (event.key === 'Escape') {
			setSelected(new Set());
		} else if (isCtrl && key === 'a') {
			setSelected(new Set(entries.map((entry) => entry.name)));
		} else if (isCtrl && (key === 'c' || key === 'x') && selectedEntries.length > 0 && window.getSelection()?.isCollapsed !== false) {
			toClipboard(selectedEntries, key === 'x');
		} else if (isCtrl && key === 'v' && clipboard) {
			paste();
		} else {
			return;
		}
		event.preventDefault();
	}

	function handleDrop(event: React.DragEvent) {
		event.preventDefault();
		setIsDragging(false);
		void uploadFiles(Array.from(event.dataTransfer.files));
	}

	function handleDragOver(event: React.DragEvent) {
		if (event.dataTransfer.types.includes('Files')) {
			event.preventDefault();
			setIsDragging(true);
		}
	}

	function submitTypedPath(event: React.KeyboardEvent<HTMLInputElement>) {
		if (event.key === 'Escape') {
			setTypedPath(null);
		} else if (event.key === 'Enter' && typedPath !== null) {
			const target = typedPath.trim().replace(/(.)\/+$/, '$1');
			setTypedPath(null);
			if (target.startsWith('/')) {
				go(target);
			}
		}
	}

	function menuFor(entry: FileEntry): MenuEntry[] {
		const target = full(entry);
		const isFolder = isFolderLike(entry);
		const first: MenuEntry[] = isFolder
			? [{ icon: TbFolderOpen, label: 'Відкрити', onSelect: () => go(target) }, { icon: TbTerminal2, label: 'Термінал у цій теці', to: `/terminal?cwd=${encodeURIComponent(target)}` }]
			: isProbablyText(entry)
				? [{ icon: TbPencil, label: 'Редагувати', to: editorUrl(target) }, { icon: TbEye, label: 'Переглянути', to: editorUrl(target, true) }]
				: [];
		return [
			...first,
			{ icon: TbDownload, label: isFolder ? 'Завантажити як .tar.gz' : 'Завантажити', onSelect: () => startDownload(target), isDisabled: entry.type === 'other' },
			null,
			{ icon: TbCursorText, label: 'Перейменувати', onSelect: () => setEditing({ kind: 'rename', name: entry.name }) },
			{ icon: TbCopy, label: 'Копіювати', onSelect: () => toClipboard([entry], false) },
			{ icon: TbScissors, label: 'Вирізати', onSelect: () => toClipboard([entry], true) },
			null,
			{ icon: TbTrash, label: 'Видалити', onSelect: () => void removeEntries([entry]), isDanger: true },
		];
	}

	function nameEditorFor(name: string) {
		if (editing?.kind !== 'rename' || editing.name !== name) {
			return null;
		}
		return <NameInput initial={name} label={`Нове ім'я для ${name}`} isSaving={rename.isPending} onSubmit={submitName} onCancel={() => setEditing(null)} />;
	}

	const quickAccess = [
		...(home ? [{ title: 'Домашня тека', path: home, icon: TbHome }] : []),
		{ title: 'Сайти', path: '/var/www', icon: TbWorldWww },
		{ title: 'Сервіси та ігри', path: '/srv', icon: TbServer },
		{ title: 'Конфігурація', path: '/etc', icon: TbSettings },
		{ title: 'Логи', path: '/var/log', icon: TbLogs },
		{ title: 'Корінь', path: '/', icon: TbFolderSearch },
	];
	// The closest quick-access folder that holds the current one.
	const activeQuick = quickAccess.filter((item) => path === item.path || path?.startsWith(item.path === '/' ? '/' : `${item.path}/`)).sort((a, b) => b.path.length - a.path.length)[0]?.path;
	const segments = (path ?? '/').split('/').filter(Boolean);
	const folderCount = entries.filter(isFolderLike).length;
	const fileCount = entries.length - folderCount;
	const selectedSize = selectedEntries.reduce((sum, entry) => sum + (isFolderLike(entry) ? 0 : entry.size), 0);
	const disk = listing?.disk ?? null;
	const diskPercent = disk ? Math.round((disk.used / disk.total) * 100) : 0;
	const isBusy = copy.isPending || remove.isPending || upload.isPending || create.isPending || rename.isPending;
	const pasteTitle = clipboard ? `${clipboard.isMove ? 'Перемістити' : 'Скопіювати'} сюди: ${clipboard.paths.map(nameOf).join(', ')}` : '';
	const canPaste = clipboard !== null && !clipboard.paths.some((item) => parentOf(item) === path);
	const newEntry = editing?.kind === 'folder' || editing?.kind === 'file' ? editing.kind : null;
	const newEntryEditor = newEntry && <NameInput initial={newEntry === 'folder' ? 'нова-тека' : 'новий-файл.txt'} label={newEntry === 'folder' ? 'Назва нової теки' : 'Назва нового файлу'} isSaving={create.isPending} onSubmit={submitName} onCancel={() => setEditing(null)} />;
	const placeholderEntry: FileEntry = { name: '', type: newEntry === 'folder' ? 'folder' : 'file', isFolderLink: false, target: null, size: 0, modified: new Date().toISOString(), mode: '', owner: '', group: '' };

	let content: React.ReactNode;
	if (folder.isPending) {
		content = (
			<table className="table table-sm">
				<tbody>
					<SkeletonRows columns={6} rows={10} />
				</tbody>
			</table>
		);
	} else if (folder.isError) {
		content = <ErrorState title="Не вдалося відкрити теку" message={folder.error.message} onRetry={() => void folder.refetch()} />;
	} else if (entries.length === 0 && newEntry === null) {
		content = needle === ''
			? <EmptyState icon={TbFolderOpen} title="Тека порожня" description="Перетягніть сюди файли або створіть нову теку" />
			: <EmptyState icon={TbSearch} title="Нічого не знайдено" description={`У цій теці немає назв із «${query.trim()}»`} />;
	} else if (view === 'grid') {
		content = (
			<ul className="grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-1 p-3">
				{newEntry && <EntryTile entry={placeholderEntry} isSelected isCut={false} nameEditor={newEntryEditor} onClick={() => undefined} onOpen={() => undefined} />}
				{entries.map((entry) => <EntryTile key={entry.name} entry={entry} isSelected={selected.has(entry.name)} isCut={cutPaths.has(full(entry))} nameEditor={nameEditorFor(entry.name)} onClick={(event) => handleClick(entry, event)} onOpen={() => open(entry)} />)}
			</ul>
		);
	} else {
		content = (
			<table className="table table-sm table-pin-rows">
				<thead>
					<tr className="bg-base-300 text-base-content/50">
						<th className="w-8">
							<input type="checkbox" className="checkbox checkbox-xs" checked={entries.length > 0 && selectedEntries.length === entries.length} aria-label="Вибрати все" onChange={toggleAll} />
						</th>
						<SortHeader label="Ім'я" sortKey="name" sort={sort} onSort={changeSort} />
						<SortHeader label="Розмір" sortKey="size" sort={sort} onSort={changeSort} className="text-right" />
						<SortHeader label="Змінено" sortKey="modified" sort={sort} onSort={changeSort} />
						<th className="hidden lg:table-cell">Права</th>
						<th className="hidden xl:table-cell">Власник</th>
						<th className="w-10" />
					</tr>
				</thead>
				<tbody>
					{newEntry && <EntryRow entry={placeholderEntry} isSelected isCut={false} menu={[]} nameEditor={newEntryEditor} onClick={() => undefined} onToggle={() => undefined} onOpen={() => undefined} />}
					{entries.map((entry) => <EntryRow key={entry.name} entry={entry} isSelected={selected.has(entry.name)} isCut={cutPaths.has(full(entry))} menu={menuFor(entry)} nameEditor={nameEditorFor(entry.name)} onClick={(event) => handleClick(entry, event)} onToggle={() => toggle(entry.name)} onOpen={() => open(entry)} />)}
				</tbody>
			</table>
		);
	}

	const breadcrumbs = typedPath === null
		? (
				<div className="breadcrumbs flex-1 min-w-0 px-3 py-0 h-8 flex items-center rounded-field bg-base-300 font-mono text-sm cursor-text" title="Клацніть, щоб ввести шлях" onClick={(event) => event.target === event.currentTarget && setTypedPath(path ?? '/')}>
					<ul>
						<li><button className="hover:underline" onClick={() => go('/')}>/</button></li>
						{segments.map((segment, index) => (
							<li key={`${index}-${segment}`}>
								{index === segments.length - 1 ? <span className="text-base-content">{segment}</span> : <button className="text-base-content/60 hover:underline" onClick={() => go(`/${segments.slice(0, index + 1).join('/')}`)}>{segment}</button>}
							</li>
						))}
					</ul>
				</div>
			)
		: <input className="input input-sm flex-1 min-w-0 bg-base-300 font-mono" value={typedPath} aria-label="Шлях до теки" autoFocus onChange={(event) => setTypedPath(event.target.value)} onKeyDown={submitTypedPath} onBlur={() => setTypedPath(null)} />;

	return (
		<div className="bg-base-200 border-base-300 rounded-box h-full border p-4 flex flex-col min-h-0">
			<div className="flex flex-col flex-1 min-h-0 rounded-box border border-base-content/10 bg-base-300 overflow-hidden">
				<div className="flex items-center gap-2 p-2 bg-base-200/60">
					<div className="join">
						<button className="btn btn-neutral btn-sm btn-square join-item" aria-label="Назад" title="Назад" disabled={historyIndex === 0} onClick={() => void navigate(-1)}>
							<TbArrowLeft className="size-4" />
						</button>
						<button className="btn btn-neutral btn-sm btn-square join-item" aria-label="Вперед" title="Вперед" disabled={historyIndex >= furthest} onClick={() => void navigate(1)}>
							<TbArrowRight className="size-4" />
						</button>
						<button className="btn btn-neutral btn-sm btn-square join-item" aria-label="На рівень вище" title="На рівень вище (Backspace)" disabled={!listing?.parent} onClick={() => listing?.parent && go(listing.parent)}>
							<TbArrowUp className="size-4" />
						</button>
					</div>

					{breadcrumbs}

					<label className="input input-sm w-56 bg-base-300 hidden md:flex">
						<TbSearch className="size-4 opacity-50" />
						<input type="search" placeholder="Пошук у теці" value={query} onChange={(event) => setQuery(event.target.value)} />
					</label>

					<ToolbarButton label="Оновити" icon={TbRefresh} onClick={() => void folder.refetch()} />
				</div>

				<div className="flex flex-1 min-h-0">
					<nav className="hidden lg:flex flex-col w-52 shrink-0 p-2 border-r border-base-content/10" aria-label="Швидкий доступ">
						<span className="px-2 pb-1 text-xs text-base-content/50">Швидкий доступ</span>
						<ul className="menu w-full p-0 gap-1">
							{quickAccess.map((item) => (
								<li key={item.path}>
									<button className={item.path === activeQuick ? 'menu-active' : ''} onClick={() => go(item.path)}>
										<item.icon className="size-4" />
										{item.title}
									</button>
								</li>
							))}
						</ul>
					</nav>

					<div className="flex flex-col flex-1 min-w-0">
						<div className="flex flex-wrap items-center gap-2 px-3 py-2 border-b border-base-content/10">
							<button className="btn btn-primary btn-sm" disabled={path === null || upload.isPending} onClick={() => fileInput.current?.click()}>
								{upload.isPending ? <span className="loading loading-spinner loading-xs" /> : <TbUpload className="size-4" />}
								Завантажити
							</button>
							<input ref={fileInput} type="file" multiple hidden onChange={(event) => void uploadFiles(Array.from(event.target.files ?? [])).finally(() => (event.target.value = ''))} />
							<button className="btn btn-neutral btn-sm" disabled={!listing} onClick={() => setEditing({ kind: 'folder' })}>
								<TbFolderPlus className="size-4" />
								Нова тека
							</button>
							<button className="btn btn-neutral btn-sm btn-square" aria-label="Новий файл" title="Новий файл" disabled={!listing} onClick={() => setEditing({ kind: 'file' })}>
								<TbFilePlus className="size-4" />
							</button>
							<Link to={`/terminal?cwd=${encodeURIComponent(path ?? '/')}`} className="btn btn-neutral btn-sm btn-square" aria-label="Термінал у цій теці" title="Термінал у цій теці">
								<TbTerminal2 className="size-4" />
							</Link>

							{clipboard && (
								<div className="join">
									<button className="btn btn-neutral btn-sm join-item" title={canPaste ? pasteTitle : 'Це та сама тека: відкрийте теку призначення'} disabled={!canPaste || copy.isPending} onClick={paste}>
										{copy.isPending ? <span className="loading loading-spinner loading-xs" /> : <TbClipboard className="size-4" />}
										{`Вставити (${clipboard.paths.length})`}
									</button>
									<button className="btn btn-neutral btn-sm btn-square join-item" aria-label="Очистити буфер" title="Очистити буфер" onClick={() => setClipboard(null)}>
										<TbX className="size-4" />
									</button>
								</div>
							)}

							{selectedEntries.length > 0 && (
								<>
									<div className="divider divider-horizontal mx-0" />
									<span className="text-sm text-base-content/60 whitespace-nowrap">{`${selectedEntries.length} вибрано`}</span>
									<ToolbarButton label={selectedEntries.length === 1 ? 'Завантажити на комп\'ютер' : 'Завантажити можна по одному'} icon={TbDownload} isDisabled={selectedEntries.length !== 1 || selectedEntries[0].type === 'other'} onClick={() => startDownload(full(selectedEntries[0]))} />
									<ToolbarButton label="Копіювати (Ctrl+C)" icon={TbCopy} onClick={() => toClipboard(selectedEntries, false)} />
									<ToolbarButton label="Вирізати (Ctrl+X)" icon={TbScissors} onClick={() => toClipboard(selectedEntries, true)} />
									<ToolbarButton label="Видалити (Delete)" icon={TbTrash} isDisabled={remove.isPending} onClick={() => void removeEntries(selectedEntries)} />
								</>
							)}

							<div className="join ml-auto">
								<button className={`btn btn-sm btn-square join-item ${view === 'list' ? 'btn-active' : ''}`} aria-label="Список" title="Список" aria-pressed={view === 'list'} onClick={() => setView('list')}>
									<TbList className="size-4" />
								</button>
								<button className={`btn btn-sm btn-square join-item ${view === 'grid' ? 'btn-active' : ''}`} aria-label="Плитка" title="Плитка" aria-pressed={view === 'grid'} onClick={() => setView('grid')}>
									<TbLayoutGrid className="size-4" />
								</button>
							</div>
						</div>

						<div className={`relative flex-1 min-h-0 overflow-auto outline-none ${isDragging ? 'ring-2 ring-inset ring-primary bg-primary/5' : ''}`} tabIndex={0} aria-label="Вміст теки" onKeyDown={handleKeyDown} onDragOver={handleDragOver} onDragLeave={() => setIsDragging(false)} onDrop={handleDrop} onClick={(event) => event.target === event.currentTarget && setSelected(new Set())}>
							{content}
						</div>
					</div>
				</div>

				<footer className="flex items-center gap-4 px-4 h-8 border-t border-base-content/10 text-xs text-base-content/60">
					<span className="whitespace-nowrap">{`Тек: ${folderCount} · файлів: ${fileCount}${needle && listing ? ` (знайдено серед ${listing.entries.length})` : ''}`}</span>
					{selectedEntries.length > 0 && <span className="whitespace-nowrap">{`Вибрано ${selectedEntries.length}${selectedSize > 0 ? `, ${formatBytes(selectedSize)}` : ''}`}</span>}
					{listing?.isTruncated && <span className="text-warning truncate">Показано лише перші 5000 записів</span>}
					{isBusy && <span className="loading loading-spinner loading-xs" aria-label="Виконується" />}
					{disk && (
						<span className="flex items-center gap-2 ml-auto whitespace-nowrap">
							{`Диск: ${formatBytes(disk.used)} з ${formatBytes(disk.total)}`}
							<progress className={`progress w-24 ${diskPercent >= 90 ? 'progress-error' : diskPercent >= 75 ? 'progress-warning' : 'progress-primary'}`} value={diskPercent} max={100} />
						</span>
					)}
				</footer>
			</div>
		</div>
	);
}
