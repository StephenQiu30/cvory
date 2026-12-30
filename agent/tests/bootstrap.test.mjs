import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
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
    401
  );
});

test('the Nest guard binds the subject, scope and request body before the submission pipe', async (t) => {
  const secret = randomBytes(32).toString('hex');
  const previous = process.env.AGENT_INTERNAL_SECRET;
  process.env.AGENT_INTERNAL_SECRET = secret;
  t.after(() => {
    if (previous === undefined) delete process.env.AGENT_INTERNAL_SECRET;
    else process.env.AGENT_INTERNAL_SECRET = previous;
  });
  const seen = [];
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PrismaService)
    .useValue({})
    .overrideProvider(RunsService)
    .useValue({
      async create(subject, body) {
        seen.push([subject, body]);
        return { run_id: body.run_id };
      },
      async read(subject, id) {
        seen.push([subject, id]);
        return { run_id: id };
      },
    })
    .compile();
  const app = module.createNestApplication(new FastifyAdapter());
  t.after(() => app.close());
  await app.init();
  const id = randomUUID();
  const body = {
    run_id: id,
    resume_id: '',
    expected_version: 0,
    target: '',
    policy_revision: 'a'.repeat(64),
    expires_at: new Date(Date.now() + 45000).toISOString(),
    input: { capability: 'rewrite', source: '每周整理报表', context: '' },
  };
  const auth = (scope, payload, expiresIn = 20) => ({
    authorization:
      'Bearer ' +
      jwt.sign(
        {
          scope,
          digest: createHash('sha256')
            .update(JSON.stringify(payload ?? null))
            .digest('hex'),
        },
        secret,
        {
          issuer: 'cvory-backend',
          audience: 'cvory-agent',
          subject: 'owner',
          algorithm: 'HS256',
          expiresIn,
        }
      ),
  });
  const url = '/internal/v1/runs';
  const post = async (payload, headers) =>
    (await app.inject({ method: 'POST', url, headers, payload })).statusCode;
  assert.equal(await post(body, auth('policy', body)), 401);
  assert.equal(await post(body, auth('submit', body, -5)), 401);
  assert.equal(
    await post({ ...body, target: 'elsewhere' }, auth('submit', body)),
    401
  );
  const unexpected = { ...body, subject: 'other' };
  assert.equal(await post(unexpected, auth('submit', unexpected)), 400);
  assert.equal(seen.length, 0);
  assert.equal(await post(body, auth('submit', body)), 202);
  const read = async (scope) =>
    app.inject({ method: 'GET', url: url + '/' + id, headers: auth(scope) });
  assert.equal((await read('read/' + randomUUID())).statusCode, 401);
  const loaded = await read('read/' + id);
  assert.equal(loaded.statusCode, 200);
  assert.equal(loaded.headers['cache-control'], 'no-store');
  assert.deepEqual(seen, [
    ['owner', body],
    ['owner', id],
  ]);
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
