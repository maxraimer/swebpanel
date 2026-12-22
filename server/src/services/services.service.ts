import { cpus } from 'node:os';
import { Injectable } from '@nestjs/common';
import type { Service, ServiceAction, ServiceState } from 'swebpanel-shared';
import { conflict, notFound } from '../common/api-exception.js';
import { counter, Systemd, unitNamePattern, unixTimestamp } from '../system/systemd.js';
import type { UnitProperties } from '../system/systemd.js';

const properties = ['Description', 'ActiveState', 'SubState', 'UnitFileState', 'Type', 'StateChangeTimestamp', 'MainPID', 'MemoryCurrent', 'CPUUsageNSec'];

// The panel must not stop itself: the page would lose its server mid-request.
const protectedUnits = new Set(['swebpanel.service', 'dbus.service', 'systemd-journald.service', 'systemd-logind.service']);

interface CpuSample {
	at: number;
	usage: number;
}

export function toState(active: string): ServiceState {
	if (active === 'failed') {
		return 'failed';
	}
	return active === 'active' || active === 'reloading' || active === 'activating' ? 'running' : 'stopped';
}

// Long-running services worth showing: anything failed, plus enabled or running ones,
// without one-shot setup units that only ran at boot ("active (exited)").
export function isInteresting(unit: UnitProperties): boolean {
	if (unit.ActiveState === 'failed') {
		return true;
	}
	if (unit.Id.includes('@') && unit.ActiveState !== 'active') {
		return false;
	}
	if (unit.Type === 'oneshot' || unit.SubState === 'exited') {
		return false;
	}
	return unit.UnitFileState === 'enabled' || unit.ActiveState === 'active';
}

@Injectable()
export class ServicesService {
	// CPU use needs two readings of the cumulative counter; the previous one per unit is kept here.
	private readonly cpuSamples = new Map<string, CpuSample>();
	private readonly cores = cpus().length || 1;

	constructor(private readonly systemd: Systemd) {}

	async list(): Promise<Service[]> {
		const names = await this.systemd.listServiceUnits();
		let units = (await this.systemd.show(names, properties)).filter(isInteresting);
		// First request after start: take a second reading shortly after, so CPU is known at once.
		if (units.some((unit) => !this.cpuSamples.has(unit.Id) && counter(unit.CPUUsageNSec) !== undefined)) {
			this.recordCpu(units);
			await new Promise((resolve) => setTimeout(resolve, 300));
			units = (await this.systemd.show(units.map((unit) => unit.Id), properties));
		}
		return units.map((unit) => this.toService(unit)).sort((a, b) => a.name.localeCompare(b.name));
	}

	async get(name: string): Promise<UnitProperties> {
		const unit = this.unitName(name);
		const [properties] = await this.systemd.show([unit], ['LoadState', 'ActiveState']);
		if (properties?.LoadState !== 'loaded') {
			throw notFound(`Сервіс ${name} не знайдено`);
		}
		return properties;
	}

	async act(name: string, action: ServiceAction) {
		const unit = this.unitName(name);
		await this.get(name);
		if (action !== 'start' && protectedUnits.has(unit)) {
			throw conflict(`Сервіс ${name} потрібен для роботи панелі, його не можна зупинити звідси`);
		}
		await this.systemd.action(action, unit);
	}

	async setEnabled(name: string, isEnabled: boolean) {
		const unit = this.unitName(name);
		await this.get(name);
		if (!isEnabled && protectedUnits.has(unit)) {
			throw conflict(`Автозапуск ${name} потрібен для роботи панелі`);
		}
		await this.systemd.action(isEnabled ? 'enable' : 'disable', unit);
	}

	// "nginx" and "nginx.service" both work; anything else than a unit name is a 404.
	private unitName(name: string): string {
		if (!unitNamePattern.test(name)) {
			throw notFound(`Сервіс ${name} не знайдено`);
		}
		return name.endsWith('.service') ? name : `${name}.service`;
	}

	private recordCpu(units: UnitProperties[]) {
		const now = performance.now();
		for (const unit of units) {
			const usage = counter(unit.CPUUsageNSec);
			if (usage !== undefined) {
				this.cpuSamples.set(unit.Id, { at: now, usage });
			}
		}
	}

	private toService(unit: UnitProperties): Service {
		const state = toState(unit.ActiveState);
		const pid = Number(unit.MainPID);
		const usage = counter(unit.CPUUsageNSec);
		const now = performance.now();
		const previous = this.cpuSamples.get(unit.Id);
		let cpu: number | undefined;
		if (usage !== undefined && previous !== undefined && now > previous.at && usage >= previous.usage) {
			// Nanoseconds of CPU per nanosecond of wall time, as a share of the whole machine.
			cpu = Math.round(((usage - previous.usage) / ((now - previous.at) * 1e6) / this.cores) * 1000) / 10;
		}
		if (usage !== undefined) {
			this.cpuSamples.set(unit.Id, { at: now, usage });
		}
		return {
			name: unit.Id.replace(/\.service$/, ''),
			description: unit.Description ?? '',
			state,
			isEnabled: unit.UnitFileState === 'enabled',
			since: unixTimestamp(unit.StateChangeTimestamp),
			pid: state === 'running' && pid > 0 ? pid : undefined,
			cpu: state === 'running' ? cpu : undefined,
			memory: state === 'running' ? counter(unit.MemoryCurrent) : undefined,
		};
	}
}
