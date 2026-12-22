import { readdir, readFile, readlink } from 'node:fs/promises';

export interface ListeningSocket {
	port: number;
	protocol: 'tcp' | 'udp';
	address: string;
	uid: number;
	inode: number;
	process?: { name: string; pid: number };
}

// "0100007F:0BB8" → 127.0.0.1:3000; IPv6 addresses are four little-endian 32-bit words.
function decodeAddress(hex: string): string {
	if (hex.length === 8) {
		return [3, 2, 1, 0].map((index) => parseInt(hex.slice(index * 2, index * 2 + 2), 16)).join('.');
	}
	const words: string[] = [];
	for (let word = 0; word < 4; word++) {
		const chunk = hex.slice(word * 8, word * 8 + 8);
		const bytes = [3, 2, 1, 0].map((index) => chunk.slice(index * 2, index * 2 + 2)).join('');
		words.push(bytes.slice(0, 4), bytes.slice(4));
	}
	const full = words.map((group) => group.replace(/^0{1,3}/, '')).join(':').toLowerCase();
	if (full === '0:0:0:0:0:0:0:0') {
		return '::';
	}
	if (full === '0:0:0:0:0:0:0:1') {
		return '::1';
	}
	const mapped = /^0:0:0:0:0:ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(full);
	if (mapped) {
		const value = (parseInt(mapped[1], 16) << 16) | parseInt(mapped[2], 16);
		return `::ffff:${[24, 16, 8, 0].map((shift) => (value >>> shift) & 255).join('.')}`;
	}
	return full.replace(/(^|:)0(:0)+(:|$)/, '::');
}

// /proc/net/{tcp,udp}{,6}: TCP sockets in LISTEN state (0A) and bound UDP sockets.
export function parseProcNet(text: string, protocol: 'tcp' | 'udp'): Omit<ListeningSocket, 'process'>[] {
	const sockets: Omit<ListeningSocket, 'process'>[] = [];
	for (const line of text.split('\n').slice(1)) {
		const fields = line.trim().split(/\s+/);
		if (fields.length < 10) {
			continue;
		}
		const [, local, remote, state] = fields;
		const isListening = protocol === 'tcp' ? state === '0A' : /^0+:0000$/.test(remote);
		if (!isListening) {
			continue;
		}
		const [address, portHex] = local.split(':');
		sockets.push({ port: parseInt(portHex, 16), protocol, address: decodeAddress(address), uid: Number(fields[7]), inode: Number(fields[9]) });
	}
	return sockets;
}

// socket inode → process. Needs root to see other users' processes; without it only own ones.
async function processesBySocket(): Promise<Map<number, { name: string; pid: number }>> {
	const result = new Map<number, { name: string; pid: number }>();
	const pids = (await readdir('/proc')).filter((name) => /^\d+$/.test(name));
	await Promise.all(pids.map(async (pid) => {
		const fds = await readdir(`/proc/${pid}/fd`).catch(() => []);
		let name: string | null = null;
		for (const fd of fds) {
			const target = await readlink(`/proc/${pid}/fd/${fd}`).catch(() => '');
			const inode = /^socket:\[(\d+)\]$/.exec(target)?.[1];
			if (inode === undefined) {
				continue;
			}
			name ??= (await readFile(`/proc/${pid}/comm`, 'utf8').catch(() => '?')).trim();
			const number = Number(inode);
			// The lowest PID owning the socket is usually the parent (nginx master, not a worker).
			const existing = result.get(number);
			if (!existing || existing.pid > Number(pid)) {
				result.set(number, { name, pid: Number(pid) });
			}
		}
	}));
	return result;
}

export async function listListeningSockets(): Promise<ListeningSocket[]> {
	const files: [string, 'tcp' | 'udp'][] = [['tcp', 'tcp'], ['tcp6', 'tcp'], ['udp', 'udp'], ['udp6', 'udp']];
	const sockets = (await Promise.all(files.map(async ([file, protocol]) => parseProcNet(await readFile(`/proc/net/${file}`, 'utf8').catch(() => ''), protocol)))).flat();
	const owners = await processesBySocket();
	const seen = new Set<string>();
	const result: ListeningSocket[] = [];
	for (const socket of sockets) {
		// One row per port, protocol and address (SO_REUSEPORT workers listen many times).
		const key = `${socket.protocol}/${socket.port}/${socket.address}`;
		if (seen.has(key)) {
			continue;
		}
		seen.add(key);
		result.push({ ...socket, process: owners.get(socket.inode) });
	}
	return result.sort((a, b) => a.port - b.port || a.protocol.localeCompare(b.protocol));
}
