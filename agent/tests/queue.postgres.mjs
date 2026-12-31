import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import test from 'node:test';
import { PrismaService } from '../dist/core/database/prisma.service.js';
import { modelConfig } from '../dist/config/model.config.js';
import { QueueService, RunsService } from '../dist/modules/runs/index.js';

const url = new URL(process.env.AGENT_DATABASE_URL);
assert.equal(url.hostname, '127.0.0.1');
assert.equal(url.pathname, '/agent_test');
Object.assign(process.env, {
  AGENT_ENABLED: 'true',
  AGENT_INTERNAL_SECRET: randomBytes(32).toString('hex'),
  AGENT_PAYLOAD_KEY: randomBytes(32).toString('hex'),
  AGENT_MODEL: 'fixture',
  AGENT_MODEL_BASE_URL: 'http://127.0.0.1:1/v1',
  AGENT_CONTEXT_WINDOW: '16384',
  AGENT_INPUT_MICROS_PER_K: '1',
  AGENT_OUTPUT_MICROS_PER_K: '1',
  AGENT_DAILY_LIMIT_MICROS: '18',
  AGENT_DAILY_RUNS: '10',
});
const config = modelConfig();
const payload = () => ({
  run_id: randomUUID(),
  resume_id: 'fixture',
  expected_version: 2,
  target: 'second',
  policy_revision: config.policy.revision,
  expires_at: new Date(Date.now() + 300000).toISOString(),
  input: {
    capability: 'rewrite',
    source: '虚构门店的原始周报',
    context: '核对异常',
  },
});
const result = {
  status: 'succeeded',
  candidate: { summary: '原句', suggestion: '汇总周报', question: '核实时间' },
  usage: { inputTokens: 500, outputTokens: 50, charged: 1n },
};
test('isolated PostgreSQL queue and crash boundaries', async (t) => {
  const db = new PrismaService(),
    otherDb = new PrismaService();
  t.after(() => Promise.all([db.$disconnect(), otherDb.$disconnect()]));
  const runs = new RunsService(db),
    api2 = new RunsService(otherDb);
  const queue = new QueueService(db),
    worker2 = new QueueService(otherDb);
  await runs.checkSchema();
  await assert.rejects(runs.policy(), (e) => e.getStatus() === 503);
  await queue.heartbeat(config);
  const budget = (subject) =>
    db.budget.findFirstOrThrow({ where: { subject } });
  const status = (id) => db.run.findUniqueOrThrow({ where: { id } });
  async function expire(id) {
    await db.$executeRaw`UPDATE runs SET lease_until=now()-interval '1 second' WHERE id=${id}::uuid`;
  }
  await t.test(
    'same id across API processes reserves once, stale price does not reserve',
    async () => {
      const subject = randomUUID(),
        body = payload();
      await assert.rejects(
        runs.create(subject, { ...body, policy_revision: 'c'.repeat(64) }),
        (e) => e.getStatus() === 409
      );
      const responses = await Promise.all([
        runs.create(subject, body),
        api2.create(subject, body),
      ]);
      assert.equal(responses[0].run_id, responses[1].run_id);
      const { reserved, attempts } = await budget(subject);
      assert.equal(reserved, 18n);
      assert.equal(attempts, 1);
      await assert.rejects(
        api2.create(subject, { ...body, target: 'other' }),
        (e) => e.getStatus() === 409
      );
      await assert.rejects(
        api2.create(subject, payload()),
        (e) => e.getStatus() === 429
      );
      await assert.rejects(
        api2.read('other', body.run_id),
        (e) => e.getStatus() === 404
      );
      await runs.revoke('other', body.run_id);
      const winners = (
        await Promise.all([queue.claim(config), worker2.claim(config)])
      ).filter(Boolean);
      assert.equal(winners.length, 1);
      const run = winners[0];
      assert.deepEqual(await queue.input(run), body.input);
      const encrypted = await db.payload.findFirstOrThrow({
        where: { runId: run.id },
      });
      assert.ok(
        !Buffer.from(encrypted.inputCiphertext).includes(
          Buffer.from(body.input.source)
        )
      );
      assert.equal(await queue.dispatch(run, config), true);
      await Promise.all([
        queue.finish(run, result),
        worker2.finish(run, result),
      ]);
      assert.equal((await budget(subject)).used, 1n);
      assert.equal((await budget(subject)).reserved, 0n);
      assert.deepEqual(
        (await runs.read(subject, run.id)).candidate,
        result.candidate
      );
      const completed = await db.payload.findUniqueOrThrow({
        where: { runId: run.id },
      });
      assert.equal(completed.inputCiphertext, null);
      assert.deepEqual(
        (
          await db.runEvent.findMany({
            where: { runId: run.id },
            orderBy: { seq: 'asc' },
          })
        ).map((r) => [r.seq, r.status]),
        [
          [1, 'queued'],
          [2, 'running'],
          [3, 'succeeded'],
        ]
      );
      await runs.revoke(subject, run.id);
      await assert.rejects(
        api2.read(subject, run.id),
        (e) => e.getStatus() === 410
      );
      assert.equal(await db.payload.count({ where: { runId: run.id } }), 0);
    }
  );
  await t.test(
    'different ids cannot oversubscribe the last daily reservation',
    async () => {
      const subject = randomUUID();
      const results = await Promise.allSettled([
        runs.create(subject, payload()),
        api2.create(subject, payload()),
      ]);
      const accepted = results.filter((item) => item.status === 'fulfilled');
      assert.equal(accepted.length, 1);
      assert.equal(
        results.find((item) => item.status === 'rejected').reason.getStatus(),
        429
      );
      await runs.revoke(subject, accepted[0].value.run_id);
      await runs.revoke(subject, accepted[0].value.run_id);
      assert.equal((await budget(subject)).reserved, 0n);
    }
  );
  await t.test(
    'a stale lease holder cannot write and a post-dispatch crash cannot issue another send',
    async () => {
      const subject = randomUUID(),
        body = payload();
      await runs.create(subject, body);
      const first = await queue.claim(config);
      await expire(first.id);
      assert.equal(await queue.dispatch(first, config), false);
      await worker2.recover();
      const second = await worker2.claim(config);
      assert.equal(first.id, second.id);
      assert.equal(second.attempt, 2);
      assert.equal(await queue.renewLease(first), false);
      await queue.finish(first, result);
      assert.equal((await status(first.id)).status, 'running');
      await worker2.dispatch(second, config);
      await expire(second.id);
      await Promise.all([queue.recover(), worker2.recover()]);
      assert.equal((await status(first.id)).status, 'execution_unknown');
      assert.equal(await queue.claim(config), undefined);
      assert.equal((await budget(subject)).reserved, 18n);
      assert.equal(
        await db.invocation.count({
          where: { runId: first.id, settlement: 'unknown' },
        }),
        1
      );
      assert.equal(await db.payload.count({ where: { runId: first.id } }), 0);
    }
  );
  await t.test(
    'cancellation is authoritative before or after send; late results are discarded',
    async () => {
      for (const sent of [false, true]) {
        const subject = randomUUID();
        await runs.create(subject, payload());
        const run = await queue.claim(config);
        if (sent) await queue.dispatch(run, config);
        await api2.revoke(subject, run.id);
        assert.equal(await queue.dispatch(run, config), false);
        await queue.finish(run, result);
        assert.equal((await status(run.id)).status, 'cancelled');
        await queue.finish(run, result);
        assert.equal((await budget(subject)).reserved, 0n);
        assert.equal((await budget(subject)).used, sent ? 1n : 0n);
        assert.equal(await db.payload.count({ where: { runId: run.id } }), 0);
        assert.equal(
          await db.invocation.count({ where: { runId: run.id } }),
          sent ? 1 : 0
        );
      }
    }
  );
  await t.test(
    'unstarted expiry releases reservations and clears all content',
    async () => {
      const subject = randomUUID(),
        { run_id: id } = await runs.create(subject, payload());
      await db.run.update({ where: { id }, data: { expiresAt: new Date(0) } });
      await queue.recover();
      assert.equal((await status(id)).errorCode, 'expired');
      assert.equal((await budget(subject)).reserved, 0n);
      assert.equal(await db.payload.count(), 0);
    }
  );
});
