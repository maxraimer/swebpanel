import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';

interface ProjectRow {
	name: string;
	data: string;
}

// Ports reserved by projects, read straight from their table (no import of the projects feature).
@Injectable()
export class ProjectPorts {
	constructor(private readonly database: DatabaseService) {}

	list(): Promise<{ port: number; protocol: 'tcp' | 'udp'; project: string; user: string }[]> {
		const rows = this.database.all<ProjectRow>('SELECT name, data FROM projects');
		return Promise.resolve(rows.flatMap((row) => {
			const data = JSON.parse(row.data) as { ports?: { port: number; protocol: 'tcp' | 'udp' }[]; user?: string };
			return (data.ports ?? []).map((item) => ({ ...item, project: row.name, user: data.user ?? row.name }));
		}));
	}
}
