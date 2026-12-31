const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { chromium } = require('playwright');
const { createApp } = require('../dist/main');

test('browser import, sign in, claim, edit, share, revoke and download', async (t) => {
  assert.equal(process.env.APP_ENV, 'test');
  const origin = process.env.FRONTEND_INTERNAL_URL;
  assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
  process.env.FRONTEND_ORIGIN = origin;
  const app = await createApp();
  t.after(() => app.close());
  require('./oauth.cjs')(app);
  await app.listen(Number(process.env.BACKEND_PORT || 3001), '127.0.0.1');
  await t.test(
    'file imports accept only the configured local origin and its same-port alias',
    async () => {
      const { frontendOrigins } = require('../dist/config');
      const alias = origin.replace('127.0.0.1', 'localhost');
      assert.deepEqual(frontendOrigins(alias), [alias, origin]);
      for (const site of [
        'https://cv.example.org',
        'https://localhost.example.org',
      ])
        assert.deepEqual(frontendOrigins(site), [site]);
      for (const candidate of [
        origin,
        alias,
        'http://localhost:23456',
        alias.replace('http:', 'https:'),
        'https://example.org',
        'null',
      ]) {
        const response = await fetch(
          (await app.getUrl()) + '/api/resumes/import',
          {
            method: 'OPTIONS',
            headers: {
              Origin: candidate,
              'Access-Control-Request-Method': 'POST',
            },
          }
        );
        assert.equal(
          response.headers.get('access-control-allow-origin'),
          candidate === origin || candidate === alias ? candidate : null
        );
      }
    }
  );
  const browser = await chromium.launch();
  t.after(() => browser.close());
  for (const width of [1440, 390]) {
    await t.test(
      'home preview and independent Markdown and Word drafts at ' +
        width +
        'px',
      () => require('./landing.cjs')(browser, origin, width)
    );
  }
  await t.test('Google sign-in and administrator controls', () =>
    require('./admin.cjs')(app, browser, origin)
  );
  await t.test('sign in from home and continue a personal resume', () =>
    require('./resume-library.cjs')(browser, origin)
  );
  const context = await browser.newContext({
    viewport: { width: 1440, height: 980 },
  });
  const p = await context.newPage();
  p.setDefaultTimeout(10000);
  const click = (name) => p.getByText(name, { exact: true }).first().click();
  for (const route of ['docs', 'redoc']) {
    await p.goto((await app.getUrl()) + '/api/' + route);
    await p
      .getByText(/CVory API/)
      .first()
      .waitFor();
  }
  await p.goto(origin + '/resumes');
  await click('新建简历');
  await click('导入简历');
  await p.locator('#resume-import-file').setInputFiles({
    name: '林杉.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(
      '林杉\nlin@example.org\n工作经历\n虚构公司\n完成产品测试'
    ),
  });
  await click('识别并预览');
  await click('创建并编辑');
  await p.waitForURL('**/resume/*');
  await p.getByRole('button', { name: '更多文档操作' }).click();
  await click('登录同步');
  await p
    .context()
    .route('https://github.com/login/oauth/authorize**', (route) => {
      const url = new URL(route.request().url());
      const callback = new URL(url.searchParams.get('redirect_uri'));
      callback.searchParams.set('code', randomUUID());
      callback.searchParams.set('state', url.searchParams.get('state'));
      return route.fulfill({
        status: 302,
        headers: { location: callback.href },
      });
    });
  await p
    .getByRole('dialog')
    .getByRole('button', { name: '使用 Google 登录' })
    .waitFor();
  assert.equal(
    await p
      .getByRole('dialog')
      .getByRole('button', { name: '使用 Google 登录' })
      .count(),
    1
  );
  const claim = p.waitForResponse(
    (r) => r.url().endsWith('/resumes/claim') && r.request().method() === 'POST'
  );
  await p.getByRole('button', { name: '使用 GitHub 登录' }).click();
  assert.equal((await claim).status(), 200);
  const save = p.waitForResponse((r) => r.request().method() === 'PUT');
  await p.locator('#basics-name').fill('林杉甲');
  assert.equal((await save).status(), 200);
  await p.getByRole('button', { name: '分享', exact: true }).click();
  await p.locator('#share-enabled').click();
  const url = await p.getByLabel('只读分享链接', { exact: true }).inputValue();
  const visitor = await browser.newPage({
    viewport: { width: 390, height: 844 },
  });
  await visitor.goto(url);
  await visitor
    .getByText('林杉甲', { exact: true })
    .first()
    .waitFor({ timeout: 10000 });
  const revoke = p.waitForResponse((r) => r.request().method() === 'PATCH');
  await p.locator('#share-enabled').click();
  assert.equal((await revoke).status(), 200);
  const revoked = visitor.waitForResponse((r) =>
    r.url().includes('/api/share/')
  );
  await visitor.reload();
  assert.equal((await revoked).status(), 404);
  // A local record without an owner must never be adopted or uploaded by a signed-in account.
  await p.evaluate(() => {
    const key = 'cvory:v1:drafts';
    const [draft] = JSON.parse(localStorage.getItem(key));
    if (!draft.remote_id || !draft.owner_id)
      throw new Error('Missing claimed draft');
    delete draft.owner_id;
    draft.title = '未归属的本机修改';
    draft.pending_sync = 'unowned';
    localStorage.setItem(key, JSON.stringify([draft]));
  });
  const writes = [];
  p.on('request', (req) => {
    if (req.method() === 'PUT') writes.push(req.url());
  });
  const loaded = p.waitForResponse(
    (r) =>
      r.request().method() === 'GET' &&
      /\/api\/resumes\/[a-f0-9]{32}$/.test(r.url())
  );
  await p.goto(origin + '/resumes');
  assert.equal((await loaded).status(), 200);
  await p.getByRole('button', { name: '账号菜单' }).click();
  await p.getByRole('menuitem', { name: '我的账号' }).waitFor();
  assert.equal(await p.locator('a[href^="/admin"]').count(), 0);
  await p.keyboard.press('Escape');
  const direct = await context.newPage();
  direct.setDefaultTimeout(10000);
  const adminRequests = [];
  direct.on('request', (req) => {
    if (req.url().includes('/api/admin/')) adminRequests.push(req.url());
  });
  for (const route of [
    '/admin',
    '/admin/users',
    '/admin/resumes',
    '/admin/logs',
    '/admin/system',
  ]) {
    await direct.goto(origin + route);
    await direct.getByText('仅管理员可访问').waitFor();
    assert.deepEqual(adminRequests, []);
    assert.equal(await direct.getByRole('table').count(), 0);
  }
  await direct.close();
  await p.getByText('林杉甲', { exact: true }).first().waitFor();
  assert.equal(
    await p.getByText('未归属的本机修改', { exact: true }).count(),
    0
  );
  assert.deepEqual(writes, []);
  const records = await p.evaluate(() =>
    JSON.parse(localStorage.getItem('cvory:v1:drafts'))
  );
  const isolated = records.find((draft) => draft.pending_sync === 'unowned');
  assert.equal(isolated.title, '未归属的本机修改');
  assert.equal(isolated.owner_id, undefined);
  assert.equal(
    records.filter(
      (draft) => draft.owner_id && draft.remote_id === isolated.remote_id
    ).length,
    1
  );
  for (const name of ['PDF 文档', 'Word 文档', 'PNG 图片']) {
    await p.getByRole('button', { name: '下载简历' }).first().click();
    const download = p.waitForEvent('download');
    await p.getByRole('menuitem', { name: new RegExp(name) }).click();
    const d = await download;
    assert.ok(require('fs').statSync(await d.path()).size > 100);
  }
  await t.test('authoring and version protection', async (t) => {
    await require('./authoring.cjs')(t, browser, origin, p, isolated.remote_id);
  });
  await t.test(
    'template library: edit, switch, reopen and export',
    async (t) => {
      await require('./template-library.cjs')(t, browser, origin);
    }
  );
  await t.test(
    'manual career path, version conflicts and history without a model',
    async () => {
      const previous = process.env.CAREER_RETENTION_DAYS;
      process.env.CAREER_RETENTION_DAYS = '30';
      try {
        const base = (await app.getUrl()) + '/api';
        const response = await fetch(base + '/auth/password/register', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            email: randomUUID() + '@example.org',
            password: 'fixture-' + randomUUID(),
          }),
        });
        assert.ok(response.ok);
        const session = await response.json();
        for (const width of [1280, 390]) {
          const options = { browser, origin, base, session, width };
          await require('./career-browser.cjs')(options);
          await require('./assistant-browser.cjs')(options);
          await require('./model-picker-browser.cjs')(options);
        }
      } finally {
        if (previous === undefined) delete process.env.CAREER_RETENTION_DAYS;
        else process.env.CAREER_RETENTION_DAYS = previous;
      }
    }
  );
  for (const width of [1360, 390]) {
    await t.test(
      'local job matching and manual handoff at ' + width + 'px',
      () => require('./boss-browser.cjs')(browser, width)
    );
    await t.test(
      'BOSS simulated permissions, actions and cancellation at ' + width + 'px',
      () => require('./boss-channel-browser.cjs')(browser, width)
    );
  }
});
