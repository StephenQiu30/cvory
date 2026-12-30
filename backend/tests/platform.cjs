const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

module.exports = async function checkPlatform({
  request,
  login,
  root,
  member,
  memberToken,
  sample,
  created,
  shareUrl,
  db,
}) {
  const allLogs = {
    search: '',
    page: 1,
    category: 'all',
    result: 'all',
    period: 'all',
  };
  const allResumes = {
    search: created.id,
    page: 1,
    filter: 'all',
  };
  const query = (path, body, expected = 200) =>
    request('/admin/' + path, body ? 'POST' : 'GET', body, root, expected);
  const settings = 'settings/update';
  const revoke = 'resumes/revoke';
  const logs = 'logs/query';
  const resumes = 'resumes/query';
  const sites = [
    ['overview'],
    ['system'],
    [settings, { key: 'registration', enabled: false, revision: 0 }],
    [revoke, { id: created.id, updated_at: created.updated_at }],
    [logs, allLogs],
    [resumes, allResumes],
  ];
  for (const [route, payload] of sites) {
    for (const [token, status] of [
      [null, 401],
      [memberToken, 403],
    ]) {
      await request(
        '/admin/' + route,
        payload ? 'POST' : 'GET',
        payload,
        token,
        status
      );
    }
  }
  const overview = await query('overview');
  assert.ok(
    overview.users >= 2 && overview.admins >= 1 && overview.shared >= 1
  );
  assert.equal(
    overview.resumes,
    overview.templates.reduce((sum, row) => sum + row.total, 0)
  );
  assert.equal(
    (await query(resumes, { ...allResumes, filter: 'active', search: '' }))
      .total,
    overview.resumes
  );
  assert.equal(
    (
      await query(logs, {
        ...allLogs,
        category: 'export',
        period: 'day',
        result: 'success',
      })
    ).total,
    overview.exports
  );
  const first = await query(resumes, { ...allResumes, filter: 'shared' });
  assert.equal(first.total, 1);
  const item = first.resumes[0];
  assert.equal(item.owner, member.email);
  assert.equal(
    (await query(resumes, { ...allResumes, template_id: item.template_id }))
      .total,
    1
  );
  await query(resumes, { ...allResumes, template_id: 'unknown' }, 422);
  assert.deepEqual(Object.keys(item).sort(), [
    'created_at',
    'id',
    'owner',
    'state',
    'template_id',
    'updated_at',
    'version',
  ]);
  assert.equal(
    (await query(resumes, { ...allResumes, filter: 'private' })).total,
    0
  );
  await query(resumes, { ...allResumes, page: 0 }, 422);
  await query(logs, { ...allLogs, category: 'unknown' }, 422);
  const system = await query('system');
  assert.deepEqual(system.checks.map((row) => row.service).sort(), [
    'chromium',
    'github',
    'google',
    'kafka',
    'postgres',
    'print',
    'redis',
    'storage',
  ]);
  assert.ok(
    ['up', 'down'].includes(
      system.checks.find((r) => r.service === 'kafka').status
    )
  );
  assert.ok(
    system.checks
      .filter((row) => row.service !== 'kafka')
      .every((row) => row.status === 'up' || row.status === 'configured')
  );
  assert.doesNotMatch(
    JSON.stringify(system),
    /fixture-secret|postgresql:|redis:|127\.0\.0\.1|password/i
  );
  assert.equal(system.settings.length, 3);
  await query(settings, { key: 'danger', enabled: false, revision: 0 }, 422);
  const save = (setting, expected) => query(settings, setting, expected);
  for (const setting of system.settings) {
    assert.equal(setting.enabled, true);
    const disabled = await save({ ...setting, enabled: false });
    try {
      assert.equal(disabled.revision, setting.revision + 1);
      await save({ ...setting, enabled: false }, 409);
      if (setting.key === 'registration') {
        await login(randomUUID(), 'google', 503);
        const account = await db.user.findUnique({ where: { id: member.id } });
        const returning = await login(account.identity.slice(7), 'github');
        assert.equal(returning.user.id, member.id);
      } else if (setting.key === 'sharing') {
        await request(shareUrl, 'GET', null, null, 503);
        await request(
          '/resumes/' + created.id + '/share',
          'PATCH',
          { enabled: true },
          memberToken,
          503
        );
      } else {
        await request('/export/pdf', 'POST', sample, null, 503);
        await request(
          '/resumes/' + created.id + '/export/docx',
          'POST',
          null,
          memberToken,
          503
        );
      }
    } finally {
      await save({ ...disabled, enabled: true });
    }
  }
  await request(shareUrl);
  const payload = { id: item.id, updated_at: item.updated_at };
  await query(
    revoke,
    { ...payload, updated_at: new Date(0).toISOString() },
    409
  );
  assert.deepEqual(await query(revoke, payload), { revoked: true });
  await query(revoke, payload, 409);
  await request(shareUrl, 'GET', null, null, 404);
  assert.equal(
    (await query(resumes, { ...allResumes, filter: 'private' })).total,
    1
  );
  const ownerDetail = await request(
    '/resumes/' + created.id,
    'GET',
    null,
    memberToken
  );
  assert.equal(ownerDetail.share_token, null);
  assert.equal(
    ownerDetail.content.basics.full_name,
    sample.content.basics.full_name
  );
  const actions = await query(logs, {
    ...allLogs,
    category: 'management',
    result: 'success',
    search: created.id,
    period: 'day',
  });
  assert.equal(actions.total, 1);
  assert.equal(actions.logs[0].action, 'revoke_share');
  const failures = await query(logs, {
    ...allLogs,
    category: 'auth',
    result: 'failed',
    search: member.email,
  });
  assert.ok(
    failures.logs.some((e) => e.action === 'access_denied' && e.status === 403)
  );
  const blocked = await query(logs, {
    ...allLogs,
    category: 'business',
    result: 'failed',
    search: 'export',
  });
  assert.ok(
    blocked.logs.some((e) => e.status === 503 && e.action === 'export')
  );
  const errorLog = await query(logs, {
    ...allLogs,
    category: 'system',
    result: 'failed',
    search: '/api/share/',
  });
  assert.ok(
    errorLog.logs.some(
      (e) => e.status === 503 && e.endpoint === 'GET /api/share/:token'
    )
  );
  const page = await query(logs, allLogs);
  assert.ok(page.total > 20);
  assert.equal(page.logs.length, 20);
  const next = await query(logs, { ...allLogs, page: 2 });
  assert.ok(next.logs.length);
  for (const fragment of [
    shareUrl.split('/').pop(),
    memberToken,
    root,
    'private-contact',
    sample.title,
    'fixture-secret',
  ]) {
    assert.equal(
      JSON.stringify([
        overview,
        first,
        actions,
        failures,
        blocked,
        errorLog,
        page,
        next,
      ]).includes(fragment),
      false
    );
  }
};
