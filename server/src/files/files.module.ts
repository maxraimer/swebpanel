import { Module } from '@nestjs/common';
import { SystemModule } from '../system/system.module.js';
import { FilesController } from './files.controller.js';
import { FilesService } from './files.service.js';

@Module({
	imports: [SystemModule],
	controllers: [FilesController],
	providers: [FilesService],
})
export class FilesModule {}
