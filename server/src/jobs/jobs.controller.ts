import { Controller, Get, Param } from '@nestjs/common';
import type { Job } from 'swebpanel-shared';
import { JobsService } from './jobs.service.js';

@Controller('jobs')
export class JobsController {
	constructor(private readonly jobs: JobsService) {}

	@Get(':id')
	get(@Param('id') id: string): Job {
		return this.jobs.get(id);
	}
}
