import { Injectable } from '@nestjs/common';
import { CommandRunner } from './command-runner.js';

export type UnitProperties = Record<string, string>;

export const unitNamePattern = /^[A-Za-z0-9@._:-]{1,200}$/;

// Parses `systemctl show` output: "Key=value" lines, one block per unit separated by blank lines.
export function parseShow(output: string): UnitProperties[] {
	return output.split(/\n\n+/).map((block) => {
		const properties: UnitProperties = {};
		for (const line of block.split('\n')) {
			const index = line.indexOf('=');
			if (index > 0) {
				properties[line.slice(0, index)] = line.slice(index + 1);
			}
		}
		return properties;
	}).filter((properties) => properties.Id !== undefined);
}

// "@1797931645" (with --timestamp=unix) → ISO date; empty or 0 → undefined.
export function unixTimestamp(value: string | undefined): string | undefined {
	const seconds = Number(value?.replace(/^@/, '') ?? '');
	return Number.isFinite(seconds) && seconds > 0 ? new Date(seconds * 1000).toISOString() : undefined;
}

// "[not set]" and the "infinity" marker (2^64 - 1) are not numbers.
export function counter(value: string | undefined): number | undefined {
	if (value === undefined || !/^\d+$/.test(value) || value === '18446744073709551615') {
		return undefined;
	}
	return Number(value);
}

@Injectable()
export class Systemd {
	constructor(private readonly runner: CommandRunner) {}

	async listServiceUnits(): Promise<string[]> {
		const { stdout } = await this.runner.run('systemctl', ['list-units', '--type=service', '--all', '--output=json', '--no-pager', '--plain']);
		const units = JSON.parse(stdout) as { unit: string; load: string }[];
		return units.filter((unit) => unit.load === 'loaded').map((unit) => unit.unit);
	}

	async failedServiceUnits(): Promise<string[]> {
		const { stdout } = await this.runner.run('systemctl', ['list-units', '--type=service', '--state=failed', '--output=json', '--no-pager', '--plain']);
		return (JSON.parse(stdout) as { unit: string }[]).map((unit) => unit.unit);
	}

	async show(units: readonly string[], properties: readonly string[]): Promise<UnitProperties[]> {
		if (units.length === 0) {
			return [];
		}
		const { stdout } = await this.runner.run('systemctl', ['show', '--timestamp=unix', `--property=${['Id', ...properties].join(',')}`, '--', ...units]);
		return parseShow(stdout);
	}

	async action(verb: 'start' | 'stop' | 'restart' | 'reload' | 'enable' | 'disable' | 'daemon-reload', unit?: string) {
		await this.runner.run('systemctl', unit === undefined ? [verb] : [verb, '--', unit], { timeoutMs: 90_000 });
	}
}
