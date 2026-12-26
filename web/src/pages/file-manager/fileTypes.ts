import type { IconType } from 'react-icons';
import { TbBrandDocker, TbBrandJavascript, TbBrandPhp, TbBrandPython, TbBrandTypescript, TbDatabase, TbFile, TbFileCode, TbFileText, TbFileZip, TbFolderFilled, TbJson, TbLink, TbLock, TbMarkdown, TbPhoto, TbSettings, TbTerminal2 } from 'react-icons/tb';
import type { FileEntry } from 'swebpanel-shared';

const byExtension: Record<string, IconType> = {
	js: TbBrandJavascript,
	mjs: TbBrandJavascript,
	cjs: TbBrandJavascript,
	jsx: TbBrandJavascript,
	ts: TbBrandTypescript,
	tsx: TbBrandTypescript,
	php: TbBrandPhp,
	py: TbBrandPython,
	json: TbJson,
	md: TbMarkdown,
	txt: TbFileText,
	log: TbFileText,
	env: TbSettings,
	conf: TbSettings,
	cfg: TbSettings,
	ini: TbSettings,
	toml: TbSettings,
	yml: TbSettings,
	yaml: TbSettings,
	service: TbSettings,
	sh: TbTerminal2,
	html: TbFileCode,
	css: TbFileCode,
	xml: TbFileCode,
	sql: TbDatabase,
	db: TbDatabase,
	sqlite: TbDatabase,
	pem: TbLock,
	key: TbLock,
	crt: TbLock,
	png: TbPhoto,
	jpg: TbPhoto,
	jpeg: TbPhoto,
	gif: TbPhoto,
	webp: TbPhoto,
	svg: TbPhoto,
	ico: TbPhoto,
	gz: TbFileZip,
	tgz: TbFileZip,
	zip: TbFileZip,
	xz: TbFileZip,
	zst: TbFileZip,
	jar: TbFileZip,
};

const languages: Record<string, string> = {
	js: 'JavaScript',
	mjs: 'JavaScript',
	cjs: 'JavaScript',
	jsx: 'JavaScript',
	ts: 'TypeScript',
	tsx: 'TypeScript',
	php: 'PHP',
	py: 'Python',
	json: 'JSON',
	md: 'Markdown',
	yml: 'YAML',
	yaml: 'YAML',
	toml: 'TOML',
	ini: 'INI',
	sh: 'Shell',
	html: 'HTML',
	css: 'CSS',
	xml: 'XML',
	sql: 'SQL',
	conf: 'Конфігурація',
	service: 'systemd',
	env: 'Змінні оточення',
};

// Formats the browser can't show as text: opening them downloads instead.
const binaryExtensions = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'ico', 'gz', 'tgz', 'zip', 'xz', 'zst', 'jar', 'db', 'sqlite', 'so', 'bin', 'iso', 'pdf', 'mp3', 'mp4', 'woff', 'woff2', 'ttf']);

export function extensionOf(name: string): string {
	// ".env" and "nginx.conf": the part after the last dot; "Dockerfile" has none.
	const index = name.lastIndexOf('.');
	return index === -1 ? '' : name.slice(index + 1).toLowerCase();
}

export function entryIcon(entry: Pick<FileEntry, 'name' | 'type' | 'isFolderLink'>): IconType {
	if (entry.type === 'folder' || entry.isFolderLink) {
		return TbFolderFilled;
	}
	if (entry.type === 'link') {
		return TbLink;
	}
	if (entry.name === 'Dockerfile' || entry.name.startsWith('docker-compose')) {
		return TbBrandDocker;
	}
	return byExtension[extensionOf(entry.name)] ?? TbFile;
}

export function isFolderLike(entry: Pick<FileEntry, 'type' | 'isFolderLink'>): boolean {
	return entry.type === 'folder' || entry.isFolderLink;
}

// The editor is offered for anything that may be text; the server checks for real.
export function isProbablyText(entry: Pick<FileEntry, 'name' | 'type' | 'isFolderLink'>): boolean {
	return (entry.type === 'file' || (entry.type === 'link' && !entry.isFolderLink)) && !binaryExtensions.has(extensionOf(entry.name));
}

export function languageOf(name: string): string {
	if (name === 'Dockerfile') {
		return 'Dockerfile';
	}
	return languages[extensionOf(name)] ?? 'Текст';
}

export function joinPath(folder: string, name: string): string {
	return folder === '/' ? `/${name}` : `${folder}/${name}`;
}

export function parentOf(path: string): string {
	const index = path.lastIndexOf('/');
	return index <= 0 ? '/' : path.slice(0, index);
}

export function nameOf(path: string): string {
	return path.slice(path.lastIndexOf('/') + 1) || '/';
}

export function folderUrl(path: string): string {
	return `/file-manager?path=${encodeURIComponent(path)}`;
}

export function editorUrl(path: string, isReadOnly = false): string {
	return `/file-manager/edit?path=${encodeURIComponent(path)}${isReadOnly ? '&mode=view' : ''}`;
}

// Names Linux accepts in one folder: not empty, no "/", not "." or "..".
export function nameError(name: string): string | null {
	if (name.trim() === '') {
		return 'Вкажіть назву';
	}
	if (name.includes('/') || name.includes('\0')) {
		return 'Назва не може містити /';
	}
	if (name === '.' || name === '..') {
		return 'Така назва недопустима';
	}
	if (new TextEncoder().encode(name).length > 255) {
		return 'Задовга назва';
	}
	return null;
}
