const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const JSZip = require('jszip');
const sharp = require('sharp');
const { createApp } = require('../dist/main');
const { PrismaService } = require('../dist/core');
const {
  extractPdfText: pdfText,
  OPENAPI_SPECIFICATION: specification,
} = require('../dist/common');
const { AvatarsService } = require('../dist/modules/uploads');
const sample = {
  title: '项目/简历',
  template_id: 'classic-single',
  contract_version: 1,
  content: {
    basics: {
      full_name: '林杉',
      email: 'lin@example.org',
      wechat: 'private-contact',
      visible_optional_fields: [],
      avatar_alignment: 'hidden',
      avatar_url: 'private-photo',
      custom_fields: [
        { id: 'c', label: '私有', value: 'private-field', visible: false },
      ],
    },
    sections: [
      { id: 'private-section', title: '隐藏', type: 'skills', visible: false },
      {
        id: 'work',
        title: '工作经历',
        type: 'work',
        items: [
          {
            id: 'item',
            title: '工程师',
            department: '',
            content_html:
              '<ol start="4"><li><strong>交付</strong></li></ol><p><a href="https://example.org/cv">作品</a></p>',
          },
        ],
      },
    ],
  },
};
test('Nest HTTP contract with PostgreSQL, Redis, Chromium and MinIO', async (t) => {
  assert.equal(
    process.env.APP_ENV,
    'test',
    'Run only with isolated APP_ENV=test services'
  );
  for (const k of [
    'DATABASE_URL',
    'REDIS_URL',
    'S3_ENDPOINT_URL',
    'S3_BUCKET',
    'FRONTEND_INTERNAL_URL',
  ])
    assert.ok(process.env[k], k);
  const app = await createApp();
  t.after(() => app.close());
  require('./oauth.cjs')(app);
  const db = app.get(PrismaService);
  await app.listen(0, '127.0.0.1');
  const base = (await app.getUrl()) + '/api';
  const covered = new Set();
  async function request(path, method = 'GET', body, token, status = 200) {
    const headers = {};
    if (token) headers.authorization = 'Bearer ' + token;
    if (body && !(body instanceof FormData)) {
      headers['content-type'] = 'application/json';
      body = JSON.stringify(body);
    }
    const response = await fetch(base + path, { method, body, headers });
    if (response.status !== status)
      assert.fail(
        method +
          ' ' +
          path +
          ': ' +
          response.status +
          ' ' +
          (await response.text()).slice(0, 250)
      );
    if (status < 300)
      covered.add(
        method +
          ' /api' +
          path
            .split('?')[0]
            .replace(/^\/agent\/runs\/[a-f0-9-]+/, '/agent/runs/{run_id}')
            .replace(
              /^\/career\/(copies|documents)\/[a-f0-9-]+/,
              '/career/$1/{resume_id}'
            )
            .replace(
              /^\/career\/records\/[a-f0-9-]+/,
              '/career/records/{record_id}'
            )
            .replace(/^\/resumes\/[a-f0-9]{32}/, '/resumes/{resume_id}')
            .replace(/^\/share\/.+/, '/share/{share_token}')
      );
    if (response.headers.get('content-type')?.includes('application/json'))
      return response.json();
    return response;
  }
  async function login(code = randomUUID(), provider = 'github', status = 200) {
    const { state, proof, url } = await request('/auth/oauth/start', 'POST', {
      provider,
    });
    assert.equal(new URL(url).searchParams.get('state'), state);
    assert.equal(
      new URL(url).searchParams.get('code_challenge_method'),
      'S256'
    );
    assert(!url.includes(proof));
    const exchange = { code, state, proof };
    await request(
      '/auth/oauth/exchange',
      'POST',
      { ...exchange, proof: 'x'.repeat(43) },
      null,
      400
    );
    const result = await request(
      '/auth/oauth/exchange',
      'POST',
      exchange,
      null,
      status
    );
    await request('/auth/oauth/exchange', 'POST', exchange, null, 400);
    return result;
  }
  assert.deepEqual(await request('/auth/providers'), {
    github: true,
    google: true,
  });
  const credentials = {
    email: randomUUID() + '@example.org',
    password: 'fixture-' + randomUUID(),
  };
  const registered = await request(
    '/auth/password/register',
    'POST',
    credentials
  );
  assert.equal(registered.user.provider, 'password');
  await request('/auth/me', 'PATCH', { display_name: '访客' }, null, 401);
  await request(
    '/auth/me',
    'PATCH',
    { display_name: 'a'.repeat(33) },
    registered.access_token,
    422
  );
  const profile = await request(
    '/auth/me',
    'PATCH',
    { display_name: '  林舟  ' },
    registered.access_token
  );
  assert.deepEqual(profile, { ...registered.user, display_name: '林舟' });
  assert.deepEqual(
    await request('/auth/me', 'GET', null, registered.access_token),
    profile
  );
  const passwordSession = await request(
    '/auth/password/login',
    'POST',
    credentials
  );
  assert.equal(passwordSession.user.id, registered.user.id);
  assert.deepEqual(passwordSession.user, profile);
  assert.deepEqual(
    await request(
      '/auth/me',
      'PATCH',
      { display_name: '' },
      passwordSession.access_token
    ),
    registered.user
  );
  await request(
    '/auth/logout',
    'POST',
    { refresh_token: passwordSession.refresh_token },
    passwordSession.access_token
  );
  await request('/auth/otp/send', 'POST', {}, null, 404);
  await request(
    '/auth/oauth/start',
    'POST',
    { provider: 'unknown' },
    null,
    422
  );
  const adminCode = randomUUID(),
    targetCode = randomUUID();
  const admin = await login(adminCode, 'google');
  const target = await login(targetCode);
  await require('./career.cjs')({
    request,
    app,
    credentials,
    owner: registered.access_token,
    other: target.access_token,
    base,
    sample,
    db,
  });
  await login(targetCode, 'google', 400);
  const query = { search: target.user.email, page: 1 };
  const users = '/admin/users/query',
    change = '/admin/users/action';
  await request(users, 'POST', query, null, 401);
  await request(users, 'POST', query, target.access_token, 403);
  await request(
    change,
    'POST',
    { id: target.user.id, action: 'promote' },
    target.access_token,
    403
  );
  await db.user.update({
    where: { id: admin.user.id },
    data: { role: 'admin' },
  });
  const root = (await login(adminCode, 'google')).access_token;
  await request(
    change,
    'POST',
    { id: admin.user.id, action: 'disable' },
    root,
    403
  );
  const manage = (action) =>
    request(change, 'POST', { id: target.user.id, action }, root);
  assert.equal((await manage('disable')).disabled, true);
  await request('/auth/me', 'GET', null, target.access_token, 401);
  await login(targetCode, 'github', 403);
  assert.equal(
    (await request(users, 'POST', { ...query, filter: 'disabled' }, root))
      .total,
    1
  );
  assert.equal(
    (await request(users, 'POST', { ...query, filter: 'active' }, root)).total,
    0
  );
  await manage('enable');
  await request(
    '/auth/refresh',
    'POST',
    { refresh_token: target.refresh_token },
    null,
    401
  );
  assert.equal((await manage('promote')).role, 'admin');
  const promoted = await login(targetCode);
  assert.equal(
    (await request(users, 'POST', query, promoted.access_token)).total,
    1
  );
  assert.equal(
    (await request(users, 'POST', { ...query, filter: 'admin' }, root)).total,
    1
  );
  await manage('demote');
  await request(users, 'POST', query, promoted.access_token, 401);
  const current = await login(targetCode);
  await manage('revoke');
  await request('/auth/me', 'GET', null, current.access_token, 401);
  const directory = await request(users, 'POST', query, root);
  assert.equal(directory.users[0].role, 'user');
  assert.ok(
    directory.events.some(
      (e) => e.action === 'revoke' && e.target === target.user.email
    )
  );
  assert.equal((await request('/health')).contract_version, 1);
  assert.equal((await request('/health/ready')).status, 'ready');
  assert.deepEqual(await request('/openapi.json'), specification);
  await request('/auth/me', 'GET', null, null, 401);
  const a = await login(),
    other = (await login()).access_token;
  const session = await request('/auth/refresh', 'POST', {
    refresh_token: a.refresh_token,
  });
  await request(
    '/auth/refresh',
    'POST',
    { refresh_token: a.refresh_token },
    null,
    401
  );
  const token = session.access_token;
  assert.deepEqual(await request('/auth/me', 'GET', null, token), a.user);
  await request(
    '/resumes',
    'POST',
    { ...sample, contract_version: 2 },
    token,
    400
  );
  await request(
    '/resumes',
    'POST',
    { ...sample, content: { basics: { full_name: '长'.repeat(81) } } },
    token,
    422
  );
  const created = await request('/resumes', 'POST', sample, token, 201);
  const path = '/resumes/' + created.id;
  const claim = () =>
    request(
      '/resumes/claim',
      'POST',
      { ...sample, client_draft_id: 'draft' },
      token
    );
  const results = await Promise.all([claim(), claim(), claim()]);
  for (const { resume } of results)
    assert.equal(resume.content.sections[1].items[0].department, '');
  assert.equal(new Set(results.map((r) => r.resume.id)).size, 1);
  assert.equal(results.filter((r) => !r.already_claimed).length, 1);
  assert.equal((await request('/resumes', 'GET', null, token)).items.length, 2);
  await request(path, 'GET', null, other, 403);
  await request(path, 'GET', null, root, 403);
  const update = async (size) =>
    fetch(base + path, {
      method: 'PUT',
      headers: {
        authorization: 'Bearer ' + token,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        ...sample,
        expected_version: 1,
        content: { ...sample.content, style_overrides: { font_size_pt: size } },
      }),
    });
  const writes = await Promise.all([update(10), update(12)]);
  assert.deepEqual(writes.map((r) => r.status).sort(), [200, 409]);
  covered.add('PUT /api/resumes/{resume_id}');
  const conflict = (await writes.find((r) => r.status === 409).json()).detail;
  assert.equal(conflict.current_version, 2);
  assert.equal(conflict.code, 'VERSION_CONFLICT');
  const saved = await request(path, 'GET', null, token);
  assert.equal(saved.content.sections[1].items[0].department, '');
  assert.deepEqual(saved, await writes.find((r) => r.status === 200).json());
  assert.equal(
    (await request(path + '/duplicate', 'POST', {}, token, 201)).version,
    1
  );
  assert.match(JSON.stringify(saved), /private-contact/);
  await request(path + '/export/json', 'GET', null, token, 404);
  const share = (enabled) =>
    request(path + '/share', 'PATCH', { enabled }, token);
  const url = '/share/' + (await share(true)).share_token;
  assert.doesNotMatch(JSON.stringify(await request(url)), /private-/);
  await share(false);
  await request(url, 'GET', null, null, 404);
  await t.test(
    'platform access, logs, settings and share revocation',
    async () => {
      const shareUrl = '/share/' + (await share(true)).share_token;
      await require('./platform.cjs')({
        request,
        login,
        root,
        member: a.user,
        memberToken: token,
        sample,
        created,
        shareUrl,
        db,
      });
    }
  );
  const second = '/share/' + (await share(true)).share_token;
  function file(data, name) {
    const f = new FormData();
    f.append('file', new Blob([data]), name);
    return f;
  }
  assert.equal(
    (await request('/resumes/import', 'POST', file('林杉', 'cv.txt'))).text,
    '林杉'
  );
  await request('/resumes/import', 'POST', file('{}', 'cv.json'), null, 415);
  await request('/uploads/avatar', 'POST', file('bad', 'bad.png'), token, 400);
  const image = await sharp({
    create: { width: 800, height: 600, channels: 3, background: 'red' },
  })
    .png()
    .toBuffer();
  const avatar = await request(
    '/uploads/avatar',
    'POST',
    file(image, 'sample.png'),
    token
  );
  const patchAvatar = (avatar_key, status = 200) =>
    request(
      '/auth/me',
      'PATCH',
      { display_name: '', avatar_key },
      token,
      status
    );
  await patchAvatar('avatars/other/' + 'a'.repeat(32) + '.webp', 422);
  assert.equal((await patchAvatar(avatar.key)).avatar_url, avatar.url);
  assert.equal(
    (await request('/auth/me', 'PATCH', { display_name: '林舟' }, token))
      .avatar_url,
    avatar.url
  );
  assert.equal(
    (await request('/auth/me', 'GET', undefined, token)).avatar_url,
    avatar.url
  );
  assert.equal((await patchAvatar('')).avatar_url, undefined);
  const webp = await app.get(AvatarsService).resolveForPrint(avatar.url);
  assert.equal(
    (await sharp(Buffer.from(webp.split(',')[1], 'base64')).metadata()).width,
    512
  );
  await request(
    '/export/pdf',
    'POST',
    {
      ...sample,
      content: {
        basics: { avatar_url: 'https://example.org/unavailable.webp' },
      },
    },
    null,
    424
  );
  const portrait = {
    ...sample.content.basics,
    phone: '13800000000',
    avatar_alignment: 'left',
    avatar_url: avatar.url,
  };
  for (const ext of ['pdf', 'png', 'docx']) {
    await request(
      '/export/' + ext,
      'POST',
      { ...sample, contract_version: 2 },
      null,
      400
    );
    await request(path + '/export/' + ext, 'POST', null, other, 403);
    for (const owned of [true, false]) {
      const response = await request(
        (owned ? path : '') + '/export/' + ext,
        'POST',
        owned
          ? undefined
          : {
              ...sample,
              content: {
                ...sample.content,
                basics: portrait,
                style_overrides: { font_size_pt: 12 },
              },
            },
        owned ? token : null
      );
      assert.equal(response.headers.get('cache-control'), 'no-store');
      assert.ok(
        response.headers
          .get('content-disposition')
          .endsWith(encodeURIComponent('项目_简历.' + ext))
      );
      const data = Buffer.from(await response.bytes());
      if (ext === 'pdf') {
        const text = await pdfText(data);
        assert.match(text, /林杉/);
        assert.doesNotMatch(text, /private-/);
      }
      if (ext === 'png')
        assert.equal((await sharp(data).metadata()).format, 'png');
      if (ext === 'docx') {
        const zip = await JSZip.loadAsync(data);
        const xml = await zip.file('word/document.xml').async('string');
        for (const tag of [
          '林杉',
          '交付',
          'w:hyperlink',
          'w:numPr',
          'w:b',
          'w:pgSz',
        ])
          assert.ok(xml.includes(tag), tag);
        assert.equal(xml.includes('<w:tbl>'), !owned);
        if (!owned) {
          // A full-width marker needs more than 12 pt before the list tab.
          const hanging = Number(xml.match(/w:hanging="(\d+)"/)?.[1]);
          assert.ok(hanging > 12 * 20);
          const phone = xml.indexOf('13800000000');
          const email = xml.indexOf('lin@example.org');
          const between = xml.slice(phone, email);
          const space = between.search(/<w:t[^>]*> +<\/w:t>/);
          assert.ok(space > 0 && space < between.indexOf('<w:drawing>'));
        }
        assert.doesNotMatch(xml, /private-/);
      }
    }
  }
  for (const query of [
    '',
    '?expected_version=0',
    '?expected_version=1.5',
    '?expected_version=2147483648',
  ])
    await request(path + query, 'DELETE', null, token, 422);
  await request(path + '?expected_version=1', 'DELETE', null, token, 409);
  assert.equal(
    (await request(path, 'GET', null, token)).version,
    saved.version
  );
  await request(second);
  await request(
    path + '?expected_version=' + saved.version,
    'DELETE',
    null,
    token
  );
  await request(second, 'GET', null, null, 404);
  await request(path, 'GET', null, token, 410);
  await request(
    '/auth/logout',
    'POST',
    { refresh_token: session.refresh_token },
    token
  );
  await request('/auth/me', 'GET', null, token, 401);
  await request(
    '/auth/refresh',
    'POST',
    { refresh_token: session.refresh_token },
    null,
    401
  );
  await require('./boss.cjs')({ app, request });
  const operations = Object.entries(specification.paths).flatMap(([p, v]) =>
    Object.keys(v).map((m) => m.toUpperCase() + ' ' + p)
  );
  assert.deepEqual(
    operations.filter((op) => !covered.has(op)),
    []
  );
});
