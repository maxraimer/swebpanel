import type { IconType } from 'react-icons';
import { TbArrowLeft, TbBrandJavascript, TbEye, TbPencil, TbChevronDown, TbChevronRight, TbDeviceFloppy, TbFile, TbFileText, TbFolderFilled, TbFolderOpen, TbGitBranch, TbJson, TbSearch, TbSettings, TbX } from 'react-icons/tb';
import { Link, useSearchParams } from 'react-router';

// Design-only: static file content and a tiny highlighter for the mockup.
// The real editor will be Monaco (the VS Code editor) or CodeMirror 6.
interface TreeItem {
	name: string;
	type: 'folder' | 'file';
	depth: number;
	isOpen?: boolean;
	isActive?: boolean;
	isDimmed?: boolean;
}

const tree: TreeItem[] = [
	{ name: 'assets', type: 'folder', depth: 0 },
	{ name: 'config', type: 'folder', depth: 0, isOpen: true },
	{ name: 'app.json', type: 'file', depth: 1 },
	{ name: 'nginx.conf', type: 'file', depth: 1 },
	{ name: 'node_modules', type: 'folder', depth: 0, isDimmed: true },
	{ name: 'public', type: 'folder', depth: 0 },
	{ name: '.env', type: 'file', depth: 0 },
	{ name: 'index.js', type: 'file', depth: 0, isActive: true },
	{ name: 'package.json', type: 'file', depth: 0 },
	{ name: 'README.md', type: 'file', depth: 0 },
];

const tabs = [
	{ name: 'index.js', isActive: true, isModified: true },
	{ name: 'package.json', isActive: false, isModified: false },
	{ name: 'app.json', isActive: false, isModified: false },
];

const code = `import express from 'express';
import { Pool } from 'pg';

// Database connection (DATABASE_URL comes from .env)
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const app = express();
const port = Number(process.env.PORT ?? 4000);

app.use(express.json());

app.get('/api/health', async (req, res) => {
  const { rows } = await pool.query('SELECT 1 AS ok');
  res.json({ status: 'ok', db: rows[0].ok === 1 });
});

app.get('/api/projects', async (req, res) => {
  const { rows } = await pool.query('SELECT id, name, domain FROM projects ORDER BY name');
  res.json(rows);
});

app.listen(port, '127.0.0.1', () => {
  console.log(\`API listening on http://127.0.0.1:\${port}\`);
});`;

const activeLine = 12;

const keywords = new Set(['import', 'from', 'const', 'let', 'async', 'await', 'return', 'new', 'true', 'false', 'null']);
const tokenPattern = /(\/\/.*$)|('[^']*'|"[^"]*"|`[^`]*`)|(\b\d+\b)|([A-Za-z_$][\w$]*)(?=\s*\()|([A-Za-z_$][\w$]*)|(\s+|.)/g;

function highlight(line: string): { text: string; className: string }[] {
	const tokens: { text: string; className: string }[] = [];
	for (const match of line.matchAll(tokenPattern)) {
		const [text, comment, string, number, call, word] = match;
		let className = '';
		if (comment) {
			className = 'text-base-content/40 italic';
		} else if (string) {
			className = 'text-success';
		} else if (number) {
			className = 'text-warning';
		} else if (call) {
			className = 'text-info';
		} else if (word && keywords.has(word)) {
			className = 'text-secondary';
		}
		tokens.push({ text, className });
	}
	return tokens;
}

const fileIcons: Record<string, IconType> = {
	js: TbBrandJavascript,
	json: TbJson,
	md: TbFileText,
	env: TbSettings,
	conf: TbSettings,
};

function FileIcon({ name, className }: { name: string; className: string }) {
	const Icon = fileIcons[name.split('.').pop() ?? ''] ?? TbFile;
	return <Icon className={className} />;
}

function TreeRow({ item }: { item: TreeItem }) {
	const isFolder = item.type === 'folder';
	const Chevron = item.isOpen ? TbChevronDown : TbChevronRight;
	const FolderIcon = item.isOpen ? TbFolderOpen : TbFolderFilled;

	return (
		<li>
			<button className={`flex items-center gap-1.5 w-full h-6 pr-2 text-left text-sm rounded-field ${item.isActive ? 'bg-primary/20 text-base-content' : 'hover:bg-base-content/5'} ${item.isDimmed ? 'text-base-content/40' : ''}`} style={{ paddingLeft: `${0.5 + item.depth * 0.75}rem` }}>
				{isFolder ? <Chevron className="size-3.5 shrink-0 text-base-content/50" /> : <span className="size-3.5 shrink-0" />}
				{isFolder ? <FolderIcon className="size-4 shrink-0 text-warning" /> : <FileIcon name={item.name} className="size-4 shrink-0 text-base-content/60" />}
				<span className="truncate">{item.name}</span>
			</button>
		</li>
	);
}

