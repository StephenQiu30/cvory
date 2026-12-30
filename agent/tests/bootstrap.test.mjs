import assert from 'node:assert/strict';
import test from 'node:test';
import { Test } from '@nestjs/testing';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import { AppModule } from '../dist/app.module.js';
import { WorkerModule } from '../dist/worker.module.js';
import { RunsService } from '../dist/modules/runs/index.js';
import { PrismaService } from '../dist/core/database/prisma.service.js';
import { resolveDatabaseUrl } from '../dist/config/env.config.js';

test('requires a dedicated database setting', () => {
  delete process.env.AGENT_DATABASE_URL;
  assert.throws(resolveDatabaseUrl, /AGENT_DATABASE_URL/);
});

test('Fastify isolates liveness, readiness and model access', async (t) => {
  let available = true;
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PrismaService)
    .useValue({})
    .overrideProvider(RunsService)
    .useValue({
      async checkSchema() {
        if (!available) throw new Error('private detail');
      },
    })
    .compile();
  const app = module.createNestApplication(new FastifyAdapter());
  t.after(() => app.close());
  await app.init();
  assert.equal((await app.inject('/health/ready')).statusCode, 200);
  available = false;
  assert.equal((await app.inject('/health/live')).statusCode, 200);
  const result = await app.inject('/health/ready');
  assert.equal(result.statusCode, 503);
  assert.doesNotMatch(result.body, /private detail/);
  assert.equal(
    (await app.inject({ method: 'POST', url: '/internal/v1/runs' })).statusCode,
    404
  );
});

test('worker can boot without Pi credentials', async (t) => {
  const worker = await Test.createTestingModule({ imports: [WorkerModule] })
    .overrideProvider(PrismaService)
    .useValue({})
    .overrideProvider(RunsService)
    .useValue({ async checkSchema() {} })
    .compile();
  t.after(() => worker.close());
  await worker.init();
});
