const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const { fixture, posting, event } = require('./boss-adapter.cjs');
const {
  BossDispatch,
} = require('../dist/modules/career/boss/dispatch.service');
const {
  BossDiscovery,
} = require('../dist/modules/career/boss/discovery.service');
const {
  BossWorker,
  BOSS_TOPIC,
} = require('../dist/modules/career/boss/worker');
const { nextDaily } = require('../dist/modules/career/boss/policy');
const { PrismaService, createKafka } = require('../dist/core');

// An empty CI broker can acknowledge auto-creation before a partition has a leader.
async function prepareTestTopic() {
  assert.match(process.env.KAFKA_BROKERS, /^127\.0\.0\.1:\d+$/);
  const deadline = Date.now() + 30000;
  for (;;) {
    const admin = createKafka('cvory-boss-test', 10000).admin();
    try {
      await admin.connect();
      await admin.createTopics({
        topics: [{ topic: BOSS_TOPIC, numPartitions: 1, replicationFactor: 1 }],
        waitForLeaders: true,
      });
      return;
    } catch (error) {
      if (
        Date.now() >= deadline ||
        !(error.retriable || error.cause?.retriable)
      )
        throw error;
    } finally {
      await admin.disconnect();
    }
    await delay(500);
  }
}

async function exercise({ app, request }) {
  assert.equal(process.env.APP_ENV, 'test');
  assert.match(process.env.DATABASE_URL, /\/cvory_test(?:\?|$)/);
  if (process.env.BOSS_KAFKA_TEST === '1') await prepareTestTopic();
  const db = app.get(PrismaService),
    worker = app.get(BossWorker),
    dispatch = app.get(BossDispatch);
  const register = () =>
    request('/auth/password/register', 'POST', {
      email: randomUUID() + '@example.org',
      password: 'fiction-' + randomUUID(),
    });
  const owner = await register(),
    other = await register();
  const token = owner.access_token,
    user = owner.user.id;
  const call = (method, body, status = 200, auth = token) =>
    request(
      '/career/boss' + (method ? '/' + method : ''),
      method ? 'POST' : 'GET',
      body,
      auth,
      status
    );
  await call('', null, 401, null);
  const savedMode = process.env.BOSS_CHANNEL_MODE;
  process.env.BOSS_CHANNEL_MODE = 'off';
  assert.equal((await call('')).mode, 'off');
  await call('offer', null, 503);
  const f = await fixture();
  const filters = {
    roles: '后端',
    skills: 'Java',
    cities: '杭州',
    minimum: '25',
    exclude: '驻场',
    prefer: 'Kafka',
    blocked: '禁止共享的公司',
    years: '2.5',
    degree: '本科',
    qualification_mode: 'prefer',
    target_salary: '24-32K',
  };
  const time = (delta) => new Date(Date.now() + delta).toISOString();
  let state;
  const auth = () => ({
    revision: state.session.revision,
    grant_id: state.session.grant_id,
  });
  const control = async (operation) =>
    (state = await call('control', { ...auth(), operation, consent: true }));
  async function grant(capabilities) {
    const offer = await call('offer');
    const input = {
      policy: offer.policy,
      expires_at: time(2 * 86400000),
      retention_days: 30,
      consent: true,
      capabilities,
    };
    await call('grant', { ...input, consent: false }, 422);
    state = await call('grant', input);
  }
  const sync = async () =>
    (state = await call('sync', { ...auth(), filters, consent: true }));
  const job = (n) =>
    state.candidates.find((c) => c.posting.external_id === 'test-' + n);
  const selected = (n, action = 'open', file) => ({
    ...auth(),
    posting_id: job(n).id,
    posting_version: job(n).version,
    action,
    message: action === 'open' ? '您好，请问团队职责？' : '',
    resume_id: file?.id ?? '',
    expected_version: file?.version ?? 0,
  });
  const review = (n, action, file) => call('review', selected(n, action, file));
  function submit(reviews, background = false) {
    return {
      request_id: randomUUID(),
      background,
      max_count: reviews.length,
      max_fen: 0,
      ends_at: time(600000),
      ...(background ? { starts_at: time(-50) } : {}),
      items: reviews.map(({ selection, digest }) => ({
        selection,
        digest,
        consent: true,
      })),
      consent: true,
    };
  }
  async function verify(id) {
    state = await call('verify', { attempt_id: id });
    return state.attempts.find((a) => a.id === id);
  }
  const attempts = () => state.attempts;
  try {
    const day = new Date('2026-03-08T05:00:00Z'),
      limit = new Date('2026-11-12T05:00:00Z');
    assert.equal(
      nextDaily(day, 'America/New_York', '02:30', limit).toISOString(),
      '2026-03-09T06:30:00.000Z'
    );
    assert.equal(
      nextDaily(
        new Date('2026-11-01T05:30:00Z'),
        'America/New_York',
        '01:30',
        limit
      ).toISOString(),
      '2026-11-02T06:30:00.000Z'
    );
    await grant(['read']);
    for (const invalid of [
      { degree: '未知' },
      { years: '61' },
      { active_days: '0' },
      { target_salary: '32-24K' },
    ]) {
      await call(
        'sync',
        { ...auth(), filters: { ...filters, ...invalid }, consent: true },
        422
      );
    }
    await sync();
    assert.equal(state.session.simulated, true);
    const gateway = process.env.BOSS_ADAPTER_URL;
    const calls = f.requests.length;
    process.env.BOSS_ADAPTER_URL = gateway + '/other-adapter';
    const isolated = await call('');
    assert.equal(isolated.mode, 'off');
    assert.equal(isolated.session.simulated, true);
    await call('sync', { ...auth(), filters, consent: true }, 403);
    assert.equal(f.requests.length, calls);
    process.env.BOSS_ADAPTER_URL = gateway;
    await sync();
    assert.equal(state.candidates.length, 10);
    assert.deepEqual(f.requests.find((r) => r.action === 'search').body.query, {
      roles: ['后端'],
      skills: ['Java'],
      cities: ['杭州'],
    });
    assert.equal(JSON.stringify(f.requests).includes(filters.blocked), false);
    await call('review', selected(1), 403);
    assert.equal(f.writes.length, 0);
    const synced = state.session.last_sync;
    f.onRequest = (action, b, answer, res) => {
      if (action === 'search') {
        res.writeHead(503).end();
        return true;
      }
    };
    await call('sync', { ...auth(), filters, consent: true }, 502);
    state = await call('');
    assert.equal(state.session.last_sync, synced);
    assert.equal(state.session.last_error, true);
    assert.equal(state.candidates.length, 10);
    f.onRequest = null;
    const previous = auth();
    await control('revoke');
    await call('sync', { ...previous, filters, consent: true }, 409);
    await control('erase');
    assert.equal(state.session, undefined);
    await grant(f.capabilities);
    await sync();
    assert.equal(state.session.last_result.added, 10);
    // Client-provided observations are never a channel receipt or an authorization.
    const pendingPacket = {
      record_id: randomUUID(),
      retain: true,
      retention_days: 30,
      paused: false,
      next_action: '核对原会话',
      responsible: '本人',
      due: '',
      status: 'pending',
      manual_action: 'uncertain',
      packet: {
        company: '虚构云帆',
        team: '示例9组',
        role: '交易后端开发',
        channel: 'BOSS 直聘',
        recipient: '招聘方9',
        jd: 'Java 消息服务',
        message: '您好',
        excerpt: '',
        resume_id: '',
        expected_version: 0,
        boss_target: { source: 'browser', ref: 'test-9' },
      },
    };
    const beforeReport = await review(9);
    await request(
      '/career/records',
      'POST',
      {
        ...pendingPacket,
        packet: {
          ...pendingPacket.packet,
          boss_target: { source: 'browser', ref: 'https://example.org' },
        },
      },
      token,
      422
    );
    const record = await request(
      '/career/records',
      'POST',
      pendingPacket,
      token,
      201
    );
    assert.equal(record.channel_confirmed, false);
    assert.equal(record.packet.boss_target.ref, 'test-9');
    const beforeCalls = f.requests.length;
    await call('review', selected(9), 409);
    assert.equal(f.requests.length, beforeCalls);
    await call('submit', submit([beforeReport]), 409);
    assert.equal(f.writes.length, 0);
    await review(8);
    await request(
      '/career/records/' + record.record_id + '?expected_version=1',
      'DELETE',
      null,
      token,
      204
    );
    await review(9);
    // Reading two pages is recoverable. A missing listing is historical, not an inferred removal.
    let interrupted = true;
    f.onRequest = (action, b, answer, res) => {
      if (action !== 'search') return;
      if (!b.cursor) {
        answer({
          account_id: f.account,
          items: f.postings.slice(0, 3),
          cursor: 'second',
        });
      } else if (interrupted) {
        res.writeHead(503).end();
        interrupted = false;
      } else {
        answer({
          account_id: f.account,
          items: f.postings.slice(2, 9),
          cursor: '',
        });
      }
      return true;
    };
    await call('sync', { ...auth(), filters, consent: true }, 502);
    state = await call('');
    assert.equal(
      state.candidates.some((c) => c.current),
      false
    );
    await sync();
    assert.equal(state.session.last_result.unchanged, 9);
    assert.equal(job(10).current, false);
    assert.equal(job(10).posting.active, true);
    await call('review', selected(10), 409);
    f.onRequest = null;
    await sync();
    assert.equal(job(10).current, true);
    assert.equal(state.session.last_result.unchanged, 10);
    const changed = await review(1);
    f.postings[0].recipient_id = 'other-recipient';
    await call('submit', submit([changed]), 409);
    assert.equal(f.writes.length, 0);
    await sync();
    assert.equal(job(1).version, 2);
    f.inspection = { greeting: 'platform' };
    await call('review', selected(1), 409);
    const greeting = await call('review', { ...selected(1), message: '' });
    const intent = submit([greeting]);
    await Promise.all([call('submit', intent), call('submit', intent)]);
    state = await call('');
    assert.equal(f.writes.length, 1);
    assert.equal(f.writes[0].message, '');
    assert.deepEqual(
      attempts()[0].events.map((e) => e.kind),
      ['opened']
    );
    await call('submit', { ...intent, max_fen: 2 }, 409);
    await call('submit', submit([greeting]), 409);
    assert.equal(f.writes.length, 1);
    assert.equal(
      (await call('', null, 200, other.access_token)).attempts.length,
      0
    );
    await call(
      'verify',
      { attempt_id: attempts()[0].id },
      404,
      other.access_token
    );
    const sample = {
      title: '虚构岗位附件',
      template_id: 'classic-single',
      contract_version: 1,
      content: { basics: { full_name: '虚构林杉' }, sections: [] },
    };
    const file = await request('/resumes', 'POST', sample, token, 201);
    const alternate = await request(
      '/resumes',
      'POST',
      sample,
      other.access_token,
      201
    );
    f.inspection = { can_receive: false };
    await call('review', selected(2, 'send', alternate), 409);
    await call('review', selected(2, 'send', file), 409);
    const ask = await review(2, 'request', file);
    state = await call('submit', submit([ask]));
    assert.deepEqual(
      attempts()[0].events.map((e) => e.kind),
      ['requested']
    );
    f.inspection = {};
    const send = await review(2, 'send', file);
    f.inspection = { attachment_version: 'v2' };
    await call('submit', submit([send]), 409);
    f.inspection = {};
    state = await call('submit', submit([send]));
    const sent = attempts()[0];
    assert.equal(sent.events[0].kind, 'sent');
    const receipt = f.events[0];
    f.events = [
      receipt,
      receipt,
      {
        ...receipt,
        kind: 'read',
        source_version: 'other-version',
        event_id: randomUUID(),
      },
      {
        ...receipt,
        kind: 'read',
        event_id: randomUUID(),
        recipient_id: 'wrong',
      },
    ];
    const previousScopes = process.env.BOSS_CHANNEL_SCOPES;
    process.env.BOSS_CHANNEL_SCOPES = 'read,verify';
    await call('review', selected(4), 403);
    assert.equal((await verify(sent.id)).events.length, 1);
    process.env.BOSS_CHANNEL_SCOPES = previousScopes;
    f.events = [{ ...receipt, kind: 'read', event_id: randomUUID() }];
    assert.equal((await verify(sent.id)).events.length, 2);
    f.events = [{ ...receipt, kind: 'failed', event_id: randomUUID() }];
    assert.equal((await verify(sent.id)).state, 'conflict');
    f.onWrite = (body, answer, res) => {
      res.destroy();
      return true;
    };
    const timed = submit([await review(3)]);
    state = await call('submit', timed);
    const unknown = attempts()[0];
    assert.equal(unknown.state, 'unknown');
    await call('submit', timed);
    await call('submit', submit([await review(3)]), 409);
    assert.equal(f.writes.length, 4);
    f.onWrite = null;
    f.events = [event(f.writes.at(-1), 'opened')];
    assert.equal((await verify(unknown.id)).state, 'confirmed');
    f.inspection = { fee_fen: 10 };
    await call('submit', submit([await review(4)]), 422);
    f.inspection = { fee_fen: undefined };
    await call('review', selected(4), 502);
    f.inspection = {};
    const schedule = {
      filters,
      daily_time: '09:30',
      zone: 'Asia/Shanghai',
      until: time(36 * 3600000),
      consent: true,
    };
    await call(
      'schedule',
      { ...auth(), ...schedule, first_run: time(-60000) },
      409
    );
    const expected = nextDaily(
      new Date(),
      schedule.zone,
      schedule.daily_time,
      new Date(schedule.until)
    ).toISOString();
    state = await call('schedule', {
      ...auth(),
      ...schedule,
      first_run: expected,
    });
    assert.equal(state.session.next_run, expected);
    const due = await db.bossConnection.findUniqueOrThrow({
      where: { user_id: user },
    });
    const discovery = app.get(BossDiscovery);
    const searches = () =>
      f.requests.filter((r) => r.action === 'search').length;
    const prior = searches();
    f.postings.push(posting(11));
    f.postings[0].active = false;
    await Promise.all([
      discovery.due(due, due.next_run),
      discovery.due(due, due.next_run),
    ]);
    assert.equal(searches(), prior + 1);
    state = await call('');
    assert.ok(job(11));
    assert.equal(state.session.last_result.added, 1);
    assert.equal(state.session.last_result.removed, 1);
    assert.equal(job(1).group, 'excluded');
    await call('review', selected(1), 409);
    assert.equal(f.writes.length, 4);
    await control('stop_schedule');
    const batch = submit(
      [await review(4, 'send', file), await review(5)],
      true
    );
    state = await call('submit', batch);
    const queued = attempts().filter((a) => a.request_id === batch.request_id);
    assert.equal(queued.length, 2);
    const before = await db.bossNotice.findMany({
      where: { attempt_id: { in: queued.map((q) => q.id) } },
    });
    assert.equal(before.length, 2);
    await control('pause');
    await Promise.all(
      before.map((n) => dispatch.execute(n.attempt_id, n.revision))
    );
    assert.equal(f.writes.length, 4);
    await db.resume.update({
      where: { id: file.id },
      data: { version: { increment: 1 } },
    });
    await control('resume');
    const versioned = await db.bossAttempt.findMany({
      where: { batch_id: queued[0].batch_id },
    });
    await Promise.all(
      versioned.flatMap((row) => [
        dispatch.execute(row.id, row.revision),
        dispatch.execute(row.id, row.revision),
      ])
    );
    assert.equal(f.writes.length, 5);
    assert.equal(f.writes.at(-1).external_id, 'test-5');
    assert.equal(
      (
        await db.bossBatch.findUniqueOrThrow({
          where: { id: queued[0].batch_id },
        })
      ).used_count,
      1
    );
    const paused = submit([await review(6)], true);
    state = await call('submit', paused);
    const waiting = attempts()[0];
    await db.bossAttempt.update({
      where: { id: waiting.id },
      data: {
        state: 'checking',
        lease_id: randomUUID(),
        lease_end: new Date(1),
      },
    });
    await worker.recover(new Date());
    const recovered = await db.bossAttempt.findUniqueOrThrow({
      where: { id: waiting.id },
    });
    assert.equal(recovered.revision, 2);
    await dispatch.execute(recovered.id, 1);
    assert.equal(f.writes.length, 5);
    if (process.env.BOSS_KAFKA_TEST === '1') {
      for (let i = 0; i < 15 && f.writes.length === 5; i++) {
        await worker.publish();
        await delay(500);
      }
      assert.equal(f.writes.length, 6);
      assert.equal(f.writes.at(-1).external_id, 'test-6');
      await dispatch.execute(recovered.id, 2);
      assert.equal(f.writes.length, 6);
      console.log('PASS PostgreSQL outbox to Kafka with idempotent delivery');
    } else {
      await dispatch.execute(recovered.id, 2);
      assert.equal(f.writes.length, 6);
    }
    // Two workers concurrently reaching the last remaining slot must not both cross the write boundary.
    const allowance = submit([await review(8), await review(9)], true);
    state = await call('submit', allowance);
    const last = attempts().filter(
      (a) => a.request_id === allowance.request_id
    );
    await db.bossBatch.update({
      where: { id: last[0].batch_id },
      data: { max_count: 1 },
    });
    const priorWrites = f.writes.length;
    await Promise.all(last.map((a) => dispatch.execute(a.id, 1)));
    assert.equal(f.writes.length, priorWrites + 1);
    state = await call('');
    assert.deepEqual(
      attempts()
        .filter((a) => a.request_id === allowance.request_id)
        .map((a) => a.state)
        .sort(),
      ['confirmed', 'skipped']
    );
    const race = submit([await review(10)], true);
    state = await call('submit', race);
    const checking = attempts()[0];
    // Simulate a second device pausing while the first is still at the read-only gateway.
    f.onRequest = async (action) => {
      if (action === 'inspect') await control('pause');
    };
    await dispatch.execute(checking.id, 1);
    f.onRequest = null;
    assert.equal(f.writes.length, priorWrites + 1);
    assert.equal(
      (await call('')).attempts.find((a) => a.id === checking.id).state,
      'queued'
    );
    await control('resume');
    // Once the durable start is committed, losing the reply can only lead to verification.
    f.onWrite = async (body, answer, res) => {
      await control('pause');
      res.destroy();
      return true;
    };
    await dispatch.execute(checking.id, 2);
    f.onWrite = null;
    assert.equal(f.writes.length, priorWrites + 2);
    const lost = (await call('')).attempts.find((a) => a.id === checking.id);
    assert.equal(lost.state, 'unknown');
    await control('resume');
    await dispatch.execute(checking.id, 2);
    await dispatch.execute(checking.id, 3);
    assert.equal(f.writes.length, priorWrites + 2);
    f.events = [event(f.writes.at(-1), 'opened')];
    assert.equal((await verify(checking.id)).state, 'confirmed');
    console.log(
      'PASS concurrent final slot, cross-device pause during preflight and after start, zero repeat on recovery'
    );
    const remove = submit([await review(7), await review(11)], true);
    state = await call('submit', remove);
    const [canceled, removed] = attempts().filter(
      (a) => a.request_id === remove.request_id
    );
    const count = f.writes.length;
    const cancel = {
      ...auth(),
      operation: 'cancel',
      attempt_id: removed.id,
      consent: true,
    };
    await call('control', { ...cancel, attempt_id: checking.id }, 409);
    await call('control', { ...cancel, attempt_id: undefined }, 422);
    await call('control', cancel, 409, other.access_token);
    state = await call('control', cancel);
    assert.equal(attempts().find((a) => a.id === removed.id).state, 'skipped');
    assert.equal(attempts().find((a) => a.id === canceled.id).state, 'queued');
    await dispatch.execute(removed.id, 1);
    assert.equal(f.writes.length, count);
    await control('revoke');
    await dispatch.execute(canceled.id, 1);
    assert.equal(f.writes.length, count);
    await call(
      'control',
      { ...auth(), operation: 'resume', consent: true },
      409
    );
    await control('erase');
    assert.equal(
      await db.bossAttempt.count({ where: { batch: { user_id: user } } }),
      0
    );
    assert.equal(
      await db.bossNotice.count({
        where: { attempt_id: { in: queued.map((q) => q.id) } },
      }),
      0
    );
    // Preserve one revoked synthetic record for the disposable backup and restore comparison.
    await grant(f.capabilities);
    await sync();
    state = await call('submit', submit([await review(2)], true));
    const archived = attempts()[0];
    await dispatch.execute(archived.id, 1);
    await db.bossConnection.update({
      where: { user_id: user },
      data: { expires_at: new Date(1) },
    });
    state = await call('');
    assert.equal(state.session.expired, true);
    await call('sync', { ...auth(), filters, consent: true }, 403);
    await control('revoke');
    assert.equal(attempts()[0].events[0].kind, 'opened');
    console.log(
      'PASS scoped permissions, cursor recovery, job version drift, file mapping, receipts, unknown writes, schedule, item cancellation, expiry and revoke'
    );
  } finally {
    await f.close();
    if (savedMode === undefined) delete process.env.BOSS_CHANNEL_MODE;
    else process.env.BOSS_CHANNEL_MODE = savedMode;
  }
}

module.exports = exercise;

if (require.main === module)
  (async () => {
    const { createApp } = require('../dist/main');
    const app = await createApp();
    try {
      await app.listen(0, '127.0.0.1');
      const origin = (await app.getUrl()) + '/api';
      await exercise({
        app,
        request: async (p, method = 'GET', body, token, status = 200) => {
          const headers = { 'content-type': 'application/json' };
          if (token) headers.authorization = 'Bearer ' + token;
          const response = await fetch(origin + p, {
            method,
            headers,
            body: body ? JSON.stringify(body) : undefined,
          });
          const result = await response.json();
          assert.equal(
            response.status,
            status,
            p + ' ' + JSON.stringify(result).slice(0, 150)
          );
          return result;
        },
      });
    } finally {
      await app.close();
    }
  })().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
