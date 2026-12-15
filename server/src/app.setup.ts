import type { INestApplication } from '@nestjs/common';
import helmet from 'helmet';

// Shared by main.ts and e2e tests so both run the same HTTP pipeline.
export function setupApp(app: INestApplication): void {
  app.setGlobalPrefix('api');
  app.use(helmet());
  app.enableShutdownHooks();
}
