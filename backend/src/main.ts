import 'reflect-metadata';
import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import swaggerUi from 'swagger-ui-express';
import { AppModule } from './app.module';
import { PrismaService } from './core';
import { requestLog } from './modules/admin';
import { OPENAPI_SPECIFICATION } from './common';
import { frontendOrigins, parsePositiveIntEnv, readEnv } from './config';

const DEFAULT_BACKEND_PORT = 3001;
const MAX_TCP_PORT = 65535;
const DEFAULT_FRONTEND_ORIGIN = 'http://127.0.0.1:3000';
const JSON_BODY_LIMIT = '5mb';

/**
 * Instantiates and configures the NestJS Express application without binding a socket.
 */
export async function createApp(): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: ['error', 'warn'],
    abortOnError: false,
  });
  app.setGlobalPrefix('api');
  app.use(requestLog(app.get(PrismaService)));
  app.useBodyParser('json', { limit: JSON_BODY_LIMIT });
  app.enableCors({
    origin: frontendOrigins(
      readEnv('FRONTEND_ORIGIN', DEFAULT_FRONTEND_ORIGIN)
    ),
    credentials: true,
    exposedHeaders: ['Content-Disposition'],
  });
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(OPENAPI_SPECIFICATION));
  return app;
}

async function bootstrap(): Promise<void> {
  const app = await createApp();
  app.enableShutdownHooks();
  const port = parsePositiveIntEnv(
    'BACKEND_PORT',
    DEFAULT_BACKEND_PORT,
    MAX_TCP_PORT
  );
  await app.listen(
    port,
    process.env.APP_ENV === 'test' ? '127.0.0.1' : '0.0.0.0'
  );
}

function isDirectEntrypoint(): boolean {
  const entry = process.argv[1];
  if (!entry) {
    return false;
  }
  try {
    return realpathSync(resolve(entry)) === realpathSync(__filename);
  } catch {
    return resolve(entry) === __filename;
  }
}

if (isDirectEntrypoint()) {
  void bootstrap();
}
