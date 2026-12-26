import { delay, http, HttpResponse } from 'msw';
import { copyRequestSchema, createFolderRequestSchema, pathsRequestSchema, renameRequestSchema, saveFileRequestSchema } from 'swebpanel-shared';
import type { FileContent, FileEntry } from 'swebpanel-shared';
import { apiError } from '../apiError';
import { readJson } from '../readJson';
import { requireElevation, requireSession } from './auth';

interface MockNode {
	type: 'folder' | 'file';
	content: string;
	modified: string;
	owner: string;
	isBinary?: boolean;
	size?: number;
}

const at = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
const folder = (owner = 'root', days = 30): MockNode => ({ type: 'folder', content: '', modified: at(days), owner });
const file = (content: string, owner = 'root', days = 3): MockNode => ({ type: 'file', content, modified: at(days), owner });

// A small made-up server: path → node.
const tree = new Map<string, MockNode>([
	['/', folder()],
	['/home', folder()],
	['/home/maxim', folder('maxim')],
	['/home/maxim/.bashrc', file('# ~/.bashrc\nexport EDITOR=nano\nalias ll="ls -la"\n', 'maxim', 60)],
	['/home/maxim/notes.md', file('# Нотатки\n\n- оновити сертифікати\n- перевірити бекапи\n', 'maxim', 1)],
	['/var', folder()],
	['/var/www', folder()],
	['/var/www/example-com', folder('example-com', 2)],
	['/var/www/example-com/public', folder('example-com', 2)],
	['/var/www/example-com/public/index.html', file('<!DOCTYPE html>\n<html lang="uk">\n<head>\n\t<meta charset="utf-8">\n\t<title>example.com</title>\n</head>\n<body>\n\t<h1>Привіт!</h1>\n</body>\n</html>\n', 'example-com', 2)],
	['/var/www/example-com/public/logo.png', { ...file('', 'example-com', 20), isBinary: true, size: 48_211 }],
	['/var/www/example-com/.env', file('NODE_ENV=production\nPORT=4001\nDATABASE_URL=postgresql://example_prod:••••@127.0.0.1:5432/example_prod\n', 'example-com', 10)],
	['/var/www/example-com/package.json', file('{\n\t"name": "example-com",\n\t"type": "module",\n\t"scripts": { "start": "node index.js" }\n}\n', 'example-com', 5)],
	['/var/www/example-com/index.js', file('import http from \'node:http\';\n\nconst port = Number(process.env.PORT ?? 4001);\nhttp.createServer((req, res) => res.end(\'ok\')).listen(port, \'127.0.0.1\');\n', 'example-com', 2)],
	['/srv', folder()],
	['/srv/minecraft', folder('minecraft', 7)],
	['/srv/minecraft/server.properties', file('motd=Привіт\nmax-players=20\nserver-port=27015\n', 'minecraft', 7)],
	['/etc', folder()],
	['/etc/hostname', file('swebpanel-demo\n', 'root', 90)],
	['/etc/nginx', folder()],
	['/etc/nginx/nginx.conf', file('user www-data;\nworker_processes auto;\n\nevents {\n\tworker_connections 768;\n}\n\nhttp {\n\tinclude /etc/nginx/sites-enabled/*;\n}\n', 'root', 40)],
	['/var/log', folder()],
	['/var/log/syslog', { ...file('', 'syslog', 0), size: 48_000_000 }],
]);

const systemPaths = new Set(['/', '/home', '/var', '/var/www', '/var/log', '/srv', '/etc', '/etc/nginx']);
const parentOf = (path: string) => (path.lastIndexOf('/') <= 0 ? '/' : path.slice(0, path.lastIndexOf('/')));
const join = (folderPath: string, name: string) => (folderPath === '/' ? `/${name}` : `${folderPath}/${name}`);
const sizeOf = (node: MockNode) => node.size ?? new TextEncoder().encode(node.content).length;
const childrenOf = (path: string) => [...tree.keys()].filter((key) => key !== '/' && parentOf(key) === path);

function entryOf(path: string, node: MockNode): FileEntry {
	const isFolder = node.type === 'folder';
	return { name: path.slice(path.lastIndexOf('/') + 1), type: node.type, isFolderLink: false, target: null, size: isFolder ? 0 : sizeOf(node), modified: node.modified, mode: isFolder ? 'drwxr-xr-x' : '-rw-r--r--', owner: node.owner, group: node.owner };
}

