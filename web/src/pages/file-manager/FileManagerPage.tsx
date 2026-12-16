import type { IconType } from 'react-icons';
import { TbArrowLeft, TbArrowRight, TbArrowUp, TbDownload, TbFile, TbFileCode, TbFileText, TbFileZip, TbFolderFilled, TbFolderPlus, TbHome, TbLayoutGrid, TbList, TbLogs, TbPhoto, TbRefresh, TbSearch, TbSettings, TbTrash, TbUpload, TbWorldWww } from 'react-icons/tb';
import EntryActionsMenu from './EntryActionsMenu';

// Static mock data: the page is design-only for now, there is no backend connection yet.
interface Entry {
	name: string;
	type: 'folder' | 'file';
	size?: number;
	modified: string;
	permissions: string;
	owner: string;
}

const path = ['var', 'www', 'example.com'];

const entries: Entry[] = [
	{ name: 'assets', type: 'folder', modified: '14.12.2026 09:12', permissions: 'drwxr-xr-x', owner: 'www-data' },
	{ name: 'config', type: 'folder', modified: '02.12.2026 16:40', permissions: 'drwxr-x---', owner: 'www-data' },
	{ name: 'node_modules', type: 'folder', modified: '14.12.2026 09:10', permissions: 'drwxr-xr-x', owner: 'deploy' },
	{ name: 'public', type: 'folder', modified: '14.12.2026 09:12', permissions: 'drwxr-xr-x', owner: 'www-data' },
	{ name: '.env', type: 'file', size: 812, modified: '02.12.2026 16:41', permissions: '-rw-------', owner: 'deploy' },
	{ name: 'index.js', type: 'file', size: 4_382, modified: '14.12.2026 09:11', permissions: '-rw-r--r--', owner: 'deploy' },
	{ name: 'package.json', type: 'file', size: 1_204, modified: '14.12.2026 09:10', permissions: '-rw-r--r--', owner: 'deploy' },
	{ name: 'README.md', type: 'file', size: 2_960, modified: '28.11.2026 11:03', permissions: '-rw-r--r--', owner: 'deploy' },
	{ name: 'logo.png', type: 'file', size: 48_211, modified: '20.11.2026 14:27', permissions: '-rw-r--r--', owner: 'www-data' },
	{ name: 'backup-2026-12-01.tar.gz', type: 'file', size: 184_320_000, modified: '01.12.2026 03:00', permissions: '-rw-r-----', owner: 'root' },
];

const selectedName = 'index.js';

const quickAccess = [
	{ title: 'Домашня тека', path: '/root', icon: TbHome },
	{ title: 'Сайти', path: '/var/www', icon: TbWorldWww },
	{ title: 'Конфігурація', path: '/etc', icon: TbSettings },
	{ title: 'Логи', path: '/var/log', icon: TbLogs },
];

const extensionIcons: Record<string, IconType> = {
	js: TbFileCode,
	ts: TbFileCode,
	php: TbFileCode,
	json: TbFileCode,
	md: TbFileText,
	txt: TbFileText,
	env: TbFileText,
	conf: TbFileText,
	png: TbPhoto,
	jpg: TbPhoto,
	svg: TbPhoto,
	gz: TbFileZip,
	zip: TbFileZip,
};

function getIcon(entry: Entry): IconType {
	if (entry.type === 'folder') {
		return TbFolderFilled;
	}
	const extension = entry.name.split('.').pop()?.toLowerCase() ?? '';
	return extensionIcons[extension] ?? TbFile;
}

const editableExtensions = new Set(['js', 'ts', 'json', 'md', 'txt', 'env', 'conf', 'php', 'yml', 'yaml']);

// Text files can be viewed and edited in the editor (/file-manager/edit); binary files cannot.
function isEditable(entry: Entry): boolean {
	return entry.type === 'file' && editableExtensions.has(entry.name.split('.').pop()?.toLowerCase() ?? '');
}

function formatSize(bytes: number): string {
	const units = ['Б', 'КБ', 'МБ', 'ГБ'];
	let value = bytes;
	let unit = 0;
	while (value >= 1024 && unit < units.length - 1) {
		value /= 1024;
		unit++;
	}
	return `${unit === 0 ? value : value.toFixed(1)} ${units[unit]}`;
}

function ToolbarButton({ label, icon: Icon }: { label: string; icon: IconType }) {
	return (
		<button className="btn btn-neutral btn-sm btn-square" aria-label={label} title={label}>
			<Icon className="size-4" />
		</button>
	);
}

function EntryIcon({ icon: Icon, className }: { icon: IconType; className: string }) {
	return <Icon className={className} />;
}

