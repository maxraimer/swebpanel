import { Module } from '@nestjs/common';
import { SystemModule } from '../system/system.module.js';
import { NginxController } from './nginx.controller.js';
import { NginxService } from './nginx.service.js';

@Module({
	imports: [SystemModule],
	controllers: [NginxController],
	providers: [NginxService],
	exports: [NginxService],
})
export class NginxModule {}
