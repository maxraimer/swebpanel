import type { ProjectKind } from 'swebpanel-shared';
import type { DatabaseService } from '../database/database.service.js';

// What the panel keeps about a project (the rest is read from the system: unit state, resources).
export interface ProjectRecord {
	name: string;
	kind: ProjectKind;
	title: string;
	user: string;
	directory: string;
	// The app's code (a git clone or the uploaded files).
	appDirectory: string;
	unit: string | null;
	ports: { port: number; protocol: 'tcp' | 'udp'; isPublic: boolean }[];
	// Where nginx sends a domain: a local port or a web root (static and PHP).
	web: { kind: 'proxy'; port: number } | { kind: 'static'; root: string } | { kind: 'php'; root: string; socket: string } | null;
	repo: string | null;
	branch: string;
	buildCommand: string;
	lastDeploy: { commit: string; at: string } | null;
	createdAt: string;
}

export function readProjects(database: DatabaseService): ProjectRecord[] {
	return database.all<{ name: string; data: string; created_at: string }>('SELECT name, data, created_at FROM projects ORDER BY name')
		.map((row) => ({ ...(JSON.parse(row.data) as Omit<ProjectRecord, 'name' | 'createdAt'>), name: row.name, createdAt: row.created_at }));
}

export function readProject(database: DatabaseService, name: string): ProjectRecord | null {
	return readProjects(database).find((project) => project.name === name) ?? null;
}

export function writeProject(database: DatabaseService, project: ProjectRecord) {
	const { name, createdAt, ...data } = project;
	database.run(
		'INSERT INTO projects (name, type, data, created_at) VALUES (?, ?, ?, ?) ON CONFLICT (name) DO UPDATE SET type = excluded.type, data = excluded.data',
		name,
		project.kind,
		JSON.stringify(data),
		createdAt,
	);
}
