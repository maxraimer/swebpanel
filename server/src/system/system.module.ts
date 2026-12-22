import { Module } from '@nestjs/common';
import { CommandRunner } from './command-runner.js';
import { LinuxAccounts } from './linux-accounts.js';
import { Systemd } from './systemd.js';

@Module({
	providers: [CommandRunner, LinuxAccounts, Systemd],
	exports: [CommandRunner, LinuxAccounts, Systemd],
})
export class SystemModule {}
