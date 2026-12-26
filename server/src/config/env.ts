import { resolve } from 'node:path';

export interface Env {
	HOST: string;
	PORT: number;
	// Panel state (allowed users, TOTP secrets, sessions, settings): SQLite file inside.
	DATA_DIR: string;
	// PAM service used to check Linux passwords (/etc/pam.d/<name>).
	PAM_SERVICE: string;
	// Linux account allowed into the panel on first start, while nobody else is.
	PANEL_INITIAL_ADMIN: string | undefined;
	// Mark the session cookie Secure. Turn off only for plain HTTP outside localhost.
	COOKIE_SECURE: boolean;
	// Built web app (web/dist) served on the same port; empty — API only (development).
	WEB_DIST: string | undefined;
	// Directory for backup archives.
	BACKUP_DIR: string;
	// Folders searched for SQLite files, besides /var/www and /srv (comma-separated absolute paths).
	SQLITE_ROOTS: string[];
	// Admin connection to MongoDB (the panel creates and drops databases and users through it); empty - MongoDB isn't managed.
	MONGO_URI: string | undefined;
}

function readBoolean(name: string, value: unknown, fallback: boolean): boolean {
	if (value === undefined || value === '') {
		return fallback;
	}
	if (value === 'true' || value === '1') {
		return true;
	}
	if (value === 'false' || value === '0') {
		return false;
	}
	throw new Error(`${name} must be true or false, got "${JSON.stringify(value)}"`);
}

function readOptional(value: unknown): string | undefined {
	return typeof value === 'string' && value !== '' ? value : undefined;
}

export function validateEnv(raw: Record<string, unknown>): Env {
	const host = raw.HOST ?? '127.0.0.1';
	if (typeof host !== 'string' || host === '') {
		throw new Error('HOST must be a non-empty string');
	}

	const port = Number(raw.PORT ?? 3000);
	if (!Number.isInteger(port) || port < 1 || port > 65535) {
		throw new Error(`PORT must be an integer 1-65535, got "${String(raw.PORT)}"`);
	}

	const pamService = readOptional(raw.PAM_SERVICE) ?? 'swebpanel';
	if (!/^[a-z][a-z0-9_-]*$/.test(pamService)) {
		throw new Error(`PAM_SERVICE must be a PAM service name, got "${pamService}"`);
	}

	const initialAdmin = readOptional(raw.PANEL_INITIAL_ADMIN);
	if (initialAdmin !== undefined && !/^[a-z_][a-z0-9_-]{0,31}$/.test(initialAdmin)) {
		throw new Error(`PANEL_INITIAL_ADMIN must be a Linux login, got "${initialAdmin}"`);
	}

	const webDist = readOptional(raw.WEB_DIST);

	const sqliteRoots = (readOptional(raw.SQLITE_ROOTS) ?? '').split(',').map((root) => root.trim()).filter(Boolean);
	for (const root of sqliteRoots) {
		if (!root.startsWith('/')) {
			throw new Error(`SQLITE_ROOTS must be absolute paths separated by commas, got "${root}"`);
		}
	}

	const mongoUri = readOptional(raw.MONGO_URI);
	if (mongoUri !== undefined && !/^mongodb(\+srv)?:\/\//.test(mongoUri)) {
		throw new Error('MONGO_URI must start with mongodb://');
	}

	return {
		...raw,
		HOST: host,
		PORT: port,
		DATA_DIR: resolve(readOptional(raw.DATA_DIR) ?? '/var/lib/swebpanel'),
		PAM_SERVICE: pamService,
		PANEL_INITIAL_ADMIN: initialAdmin,
		COOKIE_SECURE: readBoolean('COOKIE_SECURE', raw.COOKIE_SECURE, true),
		WEB_DIST: webDist === undefined ? undefined : resolve(webDist),
		BACKUP_DIR: resolve(readOptional(raw.BACKUP_DIR) ?? '/var/backups/swebpanel'),
		SQLITE_ROOTS: sqliteRoots.map((root) => resolve(root)),
		MONGO_URI: mongoUri,
	};
}
