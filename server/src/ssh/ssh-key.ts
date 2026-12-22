import { createHash } from 'node:crypto';
import type { ParsedSshKey } from 'swebpanel-shared';

const keyTypes = /^(ssh-ed25519|ssh-rsa|ssh-dss|ecdsa-sha2-nistp(256|384|521)|sk-ssh-ed25519@openssh\.com|sk-ecdsa-sha2-nistp256@openssh\.com)$/;

export interface KeyLine extends ParsedSshKey {
	options: string[];
	keyType: string;
	blob: string;
}

// Splits "opt1,opt2=\"a,b\"" at commas outside quotes.
function splitOptions(text: string): string[] {
	const options: string[] = [];
	let current = '';
	let quoted = false;
	for (const char of text) {
		if (char === '"') {
			quoted = !quoted;
		}
		if (char === ',' && !quoted) {
			options.push(current);
			current = '';
		} else {
			current += char;
		}
	}
	if (current !== '') {
		options.push(current);
	}
	return options;
}

// RSA key size: the modulus length in the key blob (string "ssh-rsa", mpint e, mpint n).
function rsaBits(blob: Buffer): number | undefined {
	let offset = 0;
	const read = () => {
		const length = blob.readUInt32BE(offset);
		const value = blob.subarray(offset + 4, offset + 4 + length);
		offset += 4 + length;
		return value;
	};
	try {
		read();
		read();
		const modulus = read();
		const bytes = modulus[0] === 0 ? modulus.length - 1 : modulus.length;
		return bytes * 8;
	} catch {
		return undefined;
	}
}

function typeLabel(keyType: string): string {
	if (keyType === 'ssh-ed25519') return 'ED25519';
	if (keyType === 'ssh-rsa') return 'RSA';
	if (keyType === 'ssh-dss') return 'DSA';
	if (keyType.startsWith('ecdsa-sha2-')) return 'ECDSA';
	if (keyType.startsWith('sk-ssh-ed25519')) return 'ED25519-SK';
	return 'ECDSA-SK';
}

// One authorized_keys line → its parts, or null when it isn't a key. The fingerprint is what
// `ssh-keygen -lf` prints and sshd logs: SHA256 of the key blob, base64 without padding.
export function parseKeyLine(line: string): KeyLine | null {
	const trimmed = line.trim();
	let rest = trimmed;
	let options: string[] = [];
	const firstSpace = trimmed.search(/\s/);
	const first = firstSpace === -1 ? trimmed : trimmed.slice(0, firstSpace);
	if (!keyTypes.test(first)) {
		// Options come first: find where the key type starts, outside quotes.
		const match = /^((?:[^\s"]|"[^"]*")+)\s+(.*)$/.exec(trimmed);
		if (!match) {
			return null;
		}
		options = splitOptions(match[1]);
		rest = match[2];
	}
	const [keyType, blob, ...commentParts] = rest.split(/\s+/);
	if (!keyType || !keyTypes.test(keyType) || !blob || !/^[A-Za-z0-9+/]+={0,3}$/.test(blob)) {
		return null;
	}
	const bytes = Buffer.from(blob, 'base64');
	const fingerprint = `SHA256:${createHash('sha256').update(bytes).digest('base64').replace(/=+$/, '')}`;
	const bits = keyType === 'ssh-rsa' ? rsaBits(bytes) : keyType.startsWith('ecdsa') ? Number(keyType.slice(-3)) : undefined;
	return {
		options,
		keyType,
		blob,
		fingerprint,
		type: typeLabel(keyType),
		bits,
		comment: commentParts.join(' '),
		isWeak: keyType === 'ssh-dss' || (keyType === 'ssh-rsa' && (bits ?? 0) < 3072),
	};
}
