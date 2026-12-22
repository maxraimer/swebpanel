import { chown, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { LinuxAccount } from './linux-accounts.js';

export function authorizedKeysPath(account: LinuxAccount): string {
	return join(account.home, '.ssh', 'authorized_keys');
}

// Lines of ~/.ssh/authorized_keys; a missing or unreadable file has none.
export async function readAuthorizedKeys(account: LinuxAccount): Promise<string[]> {
	const text = await readFile(authorizedKeysPath(account), 'utf8').catch(() => '');
	return text.split('\n').map((line) => line.trim()).filter((line) => line !== '' && !line.startsWith('#'));
}

// Writes the file the way sshd accepts it: ~/.ssh 0700 and the file 0600, owned by the user.
// Written to a temporary file first and renamed, so a crash never leaves half a file.
export async function writeAuthorizedKeys(account: LinuxAccount, lines: string[]) {
	const path = authorizedKeysPath(account);
	const dir = dirname(path);
	await mkdir(dir, { recursive: true, mode: 0o700 });
	await chown(dir, account.uid, account.gid);
	const temporary = `${path}.swebpanel-tmp`;
	await writeFile(temporary, lines.length === 0 ? '' : `${lines.join('\n')}\n`, { mode: 0o600 });
	await chown(temporary, account.uid, account.gid);
	await rename(temporary, path);
}
