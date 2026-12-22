import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { SystemModule } from '../system/system.module.js';
import { FirewallController } from './firewall.controller.js';
import { FirewallService } from './firewall.service.js';
import { ProjectPorts } from './project-ports.js';

@Module({
	imports: [DatabaseModule, SystemModule],
	controllers: [FirewallController],
	providers: [FirewallService, ProjectPorts],
	exports: [FirewallService, ProjectPorts],
})
export class FirewallModule {}
