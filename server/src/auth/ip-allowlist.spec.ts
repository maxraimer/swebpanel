import { describe, expect, it } from 'vitest';
import { forwardedIp, isIpAllowed } from './ip-allowlist.js';

describe('forwardedIp', () => {
	it('uses X-Forwarded-For only from a local proxy', () => {
		expect(forwardedIp('127.0.0.1', '203.0.113.7')).toBe('203.0.113.7');
		expect(forwardedIp('198.51.100.1', '127.0.0.1')).toBe('198.51.100.1');
	});

	it('takes the rightmost address a local proxy did not add', () => {
		expect(forwardedIp('::ffff:127.0.0.1', '10.0.0.5, 203.0.113.7, 127.0.0.1')).toBe('203.0.113.7');
		expect(forwardedIp('127.0.0.1', undefined)).toBe('127.0.0.1');
	});
});

describe('isIpAllowed', () => {
	it('matches addresses and networks, and always lets the server itself in', () => {
		expect(isIpAllowed('10.0.0.7', ['10.0.0.0/24'])).toBe(true);
		expect(isIpAllowed('::ffff:10.0.1.7', ['10.0.0.0/24'])).toBe(false);
		expect(isIpAllowed('127.0.0.1', ['10.0.0.0/24'])).toBe(true);
		expect(isIpAllowed('203.0.113.9', [])).toBe(true);
	});
});
