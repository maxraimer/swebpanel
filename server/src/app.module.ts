import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER } from '@nestjs/core';
import { AuthModule } from './auth/auth.module.js';
import { ApiErrorFilter } from './common/api-error.filter.js';
import { validateEnv } from './config/env.js';
import { HealthController } from './health/health.controller.js';
import { ServicesModule } from './services/services.module.js';
import { FirewallModule } from './firewall/firewall.module.js';
import { LogsModule } from './logs/logs.module.js';
import { SettingsModule } from './settings/settings.module.js';
import { DashboardModule } from './dashboard/dashboard.module.js';
import { JobsModule } from './jobs/jobs.module.js';
import { NginxModule } from './nginx/nginx.module.js';
import { DomainsModule } from './domains/domains.module.js';
import { ProjectsModule } from './projects/projects.module.js';
import { DatabasesModule } from './databases/databases.module.js';
import { BackupsModule } from './backups/backups.module.js';
import { TerminalModule } from './terminal/terminal.module.js';
import { FilesModule } from './files/files.module.js';
import { SshModule } from './ssh/ssh.module.js';
import { UsersModule } from './users/users.module.js';

@Module({
	imports: [
		ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
		AuthModule,
		ServicesModule,
		UsersModule,
		SshModule,
		FirewallModule,
		LogsModule,
		SettingsModule,
		DashboardModule,
		JobsModule,
		NginxModule,
		DomainsModule,
		ProjectsModule,
		DatabasesModule,
		BackupsModule,
		TerminalModule,
		FilesModule,
	],
	controllers: [HealthController],
	providers: [{ provide: APP_FILTER, useClass: ApiErrorFilter }],
})
export class AppModule {}
