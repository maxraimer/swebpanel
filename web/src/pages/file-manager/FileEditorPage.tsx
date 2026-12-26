import { useEffect, useState } from 'react';
import type { IconType } from 'react-icons';
import { TbAlertTriangle, TbArrowLeft, TbDeviceFloppy, TbDownload, TbEye, TbFileOff, TbPencil, TbRefresh } from 'react-icons/tb';
import { Link, useNavigate, useSearchParams } from 'react-router';
import type { FileContent } from 'swebpanel-shared';
import { ApiError } from '../../api/ApiError';
import { downloadUrl, useFileContent, useFolder, useSaveFile } from '../../api/files';
import CodeArea from '../../components/CodeArea';
import { useConfirm } from '../../components/confirm/context';
import { useNotify } from '../../components/notifications/context';
import EmptyState from '../../components/states/EmptyState';
import ErrorState from '../../components/states/ErrorState';
import { formatBytes } from '../../utils/format';
import { editorUrl, entryIcon, folderUrl, isFolderLike, joinPath, languageOf, nameOf, parentOf } from './fileTypes';

function EntryIcon({ icon: Icon, className }: { icon: IconType; className: string }) {
	return <Icon className={className} />;
}

// The other files of the folder, to switch between a project's configs quickly.
function Siblings({ directory, current, onOpen }: { directory: string; current: string; onOpen: (url: string) => void }) {
	const folder = useFolder(directory);
	const entries = (folder.data?.entries ?? []).toSorted((a, b) => Number(isFolderLike(b)) - Number(isFolderLike(a)) || a.name.localeCompare(b.name, 'uk', { numeric: true }));

	return (
		<aside className="hidden md:flex flex-col w-60 shrink-0 border-r border-base-content/10" aria-label="Файли теки">
			<div className="px-3 h-9 flex items-center text-xs font-semibold uppercase tracking-wide text-base-content/50">Тека</div>
			<div className="px-3 pb-1 text-xs font-semibold font-mono truncate" title={directory}>{nameOf(directory)}</div>
			<ul className="flex-1 min-h-0 overflow-auto px-1 pb-2">
				{folder.isPending && <li className="px-2 py-1"><span className="skeleton h-3 w-32 block" /></li>}
				{entries.map((entry) => {
					const path = joinPath(directory, entry.name);
					const isFolder = isFolderLike(entry);
					const isActive = path === current;
					const itemClass = `flex items-center gap-1.5 w-full h-6 px-2 text-left text-sm rounded-field ${isActive ? 'bg-primary/20 text-base-content' : 'hover:bg-base-content/5'} ${entry.name.startsWith('.') ? 'text-base-content/60' : ''}`;
					return (
						<li key={entry.name}>
							<button className={itemClass} title={entry.name} onClick={() => !isActive && onOpen(isFolder ? folderUrl(path) : editorUrl(path))}>
								<EntryIcon icon={entryIcon(entry)} className={`size-4 shrink-0 ${isFolder ? 'text-warning' : 'text-base-content/60'}`} />
								<span className="truncate">{entry.name}</span>
							</button>
						</li>
					);
				})}
			</ul>
		</aside>
	);
}

function Unreadable({ file }: { file: FileContent }) {
	const description = file.isBinary ? 'Це двійковий файл (зображення, архів, база даних…): його можна лише завантажити' : `Файл має ${formatBytes(file.size)}, редактор відкриває файли до 2 МБ. Великі логи зручніше дивитися в терміналі (less, tail)`;
	const action = (
		<a href={downloadUrl(file.path)} download className="btn btn-neutral btn-sm">
			<TbDownload className="size-4" />
			Завантажити
		</a>
	);
	return <EmptyState icon={TbFileOff} title={file.isBinary ? 'Не текстовий файл' : 'Завеликий файл'} description={description} action={action} />;
}

