import { Controller, Get, HttpCode, Post } from '@nestjs/common';
import type { Dashboard, Updates } from 'swebpanel-shared';
import { Elevated } from '../auth/decorators.js';
import { DashboardService } from './dashboard.service.js';
import { UpdatesService } from './updates.service.js';

@Controller()
export class DashboardController {
	constructor(private readonly dashboard: DashboardService, private readonly updates: UpdatesService) {}

	@Get('dashboard')
	get(): Promise<Dashboard> {
		return this.dashboard.get();
	}

	@Get('updates')
	state(): Promise<Updates> {
		return this.updates.state();
	}

	@Post('updates/check')
	@HttpCode(204)
	async check() {
		await this.updates.check();
	}

	@Elevated('Встановити оновлення пакетів (apt-get upgrade)')
	@Post('updates/apply')
	@HttpCode(202)
	apply() {
		this.updates.start();
	}
}
