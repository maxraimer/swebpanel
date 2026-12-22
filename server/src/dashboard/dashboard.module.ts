import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { SystemModule } from '../system/system.module.js';
import { DashboardController } from './dashboard.controller.js';
import { DashboardService } from './dashboard.service.js';
import { MetricsSampler } from './metrics-sampler.js';
import { MonitorService } from './monitor.service.js';
import { UpdatesService } from './updates.service.js';

@Module({
	imports: [SystemModule, AuditModule, DatabaseModule, NotificationsModule],
	controllers: [DashboardController],
	providers: [DashboardService, MetricsSampler, MonitorService, UpdatesService],
	exports: [DashboardService],
})
export class DashboardModule {}
