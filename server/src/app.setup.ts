import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';

// Shared by main.ts and e2e tests so both run the same HTTP pipeline.
export function setupApp(app: INestApplication): void {
	app.setGlobalPrefix('api');
	// Behind a proxy on this machine (nginx, the Vite dev server) every request comes from 127.0.0.1:
	// take the client's address from X-Forwarded-For, but only when a local proxy set it.
	(app as NestExpressApplication).set('trust proxy', 'loopback');
	app.use(helmet());
	app.enableShutdownHooks();
}
