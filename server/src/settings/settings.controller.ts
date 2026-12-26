import { Body, Controller, Get, HttpCode, Post, Put, Req } from '@nestjs/common';
import type { Request } from 'express';
import { settingsSchema } from 'swebpanel-shared';
import type { Settings, SettingsInfo } from 'swebpanel-shared';
import { CurrentSession, Elevated } from '../auth/decorators.js';
import type { Session } from '../auth/sessions.repository.js';
import { ZodPipe } from '../common/zod.js';
import { SettingsService } from './settings.service.js';

@Controller('settings')
export class SettingsController {
	constructor(private readonly settings: SettingsService) {}

	@Get()
	info(@CurrentSession() session: Session, @Req() request: Request): Promise<SettingsInfo> {
		return this.settings.info(session.login, request.ip ?? '');
	}

	@Elevated('Змінити налаштування панелі')
	@Put()
	@HttpCode(204)
	async save(@Body(new ZodPipe(settingsSchema)) body: Settings, @Req() request: Request, @CurrentSession() session: Session) {
		await this.settings.save(body, request.ip ?? '', session);
	}

	// Takes the settings from the form, so they can be tried before saving.
	@Post('test-notification')
	@HttpCode(200)
	async test(@Body(new ZodPipe(settingsSchema)) body: Settings): Promise<{ channels: string[] }> {
		return { channels: await this.settings.sendTest(body) };
	}
}