export default function FileEditorPage() {
	const [searchParams] = useSearchParams();
	const path = searchParams.get('path') ?? '/var/www/example.com/index.js';
	const segments = path.split('/').filter(Boolean);
	const directory = `/${segments.slice(0, -1).join('/')}`;
	const lines = code.split('\n');
	const isReadOnly = searchParams.get('mode') === 'view';
	const editUrl = `/file-manager/edit?path=${encodeURIComponent(path)}`;

	return (
		<div className="bg-base-200 border-base-300 rounded-box h-full border p-4 flex flex-col min-h-0">
			<div className="flex flex-col flex-1 min-h-0 rounded-box border border-base-content/10 bg-base-300 overflow-hidden">
				<header className="flex items-center gap-3 p-2 bg-base-200/60">
					<Link to={`/file-manager?path=${encodeURIComponent(directory)}`} className="btn btn-neutral btn-sm btn-square" aria-label="Назад до файлового менеджера" title="Назад до файлового менеджера">
						<TbArrowLeft className="size-4" />
					</Link>
					{isReadOnly && (
						<span className="badge badge-soft badge-info badge-sm shrink-0">
							<TbEye className="size-3.5" />
							Лише перегляд
						</span>
					)}
					<nav className="breadcrumbs flex-1 min-w-0 py-0 font-mono text-sm" aria-label="Шлях до файлу">
						<ul>
							{segments.map((segment, index) => (
								<li key={`${index}-${segment}`}>
									{index === segments.length - 1 ? <span className="text-base-content">{segment}</span> : <Link to={`/file-manager?path=${encodeURIComponent(`/${segments.slice(0, index + 1).join('/')}`)}`} className="text-base-content/50">{segment}</Link>}
								</li>
							))}
						</ul>
					</nav>
					<button className="btn btn-neutral btn-sm btn-square" aria-label="Пошук і заміна" title="Пошук і заміна (Ctrl+F)">
						<TbSearch className="size-4" />
					</button>
					{isReadOnly
						? (
								<Link to={editUrl} className="btn btn-neutral btn-sm">
									<TbPencil className="size-4" />
									Редагувати
								</Link>
							)
						: (
								<button className="btn btn-primary btn-sm">
									<TbDeviceFloppy className="size-4" />
									Зберегти
									<kbd className="kbd kbd-xs bg-transparent border-primary-content/30 text-primary-content/80">Ctrl S</kbd>
								</button>
							)}
				</header>

				<div className="flex flex-1 min-h-0">
					<aside className="hidden md:flex flex-col w-60 shrink-0 border-r border-base-content/10" aria-label="Провідник">
						<div className="flex items-center justify-between px-3 h-9 text-xs font-semibold uppercase tracking-wide text-base-content/50">
							Провідник
						</div>
						<div className="px-3 pb-1 text-xs font-semibold font-mono truncate">{segments.at(-2) ?? '/'}</div>
						<ul className="flex-1 min-h-0 overflow-auto px-1 pb-2">
							{tree.map((item) => <TreeRow key={`${item.depth}-${item.name}`} item={item} />)}
						</ul>
					</aside>

					<div className="flex flex-col flex-1 min-w-0">
						<div role="tablist" className="flex items-end h-9 bg-base-200/60 overflow-x-auto">
							{tabs.map((tab) => (
								<div key={tab.name} role="tab" aria-selected={tab.isActive} className={`group flex shrink-0 items-center gap-2 h-full pl-3 pr-1.5 text-sm border-r border-base-content/10 cursor-pointer ${tab.isActive ? 'bg-base-300 text-base-content border-t-2 border-t-primary' : 'text-base-content/60 hover:bg-base-300/50'}`}>
									<FileIcon name={tab.name} className="size-4 text-base-content/60" />
									<span>{tab.name}</span>
									<button className="btn btn-ghost btn-xs btn-square" aria-label={`Закрити ${tab.name}`}>
										{tab.isModified && !isReadOnly ? <span className="size-2 rounded-full bg-base-content/70 group-hover:hidden" /> : null}
										<TbX className={`size-3 ${tab.isModified && !isReadOnly ? 'hidden group-hover:block' : 'opacity-0 group-hover:opacity-100'}`} />
									</button>
								</div>
							))}
						</div>

						<div className="flex-1 min-h-0 overflow-auto py-2 font-mono text-sm leading-6">
							{lines.map((line, index) => {
								const number = index + 1;
								const isActive = number === activeLine;
								return (
									<div key={number} className={`flex ${isActive ? 'bg-base-content/5' : ''}`}>
										<span className={`w-14 shrink-0 pr-4 text-right select-none tabular-nums ${isActive ? 'text-base-content/80' : 'text-base-content/30'}`}>{number}</span>
										<span className="whitespace-pre">
											{highlight(line).map((token, tokenIndex) => <span key={tokenIndex} className={token.className}>{token.text}</span>)}
											{isActive && !isReadOnly && <span className="inline-block w-0.5 h-5 align-text-bottom bg-primary animate-pulse" />}
										</span>
									</div>
								);
							})}
						</div>
					</div>
				</div>

				<footer className={`flex items-center gap-4 px-3 h-7 text-xs text-base-content/70 ${isReadOnly ? 'bg-base-content/5' : 'bg-primary/15'}`}>
					<span className="flex items-center gap-1">
						<TbGitBranch className="size-3.5" />
						main
					</span>
					{isReadOnly ? <span className="text-info">Лише читання</span> : <span className="text-warning">● Не збережено</span>}
					<span className="ml-auto tabular-nums">
						{'Рядок '}
						{activeLine}
						{', стовпець 54'}
					</span>
					<span>Пробіли: 2</span>
					<span>UTF-8</span>
					<span>LF</span>
					<span>JavaScript</span>
					<span className="font-mono">deploy · -rw-r--r--</span>
				</footer>
			</div>
		</div>
	);
}
