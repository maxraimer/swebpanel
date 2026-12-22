import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { createDomainRequestSchema, domainNameSchema } from 'swebpanel-shared';
import type { CreateDomainRequest, DnsCheck, Domains, JobStarted, Preview } from 'swebpanel-shared';
import { bodyField, Elevated, param } from '../auth/decorators.js';
import { ZodPipe } from '../common/zod.js';
import { DomainsService } from './domains.service.js';

@Controller('domains')
export class DomainsController {
	constructor(private readonly domains: DomainsService) {}

	@Get()
	list(): Promise<Domains> {
		return this.domains.list();
	}

	@Get('dns')
	dns(@Query('name', new ZodPipe(domainNameSchema)) name: string): Promise<DnsCheck> {
		return this.domains.checkDns(name);
	}

	@Post('preview')
	@HttpCode(200)
	preview(@Body(new ZodPipe(createDomainRequestSchema)) body: CreateDomainRequest): Preview {
		return this.domains.preview(body);
	}

	@Elevated((request) => `Додати домен ${bodyField(request, 'name')}`)
	@Post()
	@HttpCode(202)
	create(@Body(new ZodPipe(createDomainRequestSchema)) body: CreateDomainRequest): JobStarted {
		return { jobId: this.domains.create(body) };
	}

	@Elevated((request) => `Випустити SSL для ${param(request, 'name')}`)
	@Post(':name/certificate')
	@HttpCode(202)
	certificate(@Param('name') name: string): JobStarted {
		return { jobId: this.domains.issueCertificate(name) };
	}

	@Elevated((request) => `Видалити домен ${param(request, 'name')}`)
	@Delete(':name')
	@HttpCode(204)
	async remove(@Param('name') name: string) {
		await this.domains.remove(name);
	}
}