function contentOf(path: string, node: MockNode): FileContent {
	const isTooLarge = sizeOf(node) > 2 * 1024 * 1024;
	const isHidden = Boolean(node.isBinary) || isTooLarge;
	return { path, content: isHidden ? '' : node.content, size: sizeOf(node), modified: node.modified, mode: '-rw-r--r--', owner: node.owner, isBinary: Boolean(node.isBinary), isTooLarge };
}

// Moves or copies a node with everything inside it.
function transfer(from: string, to: string, isMove: boolean) {
	for (const key of [...tree.keys()]) {
		if (key === from || key.startsWith(`${from}/`)) {
			const node = tree.get(key);
			if (node) {
				tree.set(to + key.slice(from.length), { ...node });
				if (isMove) {
					tree.delete(key);
				}
			}
		}
	}
}

function removeTree(path: string) {
	for (const key of [...tree.keys()]) {
		if (key === path || key.startsWith(`${path}/`)) {
			tree.delete(key);
		}
	}
}

const pathParam = (request: Request) => new URL(request.url).searchParams.get('path') ?? '';
const notFound = (path: string) => apiError(404, 'NOT_FOUND', `Немає такого файлу або теки: ${path}`);
const guard = (path: string) => (systemPaths.has(path) ? apiError(422, 'VALIDATION_FAILED', `${path} — системна тека: її не можна видаляти, переносити чи перейменовувати`) : null);

