import { Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { SettingsStoreModule } from '../settings/settings-store.module.js';
import { SystemModule } from '../system/system.module.js';
import { AuditInterceptor } from './audit.interceptor.js';
import { AuthController } from './auth.controller.js';
import { AuthGuard } from './auth.guard.js';
import { AuthService } from './auth.service.js';
import { LoginLimiter } from './login-limiter.js';
import { PamAuthenticator } from './pam.js';
import { PanelUsersRepository } from './panel-users.repository.js';
import { SessionsRepository } from './sessions.repository.js';

@Module({
	imports: [DatabaseModule, SettingsStoreModule, SystemModule, AuditModule, NotificationsModule],
	controllers: [AuthController],
	providers: [
		AuthService,
		PamAuthenticator,
		PanelUsersRepository,
		SessionsRepository,
		LoginLimiter,
		{ provide: APP_GUARD, useClass: AuthGuard },
		{ provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
	],
	exports: [AuthService, PanelUsersRepository, SessionsRepository],
})
export class AuthModule {}
