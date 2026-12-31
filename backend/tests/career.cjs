const assert = require('node:assert/strict');
const { randomUUID, createHash, randomBytes } = require('node:crypto');
const { createServer } = require('node:http');
const { once } = require('node:events');
const jwt = require('jsonwebtoken');

/** Contract peer only. Never forward tests to a configured paid endpoint. */
module.exports = async function verifyCareer({
  request,
  app,
  owner,
  credentials,
  other,
  base,
  sample,
  db,
}) {
  const secret = randomBytes(32).toString('hex');
  const policy = {
    revision: 'a'.repeat(64),
    recipient: 'http://127.0.0.1',
    model: 'test-only',
    local_writing: true,
    max_cost_micros: 0,
    retention_seconds: 900,
    max_input_bytes: 2048,
  };
  const saved = new Map();
  let dispatched = 0;
  let cleanupUnavailable = false;
  const server = createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const claims = jwt.verify(req.headers.authorization.slice(7), secret, {
      issuer: 'cvory-backend',
      audience: 'cvory-agent',
      algorithms: ['HS256'],
    });
    assert.equal(
      claims.digest,
      createHash('sha256')
        .update(raw || 'null')
        .digest('hex')
    );
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/internal/v1/policy') {
      assert.equal(claims.scope, 'policy');
      return res.end(JSON.stringify(policy));
    }
    if (req.method === 'POST') {
      assert.equal(claims.scope, 'submit');
      const body = JSON.parse(raw);
      if (!saved.has(body.run_id)) dispatched++;
      saved.set(body.run_id, { ...body, sub: claims.sub });
      res.statusCode = 202;
      return res.end(
        JSON.stringify({
          run_id: body.run_id,
          expires_at: body.expires_at,
          status: 'queued',
          last_seq: 1,
        })
      );
    }
    const id = req.url.split('/').at(-1);
    const row = saved.get(id);
    if (req.method === 'DELETE') {
      assert.equal(claims.scope, 'revoke/' + id);
      if (cleanupUnavailable) {
        res.statusCode = 503;
        return res.end('{}');
      }
      saved.delete(id);
      res.statusCode = 204;
      return res.end();
    }
    assert.equal(claims.scope, 'read/' + id);
    assert.equal(row.sub, claims.sub);
    res.end(
      JSON.stringify({
        run_id: id,
        expires_at: row.expires_at,
        status: 'succeeded',
        last_seq: 3,
        candidate: {
          ...(row.action && { action: row.action }),
          summary: '只调整顺序',
          suggestion: '核对周报',
          question: '结果是否已确认？',
        },
      })
    );
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const env = {
    AGENT_SERVICE_URL: 'http://127.0.0.1:' + server.address().port,
    AGENT_INTERNAL_SECRET: secret,
    CAREER_RETENTION_DAYS: '30',
  };
  const old = Object.fromEntries(
    Object.keys(env).map((k) => [k, process.env[k]])
  );
  Object.assign(process.env, env);
  try {
    const fixture = structuredClone(sample);
    fixture.content.sections[0].rich_text_html = '<p>不可见</p>';
    fixture.content.sections[1].items = [
      { id: 'first', title: '运营', content_html: '<p>汇总报表</p>' },
      {
        id: 'second',
        title: '运营',
        content_html:
          '<p><b>汇总报表</b><a href="https://example.org">不选链接</a></p>',
      },
    ];
    const mother = await request('/resumes', 'POST', fixture, owner, 201);
    const source = await request(
      '/career/documents/' + mother.id,
      'GET',
      null,
      owner
    );
    assert.deepEqual(
      source.segments.map((i) => i.text),
      ['汇总报表', '汇总报表']
    );
    assert.notEqual(source.segments[0].target, source.segments[1].target);
    // Exercise the browser parser against the actual HTTP response, including
    // duplicated text, a hidden section, a skipped link and an inline mark.
    const { writingFragments, writingTarget } =
      await import('../../frontend/src/lib/storage/writing-selection.ts');
    const section = fixture.content.sections[1];
    for (const [i, item] of section.items.entries()) {
      const { fragments } = writingFragments(item.content_html);
      assert.deepEqual(
        fragments.map((fragment) => fragment.raw.trim()),
        [source.segments[i].text]
      );
      assert.equal(
        await writingTarget(section.id, 1, item.id, i, 0),
        source.segments[i].target
      );
    }
    const copy = (title) =>
      request(
        '/career/copies',
        'POST',
        { resume_id: mother.id, expected_version: 1, title },
        owner,
        201
      );
    const a = await copy('门店运营'),
      b = await copy('数据运营');
    const target = a.segments[1].target;
    const edit = {
      expected_version: 1,
      target,
      original: '汇总报表',
      replacement: '核对 <周报> & 明细',
    };
    const update = '/career/copies/' + a.resume_id;
    await request('/career/copies/' + mother.id, 'PATCH', edit, owner, 409);
    await request(update, 'PATCH', edit, other, 403);
    const changed = await request(update, 'PATCH', edit, owner);
    assert.equal(changed.version, 2);
    assert.equal(changed.segments[0].text, edit.original);
    assert.equal(changed.segments[1].text, edit.replacement);
    assert.match(
      (await request('/resumes/' + a.resume_id, 'GET', null, owner)).content
        .sections[1].items[1].content_html,
      /&lt;周报&gt; &amp; 明细<\/b><a/
    );
    await request(update, 'PATCH', edit, owner, 409);
    for (const id of [mother.id, b.resume_id]) {
      assert.equal(
        (await request('/career/documents/' + id, 'GET', null, owner)).version,
        1
      );
    }
    const undone = await request(
      update,
      'PATCH',
      {
        ...edit,
        expected_version: 2,
        original: edit.replacement,
        replacement: edit.original,
      },
      owner
    );
    assert.equal(undone.version, 3);
    const input = {
      capability: 'evidence',
      source: '汇总报表',
      context: '联系 candidate@example.org 或 13812345678',
      resume_id: a.resume_id,
      target,
      expected_version: 3,
    };
    const preview = () => request('/agent/consents', 'POST', input, owner);
    await request('/agent/consents', 'POST', input, null, 401);
    await request('/agent/consents', 'POST', input, other, 403);
    await request(
      '/agent/consents',
      'POST',
      { ...input, source: '捏造原句' },
      owner,
      409
    );
    delete process.env.AGENT_SERVICE_URL;
    await request('/agent/consents', 'POST', input, owner, 503);
    process.env.AGENT_SERVICE_URL = env.AGENT_SERVICE_URL;
    await request(
      '/agent/consents',
      'POST',
      { ...input, context: '甲'.repeat(800) },
      owner,
      422
    );
    const standalone = await request(
      '/agent/consents',
      'POST',
      { ...input, capability: 'rewrite', context: '需要独立搭建看板' },
      owner
    );
    assert.equal(standalone.input.context, '');
    await request(
      '/agent/runs/' + standalone.consent_id,
      'DELETE',
      null,
      owner,
      204
    );
    const rejected = await preview();
    assert.equal(rejected.input.context, '联系 [邮箱] 或 [电话]');
    const run = (id) => '/agent/runs/' + id;
    const submit = (consent, token = owner, status = 202, override = {}) =>
      request(
        '/agent/runs',
        'POST',
        {
          consent_id: consent.consent_id,
          input: consent.input,
          confirmed: true,
          ...override,
        },
        token,
        status
      );
    await request(run(rejected.consent_id), 'DELETE', null, owner, 204);
    await submit(rejected, owner, 410);
    await request(
      '/agent/consents',
      'POST',
      { ...input, model: 'unlisted' },
      owner,
      409
    );
    policy.models = [policy.model, 'alternate'];
    const selected = await request(
      '/agent/consents',
      'POST',
      { ...input, model: 'alternate' },
      owner
    );
    assert.equal(selected.policy.model, 'alternate');
    assert.equal(selected.input.model, 'alternate');
    await submit(selected, owner, 409, {
      input: { ...selected.input, model: policy.model },
    });
    await request(run(selected.consent_id), 'DELETE', null, owner, 204);
    const consent = await preview();
    await submit(consent, owner, 422, { confirmed: false });
    await submit(consent, other, 404);
    await submit(consent, owner, 409, {
      input: { ...consent.input, context: '改变资料' },
    });
    assert.equal(dispatched, 0);
    const { run_id: id } = await submit(consent);
    await submit(consent);
    assert.equal(dispatched, 1);
    assert.deepEqual(saved.get(id).input, {
      source: input.source,
      context: rejected.input.context,
      capability: 'evidence',
    });
    const active = await request('/agent/runs', 'GET', null, owner);
    assert.ok(active.items.some((i) => i.run_id === id));
    const authorization = async (runId, subject, expected) => {
      const jwtToken = jwt.sign({ run_id: runId }, secret, {
        issuer: 'cvory-agent',
        audience: 'cvory-backend',
        subject,
        expiresIn: 20,
      });
      const result = await fetch(base + '/internal/agent/authorization', {
        method: 'POST',
        headers: { authorization: 'Bearer ' + jwtToken },
      });
      assert.equal(result.status, expected);
    };
    const subject = saved.get(id).sub;
    await authorization(id, subject, 204);
    await authorization(id, 'wrong', 403);
    const brief = {
      ...input,
      capability: 'tailor',
      context: '核对报表，每月 3 次',
      supplement: '我与店长确认差异',
    };
    await request(
      '/agent/consents',
      'POST',
      { ...brief, capability: 'rewrite' },
      owner,
      422
    );
    await request(
      '/agent/consents',
      'POST',
      { ...brief, context: '' },
      owner,
      422
    );
    policy.local_writing = false;
    await request('/agent/consents', 'POST', brief, owner, 503);
    policy.local_writing = true;
    const approved = await request('/agent/consents', 'POST', brief, owner);
    assert.equal(approved.input.supplement, brief.supplement);
    await submit(approved, owner, 409, {
      input: { ...approved.input, supplement: '新增成果' },
    });
    await submit(approved, owner, 409, {
      input: { ...approved.input, context: '其他岗位' },
    });
    const prepared = await submit(approved);
    assert.equal(saved.get(prepared.run_id).input.supplement, brief.supplement);
    await request(run(prepared.run_id), 'DELETE', null, owner, 204);
    // Another login of the same account must not inherit the consent.
    const login = await request('/auth/password/login', 'POST', credentials);
    const secondLogin = login.access_token;
    await request(run(id), 'GET', null, secondLogin, 404);
    await request(run(id), 'DELETE', null, secondLogin, 404);
    assert.deepEqual(
      (await request('/agent/runs', 'GET', null, secondLogin)).items,
      []
    );
    const privateConsent = await request(
      '/agent/consents',
      'POST',
      input,
      secondLogin
    );
    await submit(privateConsent, owner, 404);
    const own = await submit(privateConsent, secondLogin);
    const renewed = await request('/auth/refresh', 'POST', {
      refresh_token: login.refresh_token,
    });
    await request(run(own.run_id), 'GET', null, renewed.access_token);
    await request(
      '/auth/logout',
      'POST',
      { refresh_token: renewed.refresh_token },
      renewed.access_token
    );
    await request(run(own.run_id), 'GET', null, secondLogin, 401);
    await authorization(own.run_id, subject, 410);
    await authorization(id, subject, 204);
    await request(run(id), 'GET', null, other, 404);
    await request(run(id), 'DELETE', null, other, 404);
    assert.equal(
      (await request(run(id), 'GET', null, owner)).candidate.suggestion,
      '核对周报'
    );
    await request(run(id), 'DELETE', null, owner, 204);
    assert.equal(saved.has(id), false);
    await request(run(id), 'GET', null, owner, 410);
    await authorization(id, subject, 410);
    const excerpt = {
      ...input,
      capability: 'rewrite',
      source: '报表',
      context: '',
      range_start: 2,
      range_end: 4,
    };
    for (const [patch, status] of [
      [{ range_start: -1 }, 422],
      [{ range_start: 4 }, 422],
      [{ range_end: 5 }, 422],
      [{ range_end: undefined }, 422],
      [{ capability: 'match', context: '岗位' }, 422],
      [{ range_start: 1 }, 409],
      [{ expected_version: 1 }, 409],
      [{ source: '替换事实' }, 409],
    ])
      await request(
        '/agent/consents',
        'POST',
        { ...excerpt, ...patch },
        owner,
        status
      );
    await request(
      '/agent/consents',
      'POST',
      {
        capability: 'rewrite',
        source: '报表',
        context: '',
        range_start: 0,
        range_end: 2,
      },
      owner,
      422
    );
    const part = await request(
      '/agent/consents',
      'POST',
      { ...excerpt, model: 'alternate' },
      owner
    );
    await submit(part, owner, 409, {
      input: { ...part.input, source: '汇总', range_start: 0, range_end: 2 },
    });
    const partialRun = await submit(part);
    assert.deepEqual(saved.get(partialRun.run_id).input, {
      model: 'alternate',
      capability: 'rewrite',
      source: '报表',
      context: '',
    });
    saved.get(partialRun.run_id).action = 'style';
    await request(run(partialRun.run_id), 'GET', null, owner, 502);
    await request(run(partialRun.run_id), 'DELETE', null, owner, 204);
    const navigate = {
      capability: 'navigate',
      source: '',
      context: '调整字号',
    };
    for (const body of [
      { ...navigate, source: '原文' },
      { ...navigate, context: '甲'.repeat(301) },
      { ...input, ...navigate },
    ])
      await request('/agent/consents', 'POST', body, owner, 422);
    const pageGrant = await request('/agent/consents', 'POST', navigate, owner);
    const pageRun = await submit(pageGrant);
    const pageResult = saved.get(pageRun.run_id);
    assert.deepEqual(pageResult.input, navigate);
    assert.equal(pageResult.resume_id, '');
    await request(run(pageRun.run_id), 'GET', null, owner, 502);
    pageResult.action = 'style';
    assert.equal(
      (await request(run(pageRun.run_id), 'GET', null, owner)).candidate.action,
      'style'
    );
    await request(run(pageRun.run_id), 'DELETE', null, owner, 204);
    const grants = app.get(
      require('../dist/modules/agent/grants.service').GrantsService
    );
    // Upgrades may leave unexpired pre-session grants. Never assign them to a new login.
    const legacy = await submit(await preview());
    await db.agentGrant.update({
      where: { id: legacy.run_id },
      data: { session_id: null },
    });
    await request(run(legacy.run_id), 'GET', null, owner, 404);
    await authorization(legacy.run_id, subject, 410);
    await grants.cleanup();
    assert.equal(saved.has(legacy.run_id), false);
    const delayed = await submit(await preview());
    cleanupUnavailable = true;
    await request(run(delayed.run_id), 'DELETE', null, owner, 204);
    assert.equal(saved.has(delayed.run_id), true);
    await request(run(delayed.run_id), 'GET', null, owner, 410);
    await authorization(delayed.run_id, subject, 410);
    cleanupUnavailable = false;
    await grants.cleanup();
    assert.equal(saved.has(delayed.run_id), false);
    const expired = await preview();
    await db.agentGrant.update({
      where: { id: expired.consent_id },
      data: { expires_at: new Date(0) },
    });
    await grants.cleanup();
    await submit(expired, owner, 404);
    const running = await submit(await preview());
    await request(update, 'PATCH', { ...edit, expected_version: 3 }, owner);
    await authorization(running.run_id, subject, 409);
    await request(run(running.run_id), 'GET', null, owner, 409);
    await request(run(running.run_id), 'DELETE', null, owner, 204);
    const { retention_days } = await request(
      '/career/records',
      'GET',
      null,
      owner
    );
    const packet = {
      company: '虚构门店',
      team: '运营一组',
      role: '运营',
      channel: '手动',
      recipient: '招聘方',
      jd: '汇总报表',
      message: '您好',
      excerpt: edit.replacement,
      resume_id: a.resume_id,
      expected_version: 4,
    };
    const progress = {
      next_action: '等回复',
      responsible: '招聘方',
      due: '本周五',
      status: 'prepared',
      paused: false,
    };
    const record = {
      record_id: randomUUID(),
      retain: true,
      retention_days,
      packet,
      ...progress,
    };
    await request(
      '/career/records',
      'POST',
      { ...record, status: 'confirmed' },
      owner,
      422
    );
    await request(
      '/career/records',
      'POST',
      { ...record, retain: false },
      owner,
      422
    );
    await request('/career/records', 'POST', record, other, 403);
    process.env.CAREER_RETENTION_DAYS = '0';
    await request('/career/records', 'POST', record, owner, 409);
    process.env.CAREER_RETENTION_DAYS = env.CAREER_RETENTION_DAYS;
    const savedRecord = await request(
      '/career/records',
      'POST',
      record,
      owner,
      201
    );
    assert.deepEqual(
      await request('/career/records', 'POST', record, owner, 201),
      savedRecord
    );
    await request(
      '/career/records',
      'POST',
      { ...record, packet: { ...packet, team: '不同团队' } },
      owner,
      409
    );
    assert.equal(savedRecord.has_attachment, true);
    assert.equal(savedRecord.channel_confirmed, false);
    const records = app.get(
      require('../dist/modules/career/records.service').RecordsService
    );
    const fromChannel = {
      attempt: record.record_id,
      reference: 'fixture-' + randomUUID(),
      channel: packet.channel,
      company: packet.company,
      team: packet.team,
      role: packet.role,
      recipient: packet.recipient,
    };
    assert.equal(
      await records.acknowledge({ ...fromChannel, team: '其他团队' }),
      false
    );
    const pending = {
      ...record,
      record_id: randomUUID(),
      packet: { ...packet, team: '运营二组' },
      status: 'pending',
      channel_confirmed: true,
    };
    const second = await request(
      '/career/records',
      'POST',
      pending,
      owner,
      201
    );
    assert.equal(second.status, 'pending');
    assert.equal(second.channel_confirmed, false);
    assert.equal(
      await records.acknowledge({ ...fromChannel, attempt: second.record_id }),
      false
    );
    const receipt = {
      ...fromChannel,
      attempt: second.record_id,
      team: second.packet.team,
    };
    assert.equal(await records.acknowledge(receipt), true);
    assert.equal(await records.acknowledge(receipt), true);
    assert.equal(await records.acknowledge(fromChannel), false);
    const refreshed = (await request('/career/records', 'GET', null, owner))
      .items;
    const confirmed = refreshed.find((r) => r.record_id === second.record_id);
    assert.equal(confirmed.channel_confirmed, true);
    assert.equal(confirmed.version, 2);
    assert.equal(confirmed.acted_at, undefined);
    assert.equal(confirmed.manual_action, 'uncertain');
    const actual = new Date(Date.now() - 86400000).toISOString();
    const address = '/career/records/' + second.record_id;
    const changeReport = {
      expected_version: 2,
      operation: 'progress',
      next_action: progress.next_action,
      responsible: progress.responsible,
      due: progress.due,
      status: 'prepared',
      manual_action: 'contacted',
      acted_at: actual,
    };
    for (const mismatch of [
      { acted_at: new Date(Date.now() + 86400000).toISOString() },
      { manual_action: 'none' },
      { status: 'reported' },
      { manual_action: 'confirmed' },
    ])
      await request(
        address,
        'PATCH',
        { ...changeReport, ...mismatch },
        owner,
        422
      );
    await request(address, 'PATCH', changeReport, other, 409);
    const contacted = await request(address, 'PATCH', changeReport, owner);
    assert.equal(contacted.manual_action, 'contacted');
    assert.equal(contacted.status, 'prepared');
    assert.equal(contacted.acted_at, actual);
    assert.equal(contacted.channel_confirmed, true);
    const reported = await request(
      address,
      'PATCH',
      {
        ...changeReport,
        expected_version: 3,
        manual_action: 'submitted',
        status: 'reported',
      },
      owner
    );
    assert.equal(reported.acted_at, actual);
    assert.equal(reported.channel_confirmed, true);
    assert.equal(reported.created_at, confirmed.created_at);
    const correction = await request(
      address,
      'PATCH',
      {
        ...changeReport,
        expected_version: 4,
        manual_action: 'uncertain',
        status: 'pending',
        acted_at: undefined,
      },
      owner
    );
    assert.equal(correction.manual_action, 'uncertain');
    assert.equal(correction.acted_at, undefined);
    assert.equal(correction.channel_confirmed, true);
    assert.equal(
      refreshed.find((r) => r.record_id === record.record_id).channel_confirmed,
      false
    );
    await request(
      '/career/records/' + second.record_id + '?expected_version=5',
      'DELETE',
      null,
      owner,
      204
    );
    const expiring = await request(
      '/career/records',
      'POST',
      { ...record, record_id: randomUUID() },
      owner,
      201
    );
    await db.careerRecord.update({
      where: { id: expiring.record_id },
      data: { expires_at: new Date(0) },
    });
    await request(
      '/career/records/' + expiring.record_id + '/attachment',
      'GET',
      null,
      owner,
      404
    );
    await grants.cleanup();
    assert.equal(
      await db.careerRecord.count({ where: { id: expiring.record_id } }),
      0
    );
    const url = '/career/records/' + record.record_id;
    await request(url + '/attachment', 'GET', null, other, 404);
    await request(
      update,
      'PATCH',
      {
        ...edit,
        expected_version: 4,
        replacement: edit.original,
        original: edit.replacement,
      },
      owner
    );
    const deleting = await request(
      '/agent/consents',
      'POST',
      { ...input, expected_version: 5 },
      owner
    );
    const inFlight = await submit(deleting);
    await request(
      '/resumes/' + a.resume_id + '?expected_version=4',
      'DELETE',
      null,
      owner,
      409
    );
    await authorization(inFlight.run_id, subject, 204);
    await request(
      '/resumes/' + a.resume_id + '?expected_version=5',
      'DELETE',
      null,
      owner
    );
    await authorization(inFlight.run_id, subject, 410);
    await request(run(inFlight.run_id), 'GET', null, owner, 410);
    await grants.cleanup();
    assert.equal(saved.has(inFlight.run_id), false);
    assert.equal(
      (await request('/career/documents/' + b.resume_id, 'GET', null, owner))
        .version,
      1
    );
    const snapshot = await request(url + '/attachment', 'GET', null, owner);
    assert.equal(snapshot.content.sections.length, 1);
    assert.equal(snapshot.content.basics.avatar_url, '');
    assert.match(snapshot.content.sections[0].items[1].content_html, /周报/);
    const pause = { expected_version: 1, operation: 'pause', paused: true };
    for (const mixed of [
      { ...pause, status: 'reported' },
      { ...pause, operation: 'detach' },
      { ...pause, operation: 'progress' },
      { expected_version: 1, operation: 'pause' },
      { expected_version: 1, operation: 'progress', status: 'pending' },
      { expected_version: 1, ...progress, remove_attachment: true },
    ]) {
      await request(url, 'PATCH', mixed, owner, 422);
    }
    await request(url, 'PATCH', pause, other, 409);
    const paused = await request(url, 'PATCH', pause, owner);
    assert.equal(paused.paused, true);
    assert.equal(paused.has_attachment, true);
    assert.equal(paused.status, 'prepared');
    assert.deepEqual(paused.agreements, []);
    await request(url, 'PATCH', pause, owner, 409);
    const detached = await request(
      url,
      'PATCH',
      { expected_version: 2, operation: 'detach' },
      owner
    );
    assert.equal(detached.paused, true);
    assert.equal(detached.status, 'prepared');
    assert.equal(detached.has_attachment, false);
    assert.equal(detached.due, progress.due);
    await request(url + '/attachment', 'GET', null, owner, 404);
    const change = {
      expected_version: 3,
      operation: 'progress',
      next_action: '确认面试',
      responsible: '本人',
      status: 'reported',
      due: '下周一',
    };
    const updated = await request(url, 'PATCH', change, owner);
    assert.equal(updated.paused, true);
    assert.equal(updated.status, 'reported');
    assert.equal(updated.due, '下周一');
    assert.equal(updated.agreements.length, 1);
    const [{ changed_at, ...oldAgreement }] = updated.agreements;
    assert.ok(Number.isFinite(Date.parse(changed_at)));
    assert.deepEqual(oldAgreement, {
      due: progress.due,
      next_action: progress.next_action,
      responsible: progress.responsible,
    });
    await request(url, 'PATCH', change, owner, 409);
    const sameDue = await request(
      url,
      'PATCH',
      { ...change, expected_version: 4, next_action: '约时间' },
      owner
    );
    assert.deepEqual(sameDue.agreements, updated.agreements);
    const resumed = await request(
      url,
      'PATCH',
      { ...pause, expected_version: 5, paused: false },
      owner
    );
    assert.equal(resumed.paused, false);
    assert.equal(resumed.next_action, '约时间');
    assert.deepEqual(resumed.agreements, updated.agreements);
    await request(url + '?expected_version=1', 'DELETE', null, owner, 409);
    await request(url + '?expected_version=6', 'DELETE', null, owner, 204);
    assert.equal(
      await db.careerRecord.count({ where: { id: record.record_id } }),
      0
    );
  } finally {
    for (const [k, v] of Object.entries(old))
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    server.close();
  }
};
