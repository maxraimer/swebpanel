import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put } from '@nestjs/common';
import type { Request } from 'express';
import { firewallRuleRequestSchema } from 'swebpanel-shared';
import type { Banned, FirewallRuleRequest, FirewallStatus, Ports, Preview } from 'swebpanel-shared';
import { z } from 'zod';
import { bodyField, Elevated, param } from '../auth/decorators.js';
import { ZodPipe } from '../common/zod.js';
import { FirewallService } from './firewall.service.js';
import { ProjectPorts } from './project-ports.js';

const enabledSchema = z.object({ isEnabled: z.boolean() });

const actionWords: Record<string, string> = { allow: 'дозволити', deny: 'заборонити', reject: 'відхилити', limit: 'обмежити' };

function describeRule(request: Request): string {
	const port = bodyField(request, 'port');
	const protocol = bodyField(request, 'protocol');
	const source = bodyField(request, 'source');
	const action = actionWords[bodyField(request, 'action')] ?? 'змінити';
	return `Додати правило файрвола: ${action} ${port}${protocol && protocol !== 'any' ? `/${protocol}` : ''} ${source === 'any' ? 'з будь-якої адреси' : `з ${source}`}`;
}

@Controller('firewall')
export class FirewallController {
	constructor(private readonly firewall: FirewallService, private readonly projectPorts: ProjectPorts) {}

	@Get('rules')
	rules(): Promise<FirewallStatus> {
		return this.firewall.status();
	}

	@Post('rules/preview')
	@HttpCode(200)
	preview(@Body(new ZodPipe(firewallRuleRequestSchema)) body: FirewallRuleRequest): Preview {
		return [{ title: 'Команда', code: this.firewall.previewCommand(body) }];
	}

	@Elevated(describeRule)
	@Post('rules')
	@HttpCode(204)
	async add(@Body(new ZodPipe(firewallRuleRequestSchema)) body: FirewallRuleRequest) {
		await this.firewall.add(body);
	}

	@Elevated((request) => `Змінити правило файрвола ${param(request, 'id')}`)
	@Put('rules/:id')
	@HttpCode(204)
	async update(@Param('id') id: string, @Body(new ZodPipe(firewallRuleRequestSchema)) body: FirewallRuleRequest) {
		await this.firewall.update(id, body);
	}

	@Elevated((request) => `${(request.body as { isEnabled?: unknown } | undefined)?.isEnabled === true ? 'Увімкнути' : 'Вимкнути'} правило файрвола ${param(request, 'id')}`)
	@Patch('rules/:id')
	@HttpCode(204)
	async setEnabled(@Param('id') id: string, @Body(new ZodPipe(enabledSchema)) body: z.infer<typeof enabledSchema>) {
		await this.firewall.setEnabled(id, body.isEnabled);
	}

	@Elevated((request) => `Видалити правило файрвола ${param(request, 'id')}`)
	@Delete('rules/:id')
	@HttpCode(204)
	async remove(@Param('id') id: string) {
		await this.firewall.remove(id);
	}

	@Elevated((request) => ((request.body as { isEnabled?: unknown } | undefined)?.isEnabled === true ? 'Увімкнути файрвол' : 'Вимкнути файрвол'))
	@Put('enabled')
	@HttpCode(204)
	async setFirewallEnabled(@Body(new ZodPipe(enabledSchema)) body: z.infer<typeof enabledSchema>) {
		await this.firewall.setFirewallEnabled(body.isEnabled);
	}

	@Get('ports')
	async ports(): Promise<Ports> {
		return this.firewall.ports(await this.projectPorts.list());
	}

	@Get('banned')
	banned(): Promise<Banned> {
		return this.firewall.banned();
	}

	@Elevated((request) => `Розблокувати IP ${param(request, 'ip')}`)
	@Delete('banned/:ip')
	@HttpCode(204)
	async unban(@Param('ip', new ZodPipe(z.string().regex(/^[0-9a-fA-F.:]{3,45}$/))) ip: string) {
		await this.firewall.unban(ip);
	}
}
