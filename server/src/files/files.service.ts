import type { Stats } from 'node:fs';
import { createWriteStream } from 'node:fs';
import { chown, cp, lstat, mkdir, open, readdir, readFile, readlink, rename, rm, stat, statfs, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import type { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { FileContent, FileEntry, FolderListing } from 'swebpanel-shared';
import { ApiException, conflict, forbidden, notFound, validationFailed } from '../common/api-exception.js';
import type { Env } from '../config/env.js';
import { CommandRunner } from '../system/command-runner.js';

const listLimit = 5000;
const editorLimit = 2 * 1024 * 1024;

// Removing, moving or renaming these would break the server; their contents are fine.
const protectedPaths = new Set([
	'/',
	'/bin',
	'/boot',
	'/dev',
	'/etc',
	'/home',
	'/lib',
	'/lib32',
	'/lib64',
	'/media',
	'/mnt',
	'/opt',
	'/proc',
	'/root',
	'/run',
	'/sbin',
	'/snap',
	'/srv',
	'/sys',
	'/tmp',
	'/usr',
	'/var',
	'/var/lib',
	'/var/log',
	'/var/www',
	'/etc/nginx',
	'/etc/ssh',
	'/etc/systemd',
	'/etc/pam.d',
	'/usr/bin',
	'/usr/lib',
	'/usr/sbin',
	'/usr/local',
]);

const typeChar = (stats: Stats) => (stats.isDirectory() ? 'd' : stats.isSymbolicLink() ? 'l' : stats.isFile() ? '-' : stats.isSocket() ? 's' : stats.isFIFO() ? 'p' : stats.isBlockDevice() ? 'b' : 'c');

export function modeString(stats: Stats): string {
	const bits = stats.mode;
	const triple = (shift: number, special: number, specialChar: string) => {
		const r = bits & (4 << shift) ? 'r' : '-';
		const w = bits & (2 << shift) ? 'w' : '-';
		const x = bits & (1 << shift);
		const s = bits & special;
		const xc = s ? (x ? specialChar : specialChar.toUpperCase()) : x ? 'x' : '-';
		return `${r}${w}${xc}`;
	};
	return `${typeChar(stats)}${triple(6, 0o4000, 's')}${triple(3, 0o2000, 's')}${triple(0, 0o1000, 't')}`;
}

// Absolute and normalized: "/var/www/../etc" becomes "/etc", relative paths are refused.
export function normalize(path: string): string {
	if (!path.startsWith('/') || path.includes('\0')) {
		throw validationFailed('Невірний шлях', { path: 'Шлях має бути абсолютним' });
	}
	return resolve(path);
}

function fsError(error: unknown, path: string): never {
	const code = (error as NodeJS.ErrnoException).code;
	if (code === 'ENOENT') {
		throw notFound(`Немає такого файлу або теки: ${path}`);
	}
	if (code === 'EACCES' || code === 'EPERM') {
		throw process.getuid?.() === 0 ? forbidden(`Операцію заборонено: ${path}`) : new ApiException(503, 'ROOT_REQUIRED', `Процес панелі не має прав root, щоб працювати з ${path}`);
	}
	if (code === 'EEXIST') {
		throw conflict(`Уже існує: ${path}`);
	}
	if (code === 'ENOTEMPTY') {
		throw conflict(`Тека не порожня: ${path}`);
	}
	throw error;
}

// The file manager. The panel runs as root, so it sees every file: listing and reading are open
// to every panel user (they are the server's admins), changes need a 2FA confirmation (controller).
// What it creates belongs to the owner of the folder it is created in.
@Injectable()
export class FilesService {
	private names: { users: Map<number, string>; groups: Map<number, string>; at: number } | null = null;
	private readonly dataDir: string;

	constructor(private readonly runner: CommandRunner, config: ConfigService<Env, true>) {
		this.dataDir = resolve(config.get('DATA_DIR', { infer: true }));
	}

	async list(rawPath: string): Promise<FolderListing> {
		const path = normalize(rawPath);
		const info = await stat(path).catch((error: unknown) => fsError(error, path));
		if (!info.isDirectory()) {
			throw validationFailed('Це не тека', { path: 'Це файл, а не тека' });
		}
		const names = await readdir(path).catch((error: unknown) => fsError(error, path));
		const { users, groups } = await this.ownerNames();
		const entries: FileEntry[] = [];
		for (const name of names.slice(0, listLimit)) {
			const full = join(path, name);
			const own = await lstat(full).catch(() => null);
			if (!own) {
				continue;
			}
			const isLink = own.isSymbolicLink();
			const target = isLink ? await readlink(full).catch(() => null) : null;
			const pointed = isLink ? await stat(full).catch(() => null) : null;
			entries.push({
				name,
				type: own.isDirectory() ? 'folder' : isLink ? 'link' : own.isFile() ? 'file' : 'other',
				isFolderLink: pointed?.isDirectory() ?? false,
				target,
				size: own.isDirectory() ? 0 : (pointed ?? own).size,
				modified: own.mtime.toISOString(),
				mode: modeString(own),
				owner: users.get(own.uid) ?? String(own.uid),
				group: groups.get(own.gid) ?? String(own.gid),
			});
		}
		const disk = await statfs(path).then((fs) => ({ used: (fs.blocks - fs.bfree) * fs.bsize, total: fs.blocks * fs.bsize }), () => null);
		return { path, parent: path === '/' ? null : dirname(path), entries, isTruncated: names.length > listLimit, disk };
	}

	async read(rawPath: string): Promise<FileContent> {
		const path = normalize(rawPath);
		const info = await stat(path).catch((error: unknown) => fsError(error, path));
		if (!info.isFile()) {
			throw validationFailed('Це не файл', { path: 'Відкрити в редакторі можна лише файл' });
		}
		const { users } = await this.ownerNames();
		const base = { path, size: info.size, modified: info.mtime.toISOString(), mode: modeString(info), owner: users.get(info.uid) ?? String(info.uid) };
		if (info.size > editorLimit) {
			return { ...base, content: '', isBinary: false, isTooLarge: true };
		}
		const buffer = await readFile(path).catch((error: unknown) => fsError(error, path));
		// A NUL byte near the start: not text.
		if (buffer.subarray(0, 8192).includes(0)) {
			return { ...base, content: '', isBinary: true, isTooLarge: false };
		}
		return { ...base, content: buffer.toString('utf8'), isBinary: false, isTooLarge: false };
	}

	async save(rawPath: string, content: string, expectedModified: string | null): Promise<FileContent> {
		const path = normalize(rawPath);
		const info = await stat(path).catch(() => null);
		if (info && !info.isFile()) {
			throw validationFailed('Це не файл');
		}
		// Someone (a deploy, another tab) changed it after the editor opened it.
		if (info && expectedModified !== null && info.mtime.toISOString() !== expectedModified) {
			throw conflict('Файл змінився після того, як ви його відкрили. Скопіюйте свої зміни й відкрийте його знову.');
		}
		// Writing in place keeps the file's owner and mode.
		await writeFile(path, content, info ? undefined : { mode: 0o644 }).catch((error: unknown) => fsError(error, path));
		if (!info) {
			await this.inheritOwner(path);
		}
		return this.read(path);
	}

	async createFolder(rawParent: string, name: string): Promise<string> {
		const path = join(normalize(rawParent), name);
		await mkdir(path, { mode: 0o755 }).catch((error: unknown) => fsError(error, path));
		await this.inheritOwner(path);
		return path;
	}

	async createFile(rawParent: string, name: string): Promise<string> {
		const path = join(normalize(rawParent), name);
		await writeFile(path, '', { flag: 'wx', mode: 0o644 }).catch((error: unknown) => fsError(error, path));
		await this.inheritOwner(path);
		return path;
	}

	async rename(rawPath: string, name: string): Promise<string> {
		const path = this.changeable(rawPath);
		const target = join(dirname(path), name);
		if (await lstat(target).then(() => true, () => false)) {
			throw conflict(`Уже існує: ${name}`);
		}
		await rename(path, target).catch((error: unknown) => fsError(error, path));
		return target;
	}

	async copy(rawPaths: string[], rawDestination: string, isMove: boolean): Promise<number> {
		const destination = normalize(rawDestination);
		const info = await stat(destination).catch((error: unknown) => fsError(error, destination));
		if (!info.isDirectory()) {
			throw validationFailed('Призначення має бути текою');
		}
		const sources = rawPaths.map((path) => (isMove ? this.changeable(path) : normalize(path)));
		for (const source of sources) {
			if (destination === source || destination.startsWith(`${source}/`)) {
				throw validationFailed(`Не можна ${isMove ? 'перемістити' : 'скопіювати'} теку саму в себе: ${source}`);
			}
		}
		for (const source of sources) {
			const target = join(destination, basename(source));
			if (await lstat(target).then(() => true, () => false)) {
				throw conflict(`У ${destination} уже є ${basename(source)}`);
			}
		}
		for (const source of sources) {
			const target = join(destination, basename(source));
			if (isMove) {
				// Another disk: rename can't, so copy and remove.
				await rename(source, target).catch(async (error: unknown) => {
					if ((error as NodeJS.ErrnoException).code !== 'EXDEV') {
						fsError(error, source);
					}
					await cp(source, target, { recursive: true, preserveTimestamps: true, verbatimSymlinks: true });
					await rm(source, { recursive: true, force: true });
				});
			} else {
				await cp(source, target, { recursive: true, preserveTimestamps: true, verbatimSymlinks: true, errorOnExist: true, force: false }).catch((error: unknown) => fsError(error, source));
				await this.inheritOwner(target, true);
			}
		}
		return sources.length;
	}

	async remove(rawPaths: string[]): Promise<number> {
		const paths = rawPaths.map((path) => this.changeable(path));
		for (const path of paths) {
			await rm(path, { recursive: true, force: false }).catch((error: unknown) => fsError(error, path));
		}
		return paths.length;
	}

	// The upload goes straight to disk; an existing file is replaced only when asked.
	async upload(rawPath: string, body: Readable, overwrite: boolean): Promise<void> {
		const path = normalize(rawPath);
		const parent = await stat(dirname(path)).catch((error: unknown) => fsError(error, dirname(path)));
		if (!parent.isDirectory()) {
			throw validationFailed('Тека для завантаження не існує');
		}
		const existing = await lstat(path).catch(() => null);
		if (existing && (!overwrite || !existing.isFile())) {
			throw conflict(`Файл ${basename(path)} уже існує`);
		}
		await pipeline(body, createWriteStream(path, { mode: 0o644 })).catch(async (error: unknown) => {
			await rm(path, { force: true });
			fsError(error, path);
		});
		if (!existing) {
			await this.inheritOwner(path);
		}
	}

	// A file is sent as is; a folder as a tar.gz made on the fly.
	async download(rawPath: string): Promise<{ name: string; kind: 'file' | 'folder'; path: string }> {
		const path = normalize(rawPath);
		const info = await stat(path).catch((error: unknown) => fsError(error, path));
		if (info.isDirectory()) {
			return { name: `${basename(path) || 'root'}.tar.gz`, kind: 'folder', path };
		}
		if (!info.isFile()) {
			throw validationFailed('Завантажити можна файл або теку');
		}
		const handle = await open(path, 'r').catch((error: unknown) => fsError(error, path));
		await handle.close();
		return { name: basename(path), kind: 'file', path };
	}

	tarStream(path: string) {
		return this.runner.spawn('tar', ['--create', '--gzip', '--file', '-', '-C', dirname(path), '--', basename(path)]);
	}

	private changeable(rawPath: string): string {
		const path = normalize(rawPath);
		if (protectedPaths.has(path) || path === this.dataDir || this.dataDir.startsWith(`${path}/`)) {
			throw validationFailed(`${path} — системна тека: її не можна видаляти, переносити чи перейменовувати`);
		}
		return path;
	}

	// Made by root inside someone's folder: give it to that someone (a project's own user).
	private async inheritOwner(path: string, isRecursive = false) {
		if (process.getuid?.() !== 0) {
			return;
		}
		const parent = await stat(dirname(path));
		await chown(path, parent.uid, parent.gid);
		if (isRecursive && (await lstat(path)).isDirectory()) {
			for (const name of await readdir(path)) {
				await this.inheritOwner(join(path, name), true);
			}
		}
	}

	private async ownerNames() {
		if (this.names && Date.now() - this.names.at < 30_000) {
			return this.names;
		}
		const parse = async (database: 'passwd' | 'group') => {
			const { stdout } = await this.runner.run('getent', [database]).catch(() => ({ stdout: '' }));
			return new Map(stdout.split('\n').filter(Boolean).map((line) => {
				const [name, , id] = line.split(':');
				return [Number(id), name] as const;
			}));
		};
		const [users, groups] = await Promise.all([parse('passwd'), parse('group')]);
		this.names = { users, groups, at: Date.now() };
		return this.names;
	}
}
