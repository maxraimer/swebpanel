import { Catch, HttpException, Logger } from '@nestjs/common';
import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common';
import type { Response } from 'express';
import { apiErrorSchema } from 'swebpanel-shared';
import type { ApiErrorBody, ApiErrorCode } from 'swebpanel-shared';
import { CommandError } from '../system/command-runner.js';

const byStatus: Record<number, [ApiErrorCode, string]> = {
	400: ['VALIDATION_FAILED', 'Невірний запит'],
	401: ['UNAUTHENTICATED', 'Потрібно увійти'],
	403: ['FORBIDDEN', 'Недостатньо прав'],
	404: ['NOT_FOUND', 'Не знайдено'],
	409: ['CONFLICT', 'Конфлікт з поточним станом'],
	413: ['VALIDATION_FAILED', 'Запит завеликий'],
	422: ['VALIDATION_FAILED', 'Перевірте введені дані'],
	429: ['RATE_LIMITED', 'Забагато запитів, спробуйте пізніше'],
};

// Every error leaves the API in the shared format: { statusCode, code, message, details? }.
@Catch()
export class ApiErrorFilter implements ExceptionFilter {
	private readonly logger = new Logger(ApiErrorFilter.name);

	catch(exception: unknown, host: ArgumentsHost) {
		const response = host.switchToHttp().getResponse<Response>();
		if (response.headersSent) {
			return;
		}
		const body = this.toBody(exception);
		response.status(body.statusCode).json(body);
	}

	private toBody(exception: unknown): ApiErrorBody {
		if (exception instanceof HttpException) {
			const status = exception.getStatus();
			const own = apiErrorSchema.safeParse(exception.getResponse());
			if (own.success) {
				return own.data;
			}
			const [code, message] = byStatus[status] ?? ['INTERNAL', 'Внутрішня помилка сервера'];
			if (status >= 500) {
				this.logger.error(exception);
			}
			return { statusCode: status, code, message };
		}
		if (exception instanceof CommandError) {
			// The command's own message helps more than a generic one ("Unit nginx.service not found").
			this.logger.error(exception.message);
			const noRights = /access denied|permission denied|must be root|only root|are not allowed/i.test(exception.message);
			if (noRights) {
				return { statusCode: 503, code: 'ROOT_REQUIRED', message: `Процес панелі не має прав root для цієї дії (${exception.message})` };
			}
			return { statusCode: 500, code: 'INTERNAL', message: exception.message };
		}
		this.logger.error(exception);
		return { statusCode: 500, code: 'INTERNAL', message: 'Внутрішня помилка сервера' };
	}
}
