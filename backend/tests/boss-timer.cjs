// Opt-in real time, real Kafka and simulated recipient. No direct calls into the scheduler or consumer.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');

test(
  'the running server executes one confirmed file delivery and independently runs the daily read',
  { timeout: 170000 },
  async () => {
    assert.equal(process.env.APP_ENV, 'test');
    const api = process.env.NEXT_PUBLIC_API_BASE_URL;
    assert.match(api, /^http:\/\/127\.0\.0\.1:\d+\/api$/);
    assert.match(
      process.env.DATABASE_URL,
      /^postgresql:\/\/postgres@127\.0\.0\.1:\d+\/cvory_test$/
    );
    const { rules } =
      await import('../../frontend/src/lib/storage/job-sample.mjs');
    let token;
    async function call(path, body) {
      const res = await fetch(api + path, {
        headers: {
          'content-type': 'application/json',
          ...(token ? { authorization: 'Bearer ' + token } : {}),
        },
        method: body ? 'POST' : 'GET',
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(20000),
      });
      assert.ok(res.ok, path + ' ' + res.status);
      return res.json();
    }
    const session = await call('/auth/password/register', {
      email: randomUUID() + '@example.org',
      password: 'fiction-' + randomUUID(),
    });
    token = session.access_token;
    const boss = (op, body) =>
      call('/career/boss' + (op ? '/' + op : ''), body);
    let state = await boss();
    assert.equal(state.mode, 'sandbox');
    assert.equal(state.background_available, true);
    const file = await call('/resumes', {
      title: '虚构投递演练',
      template_id: 'classic-single',
      contract_version: 1,
      content: { basics: { full_name: '虚构林杉' }, sections: [] },
    });
    const offer = await boss('offer', {});
    const time = (ms) => new Date(Date.now() + ms).toISOString();
    const control = () => ({
      grant_id: state.session.grant_id,
      revision: state.session.revision,
    });
    const consent = { consent: true };
    state = await boss('grant', {
      ...consent,
      policy: offer.policy,
      capabilities: offer.capabilities,
      expires_at: time(86400000),
      retention_days: state.retention_days,
    });
    try {
      state = await boss('sync', { ...control(), ...consent, filters: rules });
      assert.equal(state.candidates.length, 12);
      assert.deepEqual(
        ['priority', 'check', 'excluded'].map(
          (group) => state.candidates.filter((c) => c.group === group).length
        ),
        [3, 4, 5]
      );
      const job = state.candidates.find((c) => c.posting.external_id === 'P01');
      const due = new Date(Math.ceil((Date.now() + 35000) / 60000) * 60000);
      state = await boss('schedule', {
        ...control(),
        ...consent,
        zone: 'UTC',
        daily_time: due.toISOString().slice(11, 16),
        until: time(3600000),
        filters: rules,
      });
      assert.equal(state.session.next_run, due.toISOString());
      async function confirm(action, background) {
        const selection = {
          ...control(),
          posting_id: job.id,
          posting_version: job.version,
          action,
          message: '',
          resume_id: file.id,
          expected_version: file.version,
        };
        const preview = await boss('review', selection);
        assert.equal(preview.fee_fen, 0);
        const request = {
          ...consent,
          request_id: randomUUID(),
          background,
          ...(background ? { starts_at: time(7000) } : {}),
          ends_at: time(150000),
          max_count: 1,
          max_fen: 0,
          items: [{ ...consent, selection, digest: preview.digest }],
        };
        state = await boss('submit', request);
        return request;
      }
      await confirm('request', false);
      assert.ok(state.attempts[0].events.some((e) => e.kind === 'accepted'));
      assert.equal(
        state.attempts[0].events.some((e) => e.kind === 'sent'),
        false
      );
      const approval = await confirm('send', true);
      const delivery = () =>
        state.attempts.find((a) => a.request_id === approval.request_id);
      assert.equal(delivery().state, 'queued');
      console.log(
        'PASS simulated request and acceptance without delivery; waiting for server time window and daily schedule'
      );
      const end = Date.now() + 140000;
      let verified = false;
      while (Date.now() < end) {
        await delay(1200);
        state = await boss();
        const row = delivery();
        assert.ok(
          ['queued', 'checking', 'started', 'confirmed'].includes(row.state),
          row.reason
        );
        if (!verified && row.state === 'confirmed') {
          assert.equal(row.events[0].kind, 'sent');
          assert.equal(row.used_count, 1);
          assert.ok(
            Date.parse(row.started_at) >= Date.parse(approval.starts_at)
          );
          assert.ok(Date.parse(row.started_at) < Date.parse(approval.ends_at));
          await boss('submit', approval);
          await boss('verify', { attempt_id: row.id });
          verified = true;
          console.log(
            'PASS background delivery via Kafka and receipt verification'
          );
        }
        if (
          verified &&
          state.session.last_run === due.toISOString() &&
          Date.parse(state.session.last_sync) >= due.getTime()
        )
          break;
      }
      assert.ok(verified);
      assert.equal(state.session.last_run, due.toISOString());
      assert.ok(Date.parse(state.session.last_sync) >= due.getTime());
      assert.equal(state.session.last_result.unchanged, 12);
      assert.equal(state.session.next_run, undefined);
      assert.equal(state.attempts.length, 2);
      assert.equal(delivery().events.length, 1);
      assert.equal(delivery().used_count, 1);
    } finally {
      state = await boss();
      state = await boss('control', {
        ...control(),
        ...consent,
        operation: 'revoke',
      });
      state = await boss('control', {
        ...control(),
        ...consent,
        operation: 'erase',
      });
      assert.equal(state.attempts.length, 0);
    }
  }
);
