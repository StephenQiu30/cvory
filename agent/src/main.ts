import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { AppModule } from './app.module.js';
import { resolvePort } from './config/env.config.js';

const port = resolvePort();
const app = await NestFactory.create<NestFastifyApplication>(
  AppModule,
  new FastifyAdapter({ bodyLimit: 65536 })
);
app.enableShutdownHooks();
await app.listen(
  port,
  process.env.APP_ENV === 'test' ? '127.0.0.1' : '0.0.0.0'
);
