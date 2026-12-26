import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { SettingsStoreModule } from '../settings/settings-store.module.js';
import { SystemModule } from '../system/system.module.js';
import { TerminalAccess } from './terminal-access.service.js';
import { TerminalController } from './terminal.controller.js';
import { TerminalGateway } from './terminal.gateway.js';

@Module({
	imports: [AuditModule, AuthModule, SettingsStoreModule, SystemModule],
	controllers: [TerminalController],
	providers: [TerminalGateway, TerminalAccess],
})
export class TerminalModule {}
