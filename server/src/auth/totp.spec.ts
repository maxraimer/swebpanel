import { base32Decode, base32Encode, codeAt, verifyCode } from './totp.js';

// RFC 6238 test secret "12345678901234567890" (SHA-1), as base32.
const secret = base32Encode(Buffer.from('12345678901234567890'));

describe('totp', () => {
	it('round-trips base32', () => {
		const bytes = Buffer.from('hello world');
		expect(base32Decode(base32Encode(bytes))).toEqual(bytes);
	});

	it('matches the RFC 6238 vectors', () => {
		// T = 59 s → 94287082, T = 1111111109 s → 07081804 (last 6 digits).
		expect(codeAt(secret, Math.floor(59 / 30))).toBe('287082');
		expect(codeAt(secret, Math.floor(1111111109 / 30))).toBe('081804');
	});

	it('accepts one step of drift and refuses reuse', () => {
		const now = 1111111109_000;
		const step = Math.floor(now / 30_000);
		expect(verifyCode(secret, '081804', 0, now)).toBe(step);
		expect(verifyCode(secret, codeAt(secret, step - 1), 0, now)).toBe(step - 1);
		expect(verifyCode(secret, '081804', step, now)).toBeNull();
		expect(verifyCode(secret, '000000', 0, now)).toBeNull();
	});
});
