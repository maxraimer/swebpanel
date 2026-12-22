import { Injectable } from '@nestjs/common';
import { ApiException } from '../common/api-exception.js';

const windowMs = 5 * 60_000;
const maxFailures = 5;

// Failed sign-in steps per IP and per login (password and TOTP alike). After 5 failures in
// 5 minutes the key is locked until the oldest one leaves the window: 429 with the wait time.
@Injectable()
export class LoginLimiter {
	private readonly failures = new Map<string, number[]>();

	private recent(key: string, now: number): number[] {
		const list = (this.failures.get(key) ?? []).filter((at) => at > now - windowMs);
		if (list.length === 0) {
			this.failures.delete(key);
		} else {
			this.failures.set(key, list);
		}
		return list;
	}

	assertAllowed(...keys: string[]) {
		const now = Date.now();
		for (const key of keys) {
			const list = this.recent(key, now);
			if (list.length >= maxFailures) {
				const minutes = Math.max(1, Math.ceil((list[0] + windowMs - now) / 60_000));
				throw new ApiException(429, 'RATE_LIMITED', `Забагато спроб, спробуйте через ${minutes} хв`);
			}
		}
	}

	fail(...keys: string[]) {
		const now = Date.now();
		for (const key of keys) {
			this.failures.set(key, [...this.recent(key, now), now]);
		}
	}

	reset(...keys: string[]) {
		for (const key of keys) {
			this.failures.delete(key);
		}
	}
}
