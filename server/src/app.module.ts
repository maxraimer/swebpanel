import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER } from '@nestjs/core';
import { ServeStaticModule } from '@nestjs/serve-static';
import { AuthModule } from './auth/auth.module.js';
import { ApiErrorFilter } from './common/api-error.filter.js';
import { validateEnv } from './config/env.js';
import type { Env } from './config/env.js';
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
		// In production the built web app comes from the same port; any non-API path gets index.html
		// (the app's router decides). Hashed files under assets/ are cached for good.
		ServeStaticModule.forRootAsync({
			inject: [ConfigService],
			useFactory: (config: ConfigService<Env, true>) => {
				const rootPath = config.get('WEB_DIST', { infer: true });
				return rootPath === undefined
					? []
					: [{
							rootPath,
							exclude: ['/api/{*path}'],
							serveStaticOptions: {
								setHeaders: (response: { setHeader: (name: string, value: string) => void }, path: string) => {
									response.setHeader('Cache-Control', path.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache');
								},
							},
						}];
			},
		}),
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
