import { parseKeyLine } from './ssh-key.js';

const ed25519 = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIK7v2mQ9xP4tR8sLc1Wn6Yb3Hd5Fj0Ge9Ua2Oi7Xz4Np maxim@laptop';

describe('parseKeyLine', () => {
	it('reads a plain key', () => {
		const key = parseKeyLine(ed25519);
		expect(key).toMatchObject({ type: 'ED25519', comment: 'maxim@laptop', options: [], isWeak: false });
		expect(key?.fingerprint).toMatch(/^SHA256:[A-Za-z0-9+/]{43}$/);
	});

	it('reads options with quoted commas', () => {
		const key = parseKeyLine(`from="10.0.0.0/24,203.0.113.50",no-port-forwarding ${ed25519}`);
		expect(key?.options).toEqual(['from="10.0.0.0/24,203.0.113.50"', 'no-port-forwarding']);
		expect(key?.comment).toBe('maxim@laptop');
	});

	it('refuses what is not a key', () => {
		expect(parseKeyLine('hello world')).toBeNull();
		expect(parseKeyLine('ssh-ed25519 not*base64')).toBeNull();
	});
});
