// Applied in order once each (PRAGMA user_version counts them). Never edit a released one: add a new one.
export const migrations: string[] = [
	`
	CREATE TABLE panel_users (
		login TEXT PRIMARY KEY,
		totp_secret TEXT,
		totp_configured_at TEXT,
		totp_last_step INTEGER NOT NULL DEFAULT 0,
		recovery_codes TEXT NOT NULL DEFAULT '[]',
		created_at TEXT NOT NULL
	);
	CREATE TABLE sessions (
		token_hash TEXT PRIMARY KEY,
		login TEXT NOT NULL,
		state TEXT NOT NULL CHECK (state IN ('totp', 'totp-setup', 'active')),
		pending_secret TEXT,
		created_at TEXT NOT NULL,
		last_seen_at TEXT NOT NULL,
		expires_at TEXT NOT NULL,
		elevated_until TEXT,
		ip TEXT NOT NULL DEFAULT '',
		user_agent TEXT NOT NULL DEFAULT ''
	);
	CREATE INDEX sessions_login ON sessions (login);
	CREATE TABLE settings (
		key TEXT PRIMARY KEY,
		value TEXT NOT NULL
	);
	CREATE TABLE audit_log (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		at TEXT NOT NULL,
		login TEXT NOT NULL,
		action TEXT NOT NULL,
		target TEXT NOT NULL DEFAULT '',
		ok INTEGER NOT NULL
	);
	`,
	`
	CREATE TABLE projects (
		name TEXT PRIMARY KEY,
		type TEXT NOT NULL,
		data TEXT NOT NULL,
		created_at TEXT NOT NULL
	);
	CREATE TABLE backups (
		id TEXT PRIMARY KEY,
		target TEXT NOT NULL,
		kind TEXT NOT NULL,
		file TEXT NOT NULL,
		size INTEGER NOT NULL DEFAULT 0,
		state TEXT NOT NULL,
		message TEXT NOT NULL DEFAULT '',
		started_at TEXT NOT NULL,
		finished_at TEXT
	);
	`,
	`
	CREATE TABLE firewall_disabled (
		id TEXT PRIMARY KEY,
		rule TEXT NOT NULL,
		created_at TEXT NOT NULL
	);
	CREATE TABLE firewall_projects (
		id TEXT PRIMARY KEY,
		project TEXT NOT NULL
	);
	`,
	`
	CREATE TABLE domains (
		name TEXT PRIMARY KEY,
		project TEXT,
		port INTEGER NOT NULL DEFAULT 0,
		www TEXT NOT NULL,
		https INTEGER NOT NULL,
		hsts INTEGER NOT NULL,
		created_at TEXT NOT NULL
	);
	`,
	`
	CREATE TABLE databases (
		engine TEXT NOT NULL,
		name TEXT NOT NULL,
		project TEXT,
		created_at TEXT NOT NULL,
		PRIMARY KEY (engine, name)
	);
	`,
	`
	-- The placeholder table from the first migration was never used: replaced by this one.
	DROP TABLE IF EXISTS backups;
	CREATE TABLE backups (
		id TEXT PRIMARY KEY,
		started_at TEXT NOT NULL,
		finished_at TEXT,
		size INTEGER,
		includes_files INTEGER NOT NULL,
		includes_databases INTEGER NOT NULL,
		is_scheduled INTEGER NOT NULL,
		state TEXT NOT NULL,
		error TEXT
	);
	`,
];
