import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

// RFC 6238 TOTP (SHA-1, 6 digits, 30 s) — what every authenticator app uses by default.
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const stepSeconds = 30;

export function base32Encode(bytes: Buffer): string {
	let bits = 0;
	let value = 0;
	let output = '';
	for (const byte of bytes) {
		value = (value << 8) | byte;
		bits += 8;
		while (bits >= 5) {
			output += alphabet[(value >>> (bits - 5)) & 31];
			bits -= 5;
		}
	}
	if (bits > 0) {
		output += alphabet[(value << (5 - bits)) & 31];
	}
	return output;
}

export function base32Decode(text: string): Buffer {
	const clean = text.replace(/=+$/, '').toUpperCase();
	let bits = 0;
	let value = 0;
	const bytes: number[] = [];
	for (const char of clean) {
		const index = alphabet.indexOf(char);
		if (index === -1) {
			throw new Error('Invalid base32');
		}
		value = (value << 5) | index;
		bits += 5;
		if (bits >= 8) {
			bytes.push((value >>> (bits - 8)) & 255);
			bits -= 8;
		}
	}
	return Buffer.from(bytes);
}

export function generateSecret(): string {
	return base32Encode(randomBytes(20));
}

export function codeAt(secret: string, step: number): string {
	const counter = Buffer.alloc(8);
	counter.writeBigUInt64BE(BigInt(step));
	const hmac = createHmac('sha1', base32Decode(secret)).update(counter).digest();
	const offset = hmac[hmac.length - 1] & 15;
	const number = (hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
	return number.toString().padStart(6, '0');
}

export function currentStep(now = Date.now()): number {
	return Math.floor(now / 1000 / stepSeconds);
}

// The time step the code belongs to (one step of clock drift either way), or null.
// The caller stores it and refuses codes of that step or older, so a code works only once.
export function verifyCode(secret: string, code: string, lastUsedStep: number, now = Date.now()): number | null {
	const step = currentStep(now);
	for (const candidate of [step, step - 1, step + 1]) {
		if (candidate <= lastUsedStep) {
			continue;
		}
		const expected = Buffer.from(codeAt(secret, candidate));
		const given = Buffer.from(code.padEnd(6).slice(0, 6));
		if (timingSafeEqual(expected, given)) {
			return candidate;
		}
	}
	return null;
}

export function otpauthUri(secret: string, login: string, issuer: string): string {
	const label = encodeURIComponent(`${issuer}:${login}`);
	return `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=${stepSeconds}`;
}

// Ten one-time codes like "k3f9-2mxa", stored only as hashes.
export function generateRecoveryCodes(): string[] {
	const chars = 'abcdefghijkmnpqrstuvwxyz23456789';
	return Array.from({ length: 10 }, () => {
		const bytes = randomBytes(8);
		const text = Array.from(bytes, (byte) => chars[byte % chars.length]).join('');
		return `${text.slice(0, 4)}-${text.slice(4)}`;
	});
}

export function hashToken(value: string): string {
	return createHash('sha256').update(value).digest('hex');
}
