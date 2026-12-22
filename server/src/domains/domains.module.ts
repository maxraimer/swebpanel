import { Module } from '@nestjs/common';
import { DashboardModule } from '../dashboard/dashboard.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { JobsModule } from '../jobs/jobs.module.js';
import { NginxModule } from '../nginx/nginx.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { SettingsStoreModule } from '../settings/settings-store.module.js';
import { SystemModule } from '../system/system.module.js';
import { DomainsController } from './domains.controller.js';
import { DomainsService } from './domains.service.js';

@Module({
	imports: [DatabaseModule, NginxModule, SystemModule, JobsModule, SettingsStoreModule, NotificationsModule, DashboardModule],
	controllers: [DomainsController],
	providers: [DomainsService],
	exports: [DomainsService],
})
export class DomainsModule {}
