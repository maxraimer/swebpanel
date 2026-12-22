import { readFile, readlink, rename, writeFile } from 'node:fs/promises';
import { Injectable } from '@nestjs/common';
import { CommandRunner } from '../system/command-runner.js';

const autoUpgradesFile = '/etc/apt/apt.conf.d/20auto-upgrades';

// Settings that live in the system, not in the panel's database.
@Injectable()
export class SystemSettings {
	constructor(private readonly runner: CommandRunner) {}

	async timezone(): Promise<string> {
		const link = await readlink('/etc/localtime').catch(() => '');
		const match = /zoneinfo\/(.+)$/.exec(link);
		if (!match) {
			return 'UTC';
		}
		return match[1] === 'Etc/UTC' ? 'UTC' : match[1];
	}

	timezones(): string[] {
		return ['UTC', ...Intl.supportedValuesOf('timeZone').filter((zone) => zone !== 'UTC')];
	}

	async setTimezone(zone: string) {
		await this.runner.run('timedatectl', ['set-timezone', zone]);
	}

	async autoSecurityUpdates(): Promise<boolean> {
		const text = await readFile(autoUpgradesFile, 'utf8').catch(() => '');
		return /APT::Periodic::Unattended-Upgrade\s+"1"/.test(text);
	}

	isUnattendedInstalled(): Promise<boolean> {
		return readFile('/usr/bin/unattended-upgrade').then(() => true, () => false);
	}

	async setAutoSecurityUpdates(isEnabled: boolean) {
		const value = isEnabled ? '1' : '0';
		const text = `APT::Periodic::Update-Package-Lists "${value}";\nAPT::Periodic::Unattended-Upgrade "${value}";\n`;
		await writeFile(`${autoUpgradesFile}.swebpanel`, text, { mode: 0o644 });
		await rename(`${autoUpgradesFile}.swebpanel`, autoUpgradesFile);
	}
}
