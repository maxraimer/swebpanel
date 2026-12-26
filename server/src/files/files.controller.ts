import { createReadStream } from 'node:fs';
import { Body, Controller, Get, HttpCode, Post, Put, Query, Req, Res, StreamableFile } from '@nestjs/common';
import type { Request, Response } from 'express';
import { copyRequestSchema, createFolderRequestSchema, filePathSchema, pathsRequestSchema, renameRequestSchema, saveFileRequestSchema } from 'swebpanel-shared';
import type { CopyRequest, CreateFolderRequest, FileContent, FolderListing, PathsRequest, RenameRequest, SaveFileRequest } from 'swebpanel-shared';
import { z } from 'zod';
import { bodyField, Elevated } from '../auth/decorators.js';
import { ZodPipe } from '../common/zod.js';
import { FilesService } from './files.service.js';

const pathQuery = new ZodPipe(filePathSchema);

function firstPath(request: Request): string {
	const paths = (request.body as { paths?: unknown } | undefined)?.paths;
	if (!Array.isArray(paths)) {
		return '';
	}
	return paths.length === 1 ? String(paths[0]) : `${paths.length} об'єктів`;
}

@Controller('files')
export class FilesController {
	constructor(private readonly files: FilesService) {}

	@Get()
	list(@Query('path', pathQuery) path: string): Promise<FolderListing> {
		return this.files.list(path);
	}

	@Get('content')
	read(@Query('path', pathQuery) path: string): Promise<FileContent> {
		return this.files.read(path);
	}

	@Elevated((request) => `Зберегти файл ${bodyField(request, 'path')}`)
	@Put('content')
	save(@Body(new ZodPipe(saveFileRequestSchema)) body: SaveFileRequest): Promise<FileContent> {
		return this.files.save(body.path, body.content, body.expectedModified);
	}

	@Elevated((request) => `Створити теку ${bodyField(request, 'name')} у ${bodyField(request, 'parent')}`)
	@Post('folder')
	async createFolder(@Body(new ZodPipe(createFolderRequestSchema)) body: CreateFolderRequest) {
		return { path: await this.files.createFolder(body.parent, body.name) };
	}

	@Elevated((request) => `Створити файл ${bodyField(request, 'name')} у ${bodyField(request, 'parent')}`)
	@Post('file')
	async createFile(@Body(new ZodPipe(createFolderRequestSchema)) body: CreateFolderRequest) {
		return { path: await this.files.createFile(body.parent, body.name) };
	}

	@Elevated((request) => `Перейменувати ${bodyField(request, 'path')} на ${bodyField(request, 'name')}`)
	@Post('rename')
	async rename(@Body(new ZodPipe(renameRequestSchema)) body: RenameRequest) {
		return { path: await this.files.rename(body.path, body.name) };
	}

	@Elevated((request) => `${(request.body as { isMove?: unknown } | undefined)?.isMove === true ? 'Перемістити' : 'Скопіювати'} ${firstPath(request)} у ${bodyField(request, 'destination')}`)
	@Post('copy')
	async copy(@Body(new ZodPipe(copyRequestSchema)) body: CopyRequest) {
		return { count: await this.files.copy(body.paths, body.destination, body.isMove) };
	}

	@Elevated((request) => `Видалити ${firstPath(request)}`)
	@Post('delete')
	async remove(@Body(new ZodPipe(pathsRequestSchema)) body: PathsRequest) {
		return { count: await this.files.remove(body.paths) };
	}

	// The body is the file itself (application/octet-stream), streamed to disk.
	@Elevated((request) => `Завантажити файл на сервер: ${typeof request.query.path === 'string' ? request.query.path : ''}`)
	@Put('upload')
	@HttpCode(204)
	async upload(@Query('path', pathQuery) path: string, @Query('overwrite', new ZodPipe(z.stringbool().default(false))) overwrite: boolean, @Req() request: Request) {
		await this.files.upload(path, request, overwrite);
	}

	@Get('download')
	async download(@Query('path', pathQuery) path: string, @Res({ passthrough: true }) response: Response): Promise<StreamableFile> {
		const target = await this.files.download(path);
		response.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(target.name)}`);
		if (target.kind === 'file') {
			return new StreamableFile(createReadStream(target.path), { type: 'application/octet-stream' });
		}
		const child = this.files.tarStream(target.path);
		response.on('close', () => child.kill());
		return new StreamableFile(child.stdout, { type: 'application/gzip' });
	}
}
