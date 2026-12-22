import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { createSiteRequestSchema, saveNginxSiteSchema } from 'swebpanel-shared';
import type { CreateSiteRequest, NginxSiteContent, NginxStatus, NginxTest, Preview, SaveNginxSite } from 'swebpanel-shared';
import { Elevated, param } from '../auth/decorators.js';
import { ZodPipe } from '../common/zod.js';
import { NginxService } from './nginx.service.js';

@Controller('nginx')
export class NginxController {
	constructor(private readonly nginx: NginxService) {}

	@Get()
	status(): Promise<NginxStatus> {
		return this.nginx.status();
	}

	@Post('test')
	@HttpCode(200)
	test(): Promise<NginxTest> {
		return this.nginx.test();
	}

	@Elevated('Перезавантажити nginx')
	@Post('reload')
	@HttpCode(204)
	async reload() {
		await this.nginx.reload();
	}

	@Post('sites/preview')
	@HttpCode(200)
	preview(@Body(new ZodPipe(createSiteRequestSchema)) body: CreateSiteRequest): Preview {
		return this.nginx.preview(body);
	}

	@Elevated((request) => `Створити сайт nginx ${String((request.body as { domains?: string[] } | undefined)?.domains?.[0] ?? '')}`)
	@Post('sites')
	@HttpCode(204)
	async create(@Body(new ZodPipe(createSiteRequestSchema)) body: CreateSiteRequest) {
		await this.nginx.create(body);
	}

	@Get('sites/:file')
	read(@Param('file') file: string): Promise<NginxSiteContent> {
		return this.nginx.read(file);
	}

	@Elevated((request) => `Змінити конфігурацію nginx ${param(request, 'file')}`)
	@Put('sites/:file')
	@HttpCode(204)
	async save(@Param('file') file: string, @Body(new ZodPipe(saveNginxSiteSchema)) body: SaveNginxSite) {
		await this.nginx.save(file, body.content, body.isEnabled);
	}

	@Elevated((request) => `Видалити конфігурацію nginx ${param(request, 'file')}`)
	@Delete('sites/:file')
	@HttpCode(204)
	async remove(@Param('file') file: string) {
		await this.nginx.remove(file);
	}
}