function Editor({ path, isReadOnly }: { path: string; isReadOnly: boolean }) {
	const file = useFileContent(path);
	const save = useSaveFile();
	const navigate = useNavigate();
	const confirm = useConfirm();
	const notify = useNotify();
	// What was typed; null — the same as on disk.
	const [draft, setDraft] = useState<string | null>(null);
	const directory = parentOf(path);
	const name = nameOf(path);
	const segments = path.split('/').filter(Boolean);
	const loaded = file.data;
	const value = draft ?? loaded?.content ?? '';
	const isDirty = loaded !== undefined && draft !== null && draft !== loaded.content;
	const isConflict = save.error instanceof ApiError && save.error.code === 'CONFLICT';

	// Closing the browser tab with unsaved changes asks first.
	useEffect(() => {
		if (!isDirty) {
			return;
		}
		const warn = (event: BeforeUnloadEvent) => event.preventDefault();
		window.addEventListener('beforeunload', warn);
		return () => window.removeEventListener('beforeunload', warn);
	}, [isDirty]);

	async function leave(url: string) {
		if (isDirty && !await confirm({ title: 'Закрити без збереження?', message: `Зміни у ${name} буде втрачено.`, confirmLabel: 'Закрити' })) {
			return;
		}
		void navigate(url);
	}

	// expectedModified: null overwrites whatever is on disk now.
	function store(expectedModified: string | null) {
		if (!loaded || isReadOnly) {
			return;
		}
		const content = value;
		save.mutate({ path, content, expectedModified }, {
			onSuccess: (saved) => {
				setDraft((current) => (current === saved.content ? null : current));
				notify({ type: 'success', title: `${name} збережено` });
			},
		});
	}

	async function reloadFromDisk() {
		if (!await confirm({ title: 'Відкрити версію з диска?', message: 'Ваші незбережені зміни буде втрачено. Щоб їх зберегти, спершу скопіюйте текст.', confirmLabel: 'Відкрити з диска' })) {
			return;
		}
		save.reset();
		setDraft(null);
		void file.refetch();
	}

	function handleKeyDown(event: React.KeyboardEvent) {
		if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
			event.preventDefault();
			if (isDirty && !save.isPending) {
				store(loaded?.modified ?? null);
			}
		}
	}

	let body: React.ReactNode;
	if (file.isPending) {
		body = (
			<div className="flex flex-col gap-2 p-4">
				{Array.from({ length: 12 }, (_, index) => <span key={index} className="skeleton h-3 block" style={{ width: `${30 + ((index * 37) % 60)}%` }} />)}
			</div>
		);
	} else if (file.isError) {
		body = <ErrorState title="Не вдалося відкрити файл" message={file.error.message} onRetry={() => void file.refetch()} />;
	} else if (file.data.isBinary || file.data.isTooLarge) {
		body = <Unreadable file={file.data} />;
	} else {
		body = <CodeArea value={value} label={`Вміст ${name}`} readOnly={isReadOnly} onChange={setDraft} />;
	}

	const lineEnding = value.includes('\r\n') ? 'CRLF' : 'LF';
	const status = isReadOnly ? <span className="text-info">Лише читання</span> : isDirty ? <span className="text-warning">● Не збережено</span> : <span>Збережено</span>;
	const saveButton = isReadOnly
		? (
				<Link to={editorUrl(path)} className="btn btn-neutral btn-sm">
					<TbPencil className="size-4" />
					Редагувати
				</Link>
			)
		: (
				<button className="btn btn-primary btn-sm" disabled={!isDirty || save.isPending} onClick={() => store(loaded?.modified ?? null)}>
					{save.isPending ? <span className="loading loading-spinner loading-xs" /> : <TbDeviceFloppy className="size-4" />}
					Зберегти
					<kbd className="kbd kbd-xs bg-transparent border-primary-content/30 text-primary-content/80">Ctrl S</kbd>
				</button>
			);

	return (
		<div className="bg-base-200 border-base-300 rounded-box h-full border p-4 flex flex-col min-h-0" onKeyDown={handleKeyDown}>
			<div className="flex flex-col flex-1 min-h-0 rounded-box border border-base-content/10 bg-base-300 overflow-hidden">
				<header className="flex items-center gap-3 p-2 bg-base-200/60">
					<button className="btn btn-neutral btn-sm btn-square" aria-label="Назад до файлового менеджера" title="Назад до файлового менеджера" onClick={() => void leave(folderUrl(directory))}>
						<TbArrowLeft className="size-4" />
					</button>
					{isReadOnly && (
						<span className="badge badge-soft badge-info badge-sm shrink-0">
							<TbEye className="size-3.5" />
							Лише перегляд
						</span>
					)}
					<nav className="breadcrumbs flex-1 min-w-0 py-0 font-mono text-sm" aria-label="Шлях до файлу">
						<ul>
							<li><button className="text-base-content/50 hover:underline" onClick={() => void leave(folderUrl('/'))}>/</button></li>
							{segments.map((segment, index) => (
								<li key={`${index}-${segment}`}>
									{index === segments.length - 1 ? <span className="text-base-content">{segment}</span> : <button className="text-base-content/50 hover:underline" onClick={() => void leave(folderUrl(`/${segments.slice(0, index + 1).join('/')}`))}>{segment}</button>}
								</li>
							))}
						</ul>
					</nav>
					<a href={downloadUrl(path)} download className="btn btn-neutral btn-sm btn-square" aria-label="Завантажити файл" title="Завантажити файл">
						<TbDownload className="size-4" />
					</a>
					{saveButton}
				</header>

				{isConflict && (
					<div role="alert" className="alert alert-warning alert-soft rounded-none py-2">
						<TbAlertTriangle className="size-5" />
						<span className="text-sm">Файл на диску змінився після того, як ви його відкрили (деплой, інша вкладка чи хтось у терміналі).</span>
						<div className="flex gap-2">
							<button className="btn btn-sm btn-ghost" onClick={() => void reloadFromDisk()}>
								<TbRefresh className="size-4" />
								Відкрити з диска
							</button>
							<button className="btn btn-sm btn-warning" onClick={() => store(null)}>Перезаписати</button>
						</div>
					</div>
				)}

				<div className="flex flex-1 min-h-0">
					<Siblings directory={directory} current={path} onOpen={(url) => void leave(url)} />
					<div className="flex flex-col flex-1 min-w-0">{body}</div>
				</div>

				<footer className={`flex items-center gap-4 px-3 h-7 text-xs text-base-content/70 ${isReadOnly || !isDirty ? 'bg-base-content/5' : 'bg-primary/15'}`}>
					{status}
					{loaded && <span className="tabular-nums">{`${value.split('\n').length} рядків · ${formatBytes(new TextEncoder().encode(value).length)}`}</span>}
					<span className="ml-auto">UTF-8</span>
					<span>{lineEnding}</span>
					<span>{languageOf(name)}</span>
					{loaded && <span className="font-mono">{`${loaded.owner} · ${loaded.mode}`}</span>}
				</footer>
			</div>
		</div>
	);
}

export default function FileEditorPage() {
	const [searchParams] = useSearchParams();
	const path = searchParams.get('path');
	if (path === null || !path.startsWith('/')) {
		const action = <Link to="/file-manager" className="btn btn-neutral btn-sm">Відкрити файловий менеджер</Link>;
		return (
			<div className="bg-base-200 border-base-300 rounded-box h-full border p-4">
				<EmptyState icon={TbFileOff} title="Файл не вибрано" description="Відкрийте файл у файловому менеджері" action={action} />
			</div>
		);
	}
	// A new file is a new editor: nothing typed carries over.
	return <Editor key={path} path={path} isReadOnly={searchParams.get('mode') === 'view'} />;
}
