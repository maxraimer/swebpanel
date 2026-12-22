import { Module } from '@nestjs/common';
import { SystemModule } from '../system/system.module.js';
import { ServicesController } from './services.controller.js';
import { ServicesService } from './services.service.js';

@Module({
	imports: [SystemModule],
	controllers: [ServicesController],
	providers: [ServicesService],
})
export class ServicesModule {}
