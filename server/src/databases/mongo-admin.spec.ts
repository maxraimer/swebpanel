import { MongoAdmin } from './mongo-admin.js';

describe('MongoAdmin', () => {
	it('is not configured without a URI', () => {
		expect(new MongoAdmin(undefined).isConfigured).toBe(false);
		expect(new MongoAdmin('mongodb://127.0.0.1:27017').isConfigured).toBe(true);
	});

	it('drops the database path from the dump URI and keeps the options', () => {
		const uri = new MongoAdmin('mongodb://admin:p%40ss@127.0.0.1:27017/admin?authSource=admin').dumpUri;
		expect(uri).toBe('mongodb://admin:p%40ss@127.0.0.1:27017/?authSource=admin');
	});
});
