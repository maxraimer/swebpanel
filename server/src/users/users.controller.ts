import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import type { Request } from 'express';
import { createUserRequestSchema, updateUserRequestSchema } from 'swebpanel-shared';
import type { CreateUserRequest, Preview, ServerUser, UpdateUserRequest } from 'swebpanel-shared';
import { z } from 'zod';
import { bodyField, CurrentSession, Elevated, param } from '../auth/decorators.js';
import type { Session } from '../auth/sessions.repository.js';
import { ZodPipe } from '../common/zod.js';
import { UsersService } from './users.service.js';

function describeUpdate(request: Request): string {
	const login = param(request, 'login');
	const body = updateUserRequestSchema.safeParse(request.body);
	if (body.success && body.data.panelAccess !== undefined) {
		return body.data.panelAccess ? `Дозволити користувачу ${login} вхід у панель` : `Заборонити користувачу ${login} вхід у панель`;
	}
	if (body.success && body.data.isLocked !== undefined) {
		return body.data.isLocked ? `Заблокувати користувача ${login}` : `Розблокувати користувача ${login}`;
	}
	return `Змінити користувача ${login}`;
}

const removeQuerySchema = z.object({ removeHome: z.stringbool().default(false) });

@Controller('users')
export class UsersController {
	constructor(private readonly users: UsersService) {}

	@Get()
	list(): Promise<ServerUser[]> {
		return this.users.list();
	}

	@Post('preview')
	@HttpCode(200)
	preview(@Body(new ZodPipe(createUserRequestSchema)) body: CreateUserRequest): Preview {
		return this.users.preview(body);
	}

	@Elevated((request) => `Створити користувача Linux ${bodyField(request, 'login')}`)
	@Post()
	@HttpCode(204)
	async create(@Body(new ZodPipe(createUserRequestSchema)) body: CreateUserRequest) {
		await this.users.create(body);
	}

	@Elevated(describeUpdate)
	@Patch(':login')
	@HttpCode(204)
	async update(@Param('login') login: string, @Body(new ZodPipe(updateUserRequestSchema)) body: UpdateUserRequest, @CurrentSession() session: Session) {
		await this.users.update(login, body, session.login);
	}

	@Elevated((request) => `Видалити користувача ${param(request, 'login')}`)
	@Delete(':login')
	@HttpCode(204)
	async remove(@Param('login') login: string, @Query(new ZodPipe(removeQuerySchema)) query: z.infer<typeof removeQuerySchema>, @CurrentSession() session: Session) {
		await this.users.remove(login, query.removeHome, session.login);
	}
}
