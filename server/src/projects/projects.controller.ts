import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { createProjectRequestSchema } from 'swebpanel-shared';
import type { CreateProjectRequest, JobStarted, Preview, Project, ProjectSuggestion } from 'swebpanel-shared';
import { z } from 'zod';
import { bodyField, Elevated, param } from '../auth/decorators.js';
import { ZodPipe } from '../common/zod.js';
import { ProjectsService } from './projects.service.js';

const removeFilesSchema = z.stringbool().default(false);

@Controller('projects')
export class ProjectsController {
	constructor(private readonly projects: ProjectsService) {}

	@Get()
	list(): Promise<Project[]> {
		return this.projects.list();
	}

	@Get('suggestion')
	suggestion(): Promise<ProjectSuggestion> {
		return this.projects.suggestion();
	}

	@Post('preview')
	@HttpCode(200)
	preview(@Body(new ZodPipe(createProjectRequestSchema)) body: CreateProjectRequest): Promise<Preview> {
		return this.projects.preview(body);
	}

	@Elevated((request) => `Створити проект ${bodyField(request, 'name')}: користувача, теку, сервіс`)
	@Post()
	@HttpCode(202)
	async create(@Body(new ZodPipe(createProjectRequestSchema)) body: CreateProjectRequest): Promise<JobStarted> {
		return { jobId: await this.projects.create(body) };
	}

	@Elevated((request) => `Запустити проект ${param(request, 'name')}`)
	@Post(':name/start')
	@HttpCode(204)
	async start(@Param('name') name: string) {
		await this.projects.action(name, 'start');
	}

	@Elevated((request) => `Зупинити проект ${param(request, 'name')}`)
	@Post(':name/stop')
	@HttpCode(204)
	async stop(@Param('name') name: string) {
		await this.projects.action(name, 'stop');
	}

	@Elevated((request) => `Перезапустити проект ${param(request, 'name')}`)
	@Post(':name/restart')
	@HttpCode(204)
	async restart(@Param('name') name: string) {
		await this.projects.action(name, 'restart');
	}

	@Elevated((request) => `Деплой проекту ${param(request, 'name')}`)
	@Post(':name/deploy')
	@HttpCode(202)
	deploy(@Param('name') name: string): JobStarted {
		return { jobId: this.projects.deploy(name) };
	}

	@Elevated((request) => `Показати ключ для git проекту ${param(request, 'name')}`)
	@Post(':name/deploy-key')
	@HttpCode(200)
	async deployKey(@Param('name') name: string): Promise<{ publicKey: string }> {
		return { publicKey: await this.projects.deployKey(name) };
	}

	@Get(':name/removal')
	removal(@Param('name') name: string, @Query('removeFiles', new ZodPipe(removeFilesSchema)) removeFiles: boolean): Preview {
		return this.projects.removalPreview(name, removeFiles);
	}

	@Elevated((request) => `Видалити проект ${param(request, 'name')}`)
	@Delete(':name')
	@HttpCode(204)
	async remove(@Param('name') name: string, @Query('removeFiles', new ZodPipe(removeFilesSchema)) removeFiles: boolean) {
		await this.projects.remove(name, removeFiles);
	}
}
