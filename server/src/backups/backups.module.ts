import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { DatabasesModule } from '../databases/databases.module.js';
import { JobsModule } from '../jobs/jobs.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { SystemModule } from '../system/system.module.js';
import { BackupsController } from './backups.controller.js';
import { BackupsService } from './backups.service.js';

@Module({
	imports: [DatabaseModule, DatabasesModule, JobsModule, NotificationsModule, SystemModule],
	controllers: [BackupsController],
	providers: [BackupsService],
})
export class BackupsModule {}
