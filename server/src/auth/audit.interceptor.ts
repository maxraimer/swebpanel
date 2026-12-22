import { Injectable } from '@nestjs/common';
import type { CallHandler, ExecutionContext, NestInterceptor } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Observable } from 'rxjs';
import { tap } from 'rxjs';
import { AuditService } from '../audit/audit.service.js';
import { ELEVATED } from './decorators.js';
import type { AuthedRequest, DescribeAction } from './decorators.js';

// Every privileged (@Elevated) action that got past the guard goes to the audit log, with its result.
@Injectable()
export class AuditInterceptor implements NestInterceptor {
	constructor(private readonly reflector: Reflector, private readonly audit: AuditService) {}

	intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
		const describe = this.reflector.getAllAndOverride<DescribeAction | undefined>(ELEVATED, [context.getHandler(), context.getClass()]);
		const request = context.switchToHttp().getRequest<AuthedRequest>();
		if (describe === undefined || request.session === undefined) {
			return next.handle();
		}
		const login = request.session.login;
		const action = describe(request);
		return next.handle().pipe(tap({
			complete: () => this.audit.record(login, action, true),
			error: () => this.audit.record(login, action, false),
		}));
	}
}
