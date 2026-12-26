import { z } from 'zod';

export const dbEngineSchema = z.enum(['postgres', 'mysql', 'mongo']);

export const dbNameSchema = z.string().regex(/^[a-z_][a-z0-9_]{0,62}$/, 'Малі латинські літери, цифри й «_», на початку — літера');

export const databaseSchema = z.object({
	engine: z.enum(['postgres', 'mysql', 'mongo', 'sqlite']),
	name: z.string(),
	owner: z.string(),
	project: z.string().nullable(),
	size: z.int().nullable(),
	tables: z.int().nullable(),
	connections: z.int().nullable(),
	// SQLite only: where the file is.
	file: z.string().nullable(),
});

export const dbServerSchema = z.object({
	engine: dbEngineSchema,
	title: z.string(),
	isInstalled: z.boolean(),
	isRunning: z.boolean(),
	version: z.string(),
	port: z.int(),
	unit: z.string(),
	// Why the server can't be used yet (installed, but not set up), or ''.
	note: z.string(),
});

export const databasesSchema = z.object({
	databases: z.array(databaseSchema),
	servers: z.array(dbServerSchema),
});

export const createDatabaseRequestSchema = z.object({
	engine: dbEngineSchema,
	name: dbNameSchema,
	// '' — no project; otherwise DATABASE_URL goes to the project's .env.
	project: z.string().max(64),
});

// '' - unlink.
export const setDatabaseProjectRequestSchema = z.object({ project: z.string().max(64) });

export const createdDatabaseSchema = z.object({
	connectionString: z.string(),
	password: z.string(),
	envFile: z.string().nullable(),
});

export type Database = z.infer<typeof databaseSchema>;
export type DbEngine = z.infer<typeof dbEngineSchema>;
export type DbServer = z.infer<typeof dbServerSchema>;
export type Databases = z.infer<typeof databasesSchema>;
export type CreateDatabaseRequest = z.infer<typeof createDatabaseRequestSchema>;
export type SetDatabaseProjectRequest = z.infer<typeof setDatabaseProjectRequestSchema>;
export type CreatedDatabase = z.infer<typeof createdDatabaseSchema>;
