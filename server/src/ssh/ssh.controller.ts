import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { addSshKeyRequestSchema, linuxLoginSchema, sshConfigSchema } from 'swebpanel-shared';
import type { AddSshKeyRequest, ParsedSshKey, SshConfig, SshConfigInfo, SshKey } from 'swebpanel-shared';
import { z } from 'zod';
import { bodyField, Elevated, param } from '../auth/decorators.js';
import { ZodPipe } from '../common/zod.js';
import { SshService } from './ssh.service.js';

const userQuery = z.object({ user: linuxLoginSchema });

@Controller()
export class SshController {
	constructor(private readonly ssh: SshService) {}

	@Get('ssh-keys')
	list(@Query(new ZodPipe(userQuery)) query: z.infer<typeof userQuery>): Promise<SshKey[]> {
		return this.ssh.listKeys(query.user);
	}

	@Post('ssh-keys/parse')
	@HttpCode(200)
	parse(@Body(new ZodPipe(z.object({ key: z.string().max(16_384) }))) body: { key: string }): ParsedSshKey {
		return this.ssh.parse(body.key);
	}

	@Elevated((request) => `Додати SSH-ключ для користувача ${bodyField(request, 'user')}`)
	@Post('ssh-keys')
	@HttpCode(204)
	async add(@Body(new ZodPipe(addSshKeyRequestSchema)) body: AddSshKeyRequest) {
		await this.ssh.addKey(body);
	}

	@Elevated((request) => `Видалити SSH-ключ користувача ${param(request, 'user')}`)
	@Delete('ssh-keys/:user/:fingerprint')
	@HttpCode(204)
	async remove(@Param('user', new ZodPipe(linuxLoginSchema)) user: string, @Param('fingerprint') fingerprint: string) {
		await this.ssh.removeKey(user, fingerprint);
	}

	@Get('ssh/config')
	config(): Promise<SshConfigInfo> {
		return this.ssh.readConfig();
	}

	@Elevated('Змінити налаштування SSH-сервера й перезапустити sshd')
	@Put('ssh/config')
	@HttpCode(204)
	async saveConfig(@Body(new ZodPipe(sshConfigSchema)) body: SshConfig) {
		await this.ssh.writeConfig(body);
	}
}