function EntryRow({ entry }: { entry: Entry }) {
	const isSelected = entry.name === selectedName;

	return (
		<tr className={`group cursor-pointer ${isSelected ? 'bg-primary/15' : 'hover:bg-base-content/5'}`}>
			<td className="w-8">
				<input type="checkbox" className="checkbox checkbox-xs" defaultChecked={isSelected} aria-label={`Вибрати ${entry.name}`} />
			</td>
			<td>
				<span className="flex items-center gap-2">
					<EntryIcon icon={getIcon(entry)} className={`size-4 shrink-0 ${entry.type === 'folder' ? 'text-warning' : 'text-base-content/60'}`} />
					<span className="truncate">{entry.name}</span>
				</span>
			</td>
			<td className="text-right tabular-nums text-base-content/70">{entry.size === undefined ? '—' : formatSize(entry.size)}</td>
			<td className="tabular-nums text-base-content/70">{entry.modified}</td>
			<td className="font-mono text-xs text-base-content/70">{entry.permissions}</td>
			<td className="text-base-content/70">{entry.owner}</td>
			<td className="w-10">
				<EntryActionsMenu name={entry.name} path={`/${path.join('/')}/${entry.name}`} isFolder={entry.type === 'folder'} isEditable={isEditable(entry)} />
			</td>
		</tr>
	);
}

export default function FileManagerPage() {
	const folderCount = entries.filter((entry) => entry.type === 'folder').length;
	const fileCount = entries.length - folderCount;
	const totalSize = entries.reduce((sum, entry) => sum + (entry.size ?? 0), 0);

	return (
		<div className="bg-base-200 border-base-300 rounded-box h-full border p-4 flex flex-col min-h-0">
			<div className="flex flex-col flex-1 min-h-0 rounded-box border border-base-content/10 bg-base-300 overflow-hidden">
				<div className="flex items-center gap-2 p-2 bg-base-200/60">
					<div className="join">
						<button className="btn btn-neutral btn-sm btn-square join-item" aria-label="Назад" title="Назад">
							<TbArrowLeft className="size-4" />
						</button>
						<button className="btn btn-neutral btn-sm btn-square join-item" aria-label="Вперед" title="Вперед" disabled>
							<TbArrowRight className="size-4" />
						</button>
						<button className="btn btn-neutral btn-sm btn-square join-item" aria-label="На рівень вище" title="На рівень вище">
							<TbArrowUp className="size-4" />
						</button>
					</div>

					<div className="breadcrumbs flex-1 min-w-0 px-3 py-0 h-8 flex items-center rounded-field bg-base-300 font-mono text-sm">
						<ul>
							<li><a>/</a></li>
							{path.map((segment, index) => (
								<li key={segment}>
									{index === path.length - 1 ? <span>{segment}</span> : <a>{segment}</a>}
								</li>
							))}
						</ul>
					</div>

					<label className="input input-sm w-56 bg-base-300">
						<TbSearch className="size-4 opacity-50" />
						<input type="search" placeholder="Пошук у теці" />
					</label>

					<ToolbarButton label="Оновити" icon={TbRefresh} />
				</div>

				<div className="flex flex-1 min-h-0">
					<nav className="hidden lg:flex flex-col w-52 shrink-0 p-2 border-r border-base-content/10" aria-label="Швидкий доступ">
						<span className="px-2 pb-1 text-xs text-base-content/50">Швидкий доступ</span>
						<ul className="menu w-full p-0 gap-1">
							{quickAccess.map((item) => (
								<li key={item.path}>
									<a className={item.path === '/var/www' ? 'menu-active' : ''}>
										<item.icon className="size-4" />
										{item.title}
									</a>
								</li>
							))}
						</ul>
					</nav>

					<div className="flex flex-col flex-1 min-w-0">
						<div className="flex items-center gap-2 px-3 py-2 border-b border-base-content/10">
							<button className="btn btn-primary btn-sm">
								<TbUpload className="size-4" />
								Завантажити
							</button>
							<button className="btn btn-neutral btn-sm">
								<TbFolderPlus className="size-4" />
								Нова тека
							</button>

							<div className="divider divider-horizontal mx-1" />

							<span className="text-sm text-base-content/60">1 вибрано</span>
							<ToolbarButton label="Завантажити на комп'ютер" icon={TbDownload} />
							<ToolbarButton label="Видалити" icon={TbTrash} />

							<div className="join ml-auto">
								<button className="btn btn-sm btn-square join-item btn-active" aria-label="Список" title="Список" aria-pressed="true">
									<TbList className="size-4" />
								</button>
								<button className="btn btn-sm btn-square join-item" aria-label="Плитка" title="Плитка" aria-pressed="false">
									<TbLayoutGrid className="size-4" />
								</button>
							</div>
						</div>

						<div className="flex-1 min-h-0 overflow-auto">
							<table className="table table-sm table-pin-rows">
								<thead>
									<tr className="bg-base-300 text-base-content/50">
										<th className="w-8">
											<input type="checkbox" className="checkbox checkbox-xs" aria-label="Вибрати все" />
										</th>
										<th>Ім'я</th>
										<th className="text-right">Розмір</th>
										<th>Змінено</th>
										<th>Права</th>
										<th>Власник</th>
										<th className="w-10" />
									</tr>
								</thead>
								<tbody>
									{entries.map((entry) => <EntryRow key={entry.name} entry={entry} />)}
								</tbody>
							</table>
						</div>
					</div>
				</div>

				<footer className="flex items-center gap-4 px-4 h-8 border-t border-base-content/10 text-xs text-base-content/60">
					<span>{folderCount} тек, {fileCount} файлів</span>
					<span>{formatSize(totalSize)}</span>
					<span className="flex items-center gap-2 ml-auto">
						Диск: 61 ГБ з 80 ГБ
						<progress className="progress progress-warning w-24" value={77} max={100} />
					</span>
				</footer>
			</div>
		</div>
	);
}
