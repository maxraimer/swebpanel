import { readFile } from 'node:fs/promises';
import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';

interface CpuTimes {
	busy: number;
	total: number;
}

interface NetTotals {
	rx: number;
	tx: number;
}

const sampleMs = 10_000;
const hourMs = 3600_000;

// "cpu  52340 26 7709 12238625 990 0 7141 0 ..." — user nice system idle iowait irq softirq steal.
export function parseCpu(stat: string): CpuTimes {
	const fields = stat.split('\n')[0].trim().split(/\s+/).slice(1, 9).map(Number);
	const idle = fields[3] + fields[4];
	const total = fields.reduce((sum, value) => sum + value, 0);
	return { busy: total - idle, total };
}

// /proc/net/dev without the loopback and virtual bridges of containers.
export function parseNetDev(text: string): NetTotals {
	let rx = 0;
	let tx = 0;
	for (const line of text.split('\n').slice(2)) {
		const [name, rest] = line.split(':');
		const iface = name?.trim();
		if (!rest || iface === 'lo' || /^(veth|docker|br-|virbr)/.test(iface)) {
			continue;
		}
		const fields = rest.trim().split(/\s+/).map(Number);
		rx += fields[0];
		tx += fields[8];
	}
	return { rx, tx };
}

// Samples CPU and network every 10 s and keeps hourly CPU averages and per-hour traffic for a day.
// Memory only: after a restart the history starts again.
@Injectable()
export class MetricsSampler implements OnModuleInit, OnModuleDestroy {
	private readonly logger = new Logger(MetricsSampler.name);
	private timer: NodeJS.Timeout | undefined;
	private lastCpu: CpuTimes | null = null;
	private lastNet: (NetTotals & { at: number }) | null = null;
	private cpuNow = 0;
	private rates = { rx: 0, tx: 0 };
	// hour start (ms) → sums for that hour
	private readonly hours = new Map<number, { cpuSum: number; cpuCount: number; rx: number; tx: number }>();

	onModuleInit() {
		void this.sample();
		this.timer = setInterval(() => void this.sample(), sampleMs);
		this.timer.unref();
	}

	onModuleDestroy() {
		clearInterval(this.timer);
	}

	cpuPercent(): number {
		return this.cpuNow;
	}

	networkRates() {
		return this.rates;
	}

	// 24 values, the last is the current hour.
	cpuHistory(): (number | null)[] {
		const current = Math.floor(Date.now() / hourMs) * hourMs;
		return Array.from({ length: 24 }, (_, index) => {
			const bucket = this.hours.get(current - (23 - index) * hourMs);
			return bucket && bucket.cpuCount > 0 ? Math.round(bucket.cpuSum / bucket.cpuCount) : null;
		});
	}

	trafficDay() {
		let rx = 0;
		let tx = 0;
		for (const bucket of this.hours.values()) {
			rx += bucket.rx;
			tx += bucket.tx;
		}
		return { rx, tx };
	}

	private async sample() {
		try {
			const [stat, netDev] = await Promise.all([readFile('/proc/stat', 'utf8'), readFile('/proc/net/dev', 'utf8')]);
			const now = Date.now();
			const hour = Math.floor(now / hourMs) * hourMs;
			const bucket = this.hours.get(hour) ?? { cpuSum: 0, cpuCount: 0, rx: 0, tx: 0 };
			this.hours.set(hour, bucket);
			for (const key of this.hours.keys()) {
				if (key <= hour - 24 * hourMs) {
					this.hours.delete(key);
				}
			}

			const cpu = parseCpu(stat);
			if (this.lastCpu && cpu.total > this.lastCpu.total) {
				this.cpuNow = Math.round(((cpu.busy - this.lastCpu.busy) / (cpu.total - this.lastCpu.total)) * 1000) / 10;
				bucket.cpuSum += this.cpuNow;
				bucket.cpuCount++;
			}
			this.lastCpu = cpu;

			const net = parseNetDev(netDev);
			if (this.lastNet) {
				const seconds = (now - this.lastNet.at) / 1000;
				// Counters go back when an interface is re-created: skip that sample.
				const rx = Math.max(0, net.rx - this.lastNet.rx);
				const tx = Math.max(0, net.tx - this.lastNet.tx);
				this.rates = { rx: rx / seconds, tx: tx / seconds };
				bucket.rx += rx;
				bucket.tx += tx;
			}
			this.lastNet = { ...net, at: now };
		} catch (error) {
			this.logger.warn(`Не вдалося зняти метрики: ${String(error)}`);
		}
	}
}
