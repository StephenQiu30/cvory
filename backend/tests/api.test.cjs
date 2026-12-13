const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const JSZip = require('jszip');
const sharp = require('sharp');
const { createApp } = require('../dist/main');
const { MailService } = require('../dist/core');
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
  const codes = new Map();
  app.get(MailService).send = async (email, code) => codes.set(email, code);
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
            .replace(/^\/resumes\/[a-f0-9]{32}/, '/resumes/{resume_id}')
            .replace(/^\/share\/.+/, '/share/{share_token}')
      );
    if (response.headers.get('content-type')?.includes('application/json'))
      return response.json();
    return response;
  }
  async function login() {
    const email = randomUUID() + '@example.org';
    await request('/auth/otp/send', 'POST', { email });
    await request('/auth/otp/send', 'POST', { email }, null, 429);
    const code = codes.get(email);
    assert.match(code, /^\d{6}$/);
    await request(
      '/auth/otp/verify',
      'POST',
      { email, code: '000000' },
      null,
      400
    );
    const session = await request('/auth/otp/verify', 'POST', { email, code });
    await request('/auth/otp/verify', 'POST', { email, code }, null, 400);
    return session;
  }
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
  assert.equal(new Set(results.map((r) => r.resume.id)).size, 1);
  assert.equal(results.filter((r) => !r.already_claimed).length, 1);
  assert.equal((await request('/resumes', 'GET', null, token)).items.length, 2);
  await request(path, 'GET', null, other, 403);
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
  assert.deepEqual(saved, await writes.find((r) => r.status === 200).json());
  assert.equal(
    (await request(path + '/duplicate', 'POST', {}, token, 201)).version,
    1
  );
  assert.match(
    JSON.stringify(await request(path + '/export/json', 'GET', null, token)),
    /private-contact/
  );
  const share = (enabled) =>
    request(path + '/share', 'PATCH', { enabled }, token);
  const url = '/share/' + (await share(true)).share_token;
  assert.doesNotMatch(JSON.stringify(await request(url)), /private-/);
  await share(false);
  await request(url, 'GET', null, null, 404);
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
          : { ...sample, content: { ...sample.content, basics: portrait } },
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
        assert.doesNotMatch(xml, /private-/);
      }
    }
  }
  await request(path, 'DELETE', null, token);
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
  const operations = Object.entries(specification.paths).flatMap(([p, v]) =>
    Object.keys(v).map((m) => m.toUpperCase() + ' ' + p)
  );
  assert.deepEqual(
    operations.filter((op) => !covered.has(op)),
    []
  );
});