export const filesHandlers = [
	http.get('/api/files', async ({ request }) => {
		await delay(250);
		const path = pathParam(request);
		const node = tree.get(path);
		if (!node) {
			return requireSession() ?? notFound(path);
		}
		if (node.type !== 'folder') {
			return apiError(422, 'VALIDATION_FAILED', 'Це не тека', { path: 'Це файл, а не тека' });
		}
		const entries = childrenOf(path).map((key) => entryOf(key, tree.get(key) as MockNode));
		return requireSession() ?? HttpResponse.json({ path, parent: path === '/' ? null : parentOf(path), entries, isTruncated: false, disk: { used: 61e9, total: 80e9 } });
	}),
	http.get('/api/files/content', async ({ request }) => {
		await delay(250);
		const path = pathParam(request);
		const node = tree.get(path);
		if (!node || node.type !== 'file') {
			return requireSession() ?? notFound(path);
		}
		return requireSession() ?? HttpResponse.json(contentOf(path, node));
	}),
	http.put('/api/files/content', async ({ request }) => {
		const body = saveFileRequestSchema.safeParse(await readJson(request));
		if (!body.success) {
			return apiError(422, 'VALIDATION_FAILED', 'Перевірте введені дані');
		}
		const { path, content, expectedModified } = body.data;
		const denied = requireElevation(`Зберегти файл ${path}`);
		if (denied) {
			return denied;
		}
		await delay(300);
		const node = tree.get(path);
		if (node && expectedModified !== null && node.modified !== expectedModified) {
			return apiError(409, 'CONFLICT', 'Файл змінився після того, як ви його відкрили. Скопіюйте свої зміни й відкрийте його знову.');
		}
		const saved: MockNode = { ...(node ?? file('', 'root', 0)), content, modified: new Date().toISOString(), size: undefined };
		tree.set(path, saved);
		return HttpResponse.json(contentOf(path, saved));
	}),
	http.post('/api/files/:kind', async ({ request, params }) => {
		const kind = String(params.kind);
		if (kind !== 'folder' && kind !== 'file') {
			return;
		}
		const body = createFolderRequestSchema.safeParse(await readJson(request));
		if (!body.success) {
			return apiError(422, 'VALIDATION_FAILED', 'Перевірте введені дані');
		}
		const { parent, name } = body.data;
		const denied = requireElevation(`Створити ${kind === 'folder' ? 'теку' : 'файл'} ${name} у ${parent}`);
		if (denied) {
			return denied;
		}
		await delay(250);
		const path = join(parent, name);
		if (tree.has(path)) {
			return apiError(409, 'CONFLICT', `Уже існує: ${path}`);
		}
		tree.set(path, kind === 'folder' ? folder(tree.get(parent)?.owner, 0) : file('', tree.get(parent)?.owner, 0));
		return HttpResponse.json({ path }, { status: 201 });
	}),
	http.post('/api/files/rename', async ({ request }) => {
		const body = renameRequestSchema.safeParse(await readJson(request));
		if (!body.success) {
			return apiError(422, 'VALIDATION_FAILED', 'Перевірте введені дані');
		}
		const { path, name } = body.data;
		const denied = requireElevation(`Перейменувати ${path} на ${name}`) ?? guard(path);
		if (denied) {
			return denied;
		}
		await delay(250);
		const target = join(parentOf(path), name);
		if (!tree.has(path)) {
			return notFound(path);
		}
		if (tree.has(target)) {
			return apiError(409, 'CONFLICT', `Уже існує: ${name}`);
		}
		transfer(path, target, true);
		return HttpResponse.json({ path: target }, { status: 201 });
	}),
	http.post('/api/files/copy', async ({ request }) => {
		const body = copyRequestSchema.safeParse(await readJson(request));
		if (!body.success) {
			return apiError(422, 'VALIDATION_FAILED', 'Перевірте введені дані');
		}
		const { paths, destination, isMove } = body.data;
		const denied = requireElevation(`${isMove ? 'Перемістити' : 'Скопіювати'} ${paths.length === 1 ? paths[0] : `${paths.length} об'єктів`} у ${destination}`) ?? (isMove ? paths.map(guard).find(Boolean) : null);
		if (denied) {
			return denied;
		}
		await delay(400);
		for (const path of paths) {
			if (destination === path || destination.startsWith(`${path}/`)) {
				return apiError(422, 'VALIDATION_FAILED', `Не можна ${isMove ? 'перемістити' : 'скопіювати'} теку саму в себе: ${path}`);
			}
			if (tree.has(join(destination, path.slice(path.lastIndexOf('/') + 1)))) {
				return apiError(409, 'CONFLICT', `У ${destination} уже є ${path.slice(path.lastIndexOf('/') + 1)}`);
			}
		}
		for (const path of paths) {
			transfer(path, join(destination, path.slice(path.lastIndexOf('/') + 1)), isMove);
		}
		return HttpResponse.json({ count: paths.length }, { status: 201 });
	}),
	http.post('/api/files/delete', async ({ request }) => {
		const body = pathsRequestSchema.safeParse(await readJson(request));
		if (!body.success) {
			return apiError(422, 'VALIDATION_FAILED', 'Перевірте введені дані');
		}
		const { paths } = body.data;
		const denied = requireElevation(`Видалити ${paths.length === 1 ? paths[0] : `${paths.length} об'єктів`}`) ?? paths.map(guard).find(Boolean);
		if (denied) {
			return denied;
		}
		await delay(300);
		paths.forEach(removeTree);
		return HttpResponse.json({ count: paths.length }, { status: 201 });
	}),
	http.put('/api/files/upload', async ({ request }) => {
		const path = pathParam(request);
		const denied = requireElevation(`Завантажити файл на сервер: ${path}`);
		if (denied) {
			return denied;
		}
		const overwrite = new URL(request.url).searchParams.get('overwrite') === 'true';
		if (tree.has(path) && !overwrite) {
			return apiError(409, 'CONFLICT', `Файл ${path.slice(path.lastIndexOf('/') + 1)} уже існує`);
		}
		const bytes = await request.arrayBuffer();
		await delay(500);
		const text = new TextDecoder().decode(bytes);
		tree.set(path, { ...file(text, tree.get(parentOf(path))?.owner, 0), isBinary: text.includes('\0'), size: bytes.byteLength });
		return new HttpResponse(null, { status: 204 });
	}),
	http.get('/api/files/download', ({ request }) => {
		const path = pathParam(request);
		const node = tree.get(path);
		if (!node) {
			return requireSession() ?? notFound(path);
		}
		const name = `${path.slice(path.lastIndexOf('/') + 1) || 'root'}${node.type === 'folder' ? '.tar.gz' : ''}`;
		return requireSession() ?? new HttpResponse(node.type === 'folder' ? 'demo archive' : node.content, { headers: { 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(name)}` } });
	}),
];
