import { Body, Controller, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { updateServiceRequestSchema } from 'swebpanel-shared';
import type { Service, UpdateServiceRequest } from 'swebpanel-shared';
import { Elevated, param } from '../auth/decorators.js';
import { ZodPipe } from '../common/zod.js';
import { ServicesService } from './services.service.js';

@Controller('services')
export class ServicesController {
	constructor(private readonly services: ServicesService) {}

	@Get()
	list(): Promise<Service[]> {
		return this.services.list();
	}

	@Elevated((request) => `Запустити сервіс ${param(request, 'name')}`)
	@Post(':name/start')
	@HttpCode(204)
	async start(@Param('name') name: string) {
		await this.services.act(name, 'start');
	}

	@Elevated((request) => `Зупинити сервіс ${param(request, 'name')}`)
	@Post(':name/stop')
	@HttpCode(204)
	async stop(@Param('name') name: string) {
		await this.services.act(name, 'stop');
	}

	@Elevated((request) => `Перезапустити сервіс ${param(request, 'name')}`)
	@Post(':name/restart')
	@HttpCode(204)
	async restart(@Param('name') name: string) {
		await this.services.act(name, 'restart');
	}

	@Elevated((request) => `Змінити автозапуск сервісу ${param(request, 'name')}`)
	@Patch(':name')
	@HttpCode(204)
	async update(@Param('name') name: string, @Body(new ZodPipe(updateServiceRequestSchema)) body: UpdateServiceRequest) {
		await this.services.setEnabled(name, body.isEnabled);
	}
}
