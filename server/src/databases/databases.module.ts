import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { SystemModule } from '../system/system.module.js';
import { DatabasesController } from './databases.controller.js';
import { DatabasesService } from './databases.service.js';

@Module({
	imports: [DatabaseModule, SystemModule],
	controllers: [DatabasesController],
	providers: [DatabasesService],
	exports: [DatabasesService],
})
export class DatabasesModule {}
