import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { DomainsModule } from '../domains/domains.module.js';
import { FirewallModule } from '../firewall/firewall.module.js';
import { JobsModule } from '../jobs/jobs.module.js';
import { NginxModule } from '../nginx/nginx.module.js';
import { SystemModule } from '../system/system.module.js';
import { ProjectsController } from './projects.controller.js';
import { ProjectsService } from './projects.service.js';

@Module({
	imports: [DatabaseModule, SystemModule, JobsModule, FirewallModule, DomainsModule, NginxModule],
	controllers: [ProjectsController],
	providers: [ProjectsService],
	exports: [ProjectsService],
})
export class ProjectsModule {}
