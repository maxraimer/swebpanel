import { createReadStream } from 'node:fs';
import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query, Res, StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import { backupScheduleSchema, createBackupRequestSchema } from 'swebpanel-shared';
import type { BackupSchedule, Backups, CreateBackupRequest, DownloadToken, JobStarted } from 'swebpanel-shared';
import { z } from 'zod';
import { Elevated, param } from '../auth/decorators.js';
import { ZodPipe } from '../common/zod.js';
import { BackupsService } from './backups.service.js';

const idSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}$/);

@Controller('backups')
export class BackupsController {
	constructor(private readonly backups: BackupsService) {}

	@Get()
	list(): Promise<Backups> {
		return this.backups.list();
	}

	@Elevated('Створити резервну копію')
	@Post()
	@HttpCode(202)
	create(@Body(new ZodPipe(createBackupRequestSchema)) body: CreateBackupRequest): JobStarted {
		return { jobId: this.backups.start(body) };
	}

	@Elevated('Змінити розклад резервних копій')
	@Put('schedule')
	@HttpCode(204)
	saveSchedule(@Body(new ZodPipe(backupScheduleSchema)) body: BackupSchedule) {
		this.backups.saveSchedule(body);
	}

	// The copy holds keys and database dumps: getting it needs a fresh 2FA, then a one-minute link.
	@Elevated((request) => `Завантажити резервну копію ${param(request, 'id')}`)
	@Post(':id/download')
	@HttpCode(200)
	downloadLink(@Param('id', new ZodPipe(idSchema)) id: string): DownloadToken {
		return { url: this.backups.downloadToken(id) };
	}

	@Get(':id/download')
	download(@Param('id', new ZodPipe(idSchema)) id: string, @Query('token', new ZodPipe(z.string().min(1))) token: string, @Res({ passthrough: true }) response: Response): StreamableFile {
		const file = this.backups.fileForToken(id, token);
		response.setHeader('Content-Disposition', `attachment; filename="swebpanel-${id}.tar.gz"`);
		return new StreamableFile(createReadStream(file), { type: 'application/gzip' });
	}

	@Elevated((request) => `Відновити сервер з копії ${param(request, 'id')}`)
	@Post(':id/restore')
	@HttpCode(202)
	restore(@Param('id', new ZodPipe(idSchema)) id: string): JobStarted {
		return { jobId: this.backups.restore(id) };
	}

	@Elevated((request) => `Видалити резервну копію ${param(request, 'id')}`)
	@Delete(':id')
	@HttpCode(204)
	async remove(@Param('id', new ZodPipe(idSchema)) id: string) {
		await this.backups.remove(id);
	}
}
