import { validateEnv } from './env.js';

describe('validateEnv', () => {
	it('defaults to localhost:3000', () => {
		expect(validateEnv({})).toMatchObject({
			HOST: '127.0.0.1',
			PORT: 3000,
		});
	});

	it('parses PORT from string', () => {
		expect(validateEnv({ PORT: '8080' }).PORT).toBe(8080);
	});

	it('rejects invalid PORT', () => {
		expect(() => validateEnv({ PORT: 'abc' })).toThrow(/PORT/);
		expect(() => validateEnv({ PORT: '70000' })).toThrow(/PORT/);
	});

	it('reads extra SQLite folders', () => {
		expect(validateEnv({}).SQLITE_ROOTS).toEqual([]);
		expect(validateEnv({ SQLITE_ROOTS: '/home/app/data, /opt/x/' }).SQLITE_ROOTS).toEqual(['/home/app/data', '/opt/x']);
		expect(() => validateEnv({ SQLITE_ROOTS: 'data' })).toThrow(/SQLITE_ROOTS/);
	});

	it('accepts only a mongodb:// MONGO_URI', () => {
		expect(validateEnv({}).MONGO_URI).toBeUndefined();
		expect(validateEnv({ MONGO_URI: 'mongodb://a:b@127.0.0.1:27017/?authSource=admin' }).MONGO_URI).toContain('mongodb://');
		expect(() => validateEnv({ MONGO_URI: 'http://x' })).toThrow(/MONGO_URI/);
	});
});
