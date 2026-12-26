import { MongoClient } from 'mongodb';
import type { Database } from 'swebpanel-shared';

// MongoDB admin operations through the official driver: no shell, and the password of the admin
// connection never lands in a process list. Names are checked by the caller (dbNameSchema).
export class MongoAdmin {
	constructor(private readonly uri: string | undefined) {}

	get isConfigured(): boolean {
		return this.uri !== undefined;
	}

	// The admin connection without a database path: mongodump takes the database from --db.
	get dumpUri(): string {
		const url = new URL(this.uri ?? '');
		url.pathname = '/';
		return url.toString();
	}

	async version(): Promise<string> {
		return this.run(async (client) => String((await client.db('admin').command({ buildInfo: 1 })).version));
	}

	async list(): Promise<Omit<Database, 'project'>[]> {
		return this.run(async (client) => {
			const { databases } = await client.db('admin').admin().listDatabases({ authorizedDatabases: true });
			return Promise.all(databases.map(async (item) => ({
				engine: 'mongo' as const,
				name: item.name,
				owner: item.name,
				size: item.sizeOnDisk ?? 0,
				tables: await client.db(item.name).listCollections({}, { nameOnly: true }).toArray().then((items) => items.length, () => null),
				connections: null,
				file: null,
			})));
		});
	}

	async create(name: string, password: string): Promise<void> {
		await this.run((client) => client.db(name).command({ createUser: name, pwd: password, roles: [{ role: 'dbOwner', db: name }] }));
	}

	async remove(name: string): Promise<void> {
		await this.run(async (client) => {
			await client.db(name).command({ dropAllUsersFromDatabase: 1 });
			await client.db(name).dropDatabase();
		});
	}

	private async run<T>(action: (client: MongoClient) => Promise<T>): Promise<T> {
		if (this.uri === undefined) {
			throw new Error('MONGO_URI is not set');
		}
		const client = new MongoClient(this.uri, { serverSelectionTimeoutMS: 4000 });
		try {
			return await action(client);
		} finally {
			await client.close();
		}
	}
}
