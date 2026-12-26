import { createReadStream } from 'node:fs';
import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query, Res, StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import { createDatabaseRequestSchema, dbEngineSchema, setDatabaseProjectRequestSchema } from 'swebpanel-shared';
import type { CreateDatabaseRequest, CreatedDatabase, Databases, DbEngine, Preview, SetDatabaseProjectRequest } from 'swebpanel-shared';
import { z } from 'zod';
import { bodyField, Elevated, param } from '../auth/decorators.js';
import { ZodPipe } from '../common/zod.js';
import { DatabasesService } from './databases.service.js';

const runningSchema = z.object({ isRunning: z.boolean() });

@Controller('databases')
export class DatabasesController {
	constructor(private readonly databases: DatabasesService) {}

	@Get()
	list(): Promise<Databases> {
		return this.databases.list();
	}

	@Post('preview')
	@HttpCode(200)
	preview(@Body(new ZodPipe(createDatabaseRequestSchema)) body: CreateDatabaseRequest): Preview {
		return this.databases.preview(body);
	}

	@Elevated((request) => `Створити базу ${bodyField(request, 'name')}`)
	@Post()
	create(@Body(new ZodPipe(createDatabaseRequestSchema)) body: CreateDatabaseRequest): Promise<CreatedDatabase> {
		return this.databases.create(body);
	}

	@Get('sqlite/download')
	async downloadSqlite(@Query('file', new ZodPipe(z.string().startsWith('/'))) file: string, @Res({ passthrough: true }) response: Response): Promise<StreamableFile> {
		const path = await this.databases.sqliteFile(file);
		response.setHeader('Content-Disposition', `attachment; filename="${path.split('/').at(-1)}"`);
		return new StreamableFile(createReadStream(path), { type: 'application/vnd.sqlite3' });
	}

	@Elevated((request) => `${(request.body as { isRunning?: unknown } | undefined)?.isRunning === true ? 'Запустити' : 'Зупинити'} ${{ postgres: 'PostgreSQL', mongo: 'MongoDB' }[param(request, 'engine')] ?? 'MySQL'}`)
	@Put('servers/:engine')
	@HttpCode(204)
	async setRunning(@Param('engine', new ZodPipe(dbEngineSchema)) engine: DbEngine, @Body(new ZodPipe(runningSchema)) body: z.infer<typeof runningSchema>) {
		await this.databases.setServerRunning(engine, body.isRunning);
	}

	// Which project a database belongs to (only shown in the list; no .env is touched).
	@Put(':engine/:name/project')
	@HttpCode(204)
	async setProject(@Param('engine', new ZodPipe(dbEngineSchema)) engine: DbEngine, @Param('name') name: string, @Body(new ZodPipe(setDatabaseProjectRequestSchema)) body: SetDatabaseProjectRequest) {
		await this.databases.setProject(engine, name, body.project);
	}

	// The dump goes straight from pg_dump/mysqldump/mongodump to the browser.
	@Get(':engine/:name/dump')
	async dump(@Param('engine', new ZodPipe(dbEngineSchema)) engine: DbEngine, @Param('name') name: string, @Res({ passthrough: true }) response: Response): Promise<StreamableFile> {
		const { child, extension, type } = await this.databases.dump(engine, name);
		response.setHeader('Content-Disposition', `attachment; filename="${name}-${new Date().toISOString().slice(0, 10)}.${extension}"`);
		response.on('close', () => child.kill());
		return new StreamableFile(child.stdout!, { type });
	}

	@Elevated((request) => `Видалити базу ${param(request, 'name')}`)
	@Delete(':engine/:name')
	@HttpCode(204)
	async remove(@Param('engine', new ZodPipe(dbEngineSchema)) engine: DbEngine, @Param('name') name: string) {
		await this.databases.remove(engine, name);
	}
}
