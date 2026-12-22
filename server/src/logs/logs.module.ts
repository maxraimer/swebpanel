import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { SystemModule } from '../system/system.module.js';
import { LogsController } from './logs.controller.js';
import { LogsService } from './logs.service.js';

@Module({
	imports: [SystemModule, AuthModule],
	controllers: [LogsController],
	providers: [LogsService],
})
export class LogsModule {}
