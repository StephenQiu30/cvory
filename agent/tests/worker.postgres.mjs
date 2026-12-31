import { strict as assert } from 'node:assert';
import { spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import jwt from 'jsonwebtoken';
import { PrismaService } from '../dist/core/database/prisma.service.js';
import { modelConfig } from '../dist/config/model.config.js';
import { QueueService, RunsService } from '../dist/modules/runs/index.js';

const url = new URL(process.env.AGENT_DATABASE_URL);
assert.equal(url.hostname, '127.0.0.1');
assert.equal(url.pathname, '/agent_test');
const subject = randomUUID();
const secret = randomBytes(32).toString('hex');

async function until(check) {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    const value = await check();
    if (value) return value;
    await delay(80);
  }
  throw Error('Worker did not reach expected state');
}

test(
  'real worker processes, authorization revocation and termination boundaries',
  { timeout: 70000 },
  async (t) => {
    const db = new PrismaService();
    const runs = new RunsService(db),
      queue = new QueueService(db);
    let calls = 0;
    let authCount = 0;
    let mode = 'hold-check';
    let pending;
    let probes = 0;
    let reachable = false;
    const server = createServer(async (req, res) => {
      if (req.url === '/api/health/ready') {
        probes++;
        res.writeHead(reachable ? 200 : 503);
        res.end(JSON.stringify({ status: reachable ? 'ready' : 'degraded' }));
        return;
      }
      if (req.url === '/api/internal/agent/authorization') {
        if (mode === 'lose-final' && calls === 5) {
          req.socket.destroy();
          return;
        }
        const claims = jwt.verify(req.headers.authorization.slice(7), secret, {
          audience: 'cvory-backend',
          issuer: 'cvory-agent',
          algorithms: ['HS256'],
        });
        assert.equal(claims.sub, subject);
        assert.ok(claims.run_id);
        authCount++;
        if (mode === 'hold-check') return;
        res.writeHead(mode === 'denied' ? 410 : 204);
        res.end();
        return;
      }
      assert.equal(req.url, '/v1/chat/completions');
      let body = '';
      for await (const chunk of req) body += chunk;
      assert.equal(JSON.parse(body).stream, true);
      assert.equal(JSON.parse(body).model, calls === 3 ? 'second' : 'test');
      calls++;
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      res.flushHeaders();
      const complete = () => {
        const value = JSON.stringify({
          summary: '个人行动',
          suggestion: '每周汇总报表',
          question: '有哪些结果？',
        });
        const event = {
          id: 'fictional',
          created: 1,
          model: 'test',
          object: 'chat.completion.chunk',
          choices: [
            {
              index: 0,
              delta: { role: 'assistant', content: value },
              finish_reason: 'stop',
            },
          ],
          usage: { prompt_tokens: 20, completion_tokens: 12, total_tokens: 32 },
        };
        res.end('data: ' + JSON.stringify(event) + '\n\ndata: [DONE]\n\n');
      };
      if (mode === 'hold-result') pending = complete;
      else complete();
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const base = 'http://127.0.0.1:' + server.address().port;
    Object.assign(process.env, {
      AGENT_MODEL: 'test',
      AGENT_ALTERNATE_MODELS: 'second',
      AGENT_ENABLED: 'true',
      AGENT_MODEL_API_KEY: 'test',
      AGENT_MODEL_BASE_URL: base + '/v1',
      AGENT_DAILY_LIMIT_MICROS: '5000',
      AGENT_INPUT_MICROS_PER_K: '1',
      AGENT_OUTPUT_MICROS_PER_K: '1',
      AGENT_DAILY_RUNS: '30',
      AGENT_INTERNAL_SECRET: secret,
      AGENT_PAYLOAD_KEY: randomBytes(32).toString('hex'),
      AGENT_BACKEND_URL: base,
    });
    const config = modelConfig();
    const workers = new Set();
    const start = () => {
      const child = spawn(process.execPath, ['dist/worker.js'], {
        stdio: ['ignore', 'ignore', 'inherit'],
        env: process.env,
      });
      workers.add(child);
      child.once('exit', () => workers.delete(child));
      return child;
    };
    const stop = async (child, signal = 'SIGTERM') => {
      if (child.exitCode !== null || child.signalCode) return;
      const done = once(child, 'exit');
      child.kill(signal);
      await done;
    };
    t.after(async () => {
      await Promise.all(Array.from(workers, (c) => stop(c)));
      server.closeAllConnections();
      server.close();
      await db.$disconnect();
    });
    const status = (id) => db.run.findUniqueOrThrow({ where: { id } });
    const create = async (model) => {
      await queue.heartbeat(config);
      const run_id = randomUUID();
      await runs.create(subject, {
        run_id,
        policy_revision: config.policy.revision,
        expected_version: 0,
        target: '',
        resume_id: '',
        expires_at: new Date(Date.now() + 300000).toISOString(),
        input: {
          model,
          capability: 'rewrite',
          source: '每周汇总报表',
          context: '',
        },
      });
      return run_id;
    };
    async function expire(id) {
      await db.$executeRaw`UPDATE runs SET lease_until=now()-interval '1 second' WHERE id=${id}::uuid`;
      await queue.recover();
    }
    const unreachable = start();
    await until(() => probes > 0);
    await assert.rejects(runs.policy(), { status: 503 });
    await stop(unreachable);
    reachable = true;
    const first = start(),
      id = await create();
    await until(() => authCount > 0);
    await stop(first, 'SIGKILL');
    assert.equal(calls, 0);
    await expire(id);
    assert.equal((await status(id)).status, 'queued');
    mode = 'allowed';
    const second = start(),
      third = start();
    await until(async () => (await status(id)).status === 'succeeded');
    assert.equal(calls, 1);
    assert.equal((await status(id)).attempt, 2);
    await runs.revoke(subject, id);
    mode = 'denied';
    const denied = await create();
    await until(async () => (await status(denied)).status === 'failed');
    assert.equal((await status(denied)).errorCode, 'consent_revoked');
    assert.equal(calls, 1);
    mode = 'hold-result';
    const revoked = await create();
    await until(() => calls === 2);
    await runs.revoke(subject, revoked);
    pending();
    await until(
      async () => !(await db.payload.count({ where: { runId: revoked } }))
    );
    await stop(second);
    await stop(third);
    assert.equal((await status(revoked)).status, 'cancelled');
    assert.equal(await db.payload.count({ where: { runId: revoked } }), 0);
    const fourth = start(),
      lost = await create();
    await until(() => calls === 3);
    await stop(fourth, 'SIGKILL');
    await expire(lost);
    assert.equal((await status(lost)).status, 'execution_unknown');
    assert.equal(
      (await db.invocation.findFirstOrThrow({ where: { runId: lost } }))
        .settlement,
      'unknown'
    );
    mode = 'allowed';
    start();
    await assert.rejects(create('unlisted'), { status: 409 });
    const final = await create('second');
    await until(async () => (await status(final)).status === 'succeeded');
    assert.equal(calls, 4);
    assert.equal(
      (await db.invocation.findFirstOrThrow({ where: { runId: final } })).model,
      'second'
    );
    assert.equal(await db.invocation.count({ where: { runId: lost } }), 1);
    assert.equal(await db.payload.count({ where: { runId: lost } }), 0);
    await runs.revoke(subject, final);
    mode = 'lose-final';
    const budget = () => db.budget.findFirstOrThrow({ where: { subject } });
    const before = await budget();
    const closed = await create();
    await until(async () => (await status(closed)).status === 'failed');
    const after = await budget();
    assert.equal((await status(closed)).errorCode, 'authorization_unavailable');
    assert.equal(after.used, before.used + 1n);
    assert.equal(after.reserved, before.reserved);
    assert.equal(await db.payload.count({ where: { runId: closed } }), 0);
    const receipt = await db.invocation.findFirstOrThrow({
      where: { runId: closed },
    });
    assert.equal(receipt.settlement, 'settled');
    assert.equal(receipt.outputTokens, 12);
    assert.equal(calls, 5);
  }
);
