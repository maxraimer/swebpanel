import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { SettingsStoreModule } from '../settings/settings-store.module.js';
import { SystemModule } from '../system/system.module.js';
import { TerminalGateway } from './terminal.gateway.js';

@Module({
	imports: [AuditModule, AuthModule, SettingsStoreModule, SystemModule],
	providers: [TerminalGateway],
})
export class TerminalModule {}
