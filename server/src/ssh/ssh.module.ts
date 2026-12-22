import { Module } from '@nestjs/common';
import { SystemModule } from '../system/system.module.js';
import { SshController } from './ssh.controller.js';
import { SshService } from './ssh.service.js';

@Module({
	imports: [SystemModule],
	controllers: [SshController],
	providers: [SshService],
})
export class SshModule {}
