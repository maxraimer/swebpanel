import { readFile, statfs } from 'node:fs/promises';
import { cpus, networkInterfaces, totalmem } from 'node:os';
import { Injectable } from '@nestjs/common';
import type { Dashboard } from 'swebpanel-shared';
import { AuditService } from '../audit/audit.service.js';
import { DatabaseService } from '../database/database.service.js';
import { Systemd, counter } from '../system/systemd.js';
import { MetricsSampler } from './metrics-sampler.js';
import { UpdatesService } from './updates.service.js';

// "MemAvailable:    5242880 kB" → bytes
function meminfoValue(text: string, key: string): number {
	return Number(new RegExp(`^${key}:\\s+(\\d+)`, 'm').exec(text)?.[1] ?? 0) * 1024;
}

export interface CertificateSource {
	expiring(days: number): Promise<{ domain: string; daysLeft: number }[]>;
}

@Injectable()
export class DashboardService {
	private certificates: CertificateSource | null = null;

	constructor(
		private readonly sampler: MetricsSampler,
		private readonly updates: UpdatesService,
		private readonly systemd: Systemd,
		private readonly audit: AuditService,
		private readonly database: DatabaseService,
	) {}

	// The domains feature registers itself here, so this module doesn't import it.
	useCertificates(source: CertificateSource) {
		this.certificates = source;
	}

	async get(): Promise<Dashboard> {
		const [meminfo, loadavg, uptime, disk, failed, projects, certificates] = await Promise.all([
			readFile('/proc/meminfo', 'utf8'),
			readFile('/proc/loadavg', 'utf8'),
			readFile('/proc/uptime', 'utf8'),
			statfs('/'),
			this.failedServices(),
			this.projects(),
			this.certificates?.expiring(14).catch(() => []) ?? Promise.resolve([]),
		]);
		const load = loadavg.split(' ').slice(0, 3).map(Number) as [number, number, number];
		const total = meminfoValue(meminfo, 'MemTotal') || totalmem();
		const traffic = this.sampler.trafficDay();
		const rates = this.sampler.networkRates();
		const addresses = Object.values(networkInterfaces()).flat()
			.filter((item) => item !== undefined && !item.internal && (item.family === 'IPv4' || !item.address.startsWith('fe80')))
			.map((item) => item!.address);

		return {
			cpu: { percent: this.sampler.cpuPercent(), cores: cpus().length, load },
			memory: { used: total - meminfoValue(meminfo, 'MemAvailable'), total },
			disk: { used: (disk.blocks - disk.bfree) * disk.bsize, total: disk.blocks * disk.bsize, mount: '/' },
			bootedAt: new Date(Date.now() - Number(uptime.split(' ')[0]) * 1000).toISOString(),
			network: { rxRate: rates.rx, txRate: rates.tx, rxDay: traffic.rx, txDay: traffic.tx, addresses },
			cpuHistory: this.sampler.cpuHistory(),
			projects,
			events: this.audit.recent(8),
			failedServices: failed,
			certificates,
			updates: this.updates.summary(),
		};
	}

	private async failedServices(): Promise<Dashboard['failedServices']> {
		const units = await this.systemd.failedServiceUnits();
		const details = await this.systemd.show(units, ['StateChangeTimestamp']);
		return details.map((unit) => {
			const changed = counter(unit.StateChangeTimestamp?.replace(/^@/, ''));
			return { name: unit.Id.replace(/\.service$/, ''), since: changed === undefined ? null : changed };
		});
	}

	private async projects(): Promise<Dashboard['projects']> {
		const rows = this.database.all<{ name: string; data: string }>('SELECT name, data FROM projects ORDER BY name');
		const parsed = rows.map((row) => ({ name: row.name, ...(JSON.parse(row.data) as { title?: string; unit?: string }) }));
		const units = parsed.map((project) => project.unit).filter((unit): unit is string => unit !== undefined);
		const states = new Map((await this.systemd.show(units, ['ActiveState'])).map((unit) => [unit.Id, unit.ActiveState]));
		return parsed.map((project) => {
			const state = project.unit === undefined ? undefined : states.get(project.unit);
			return { name: project.name, title: project.title ?? project.name, state: state === 'active' ? 'running' : state === 'failed' ? 'failed' : 'stopped' };
		});
	}
}
