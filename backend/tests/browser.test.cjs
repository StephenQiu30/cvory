const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { chromium } = require('playwright');
const { createApp } = require('../dist/main');
const { MailService } = require('../dist/core');
test('browser import, sign in, claim, edit, share, revoke and download', async (t) => {
  assert.equal(process.env.APP_ENV, 'test');
  const origin = process.env.FRONTEND_INTERNAL_URL;
  assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
  process.env.FRONTEND_ORIGIN = origin;
  const app = await createApp();
  t.after(() => app.close());
  let code;
  app.get(MailService).send = async (_, value) => {
    code = value;
  };
  await app.listen(Number(process.env.BACKEND_PORT || 3001), '127.0.0.1');
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const p = await browser.newPage({ viewport: { width: 1440, height: 980 } });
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
  await p.locator('#auth-email').fill(randomUUID() + '@example.org');
  await click('获取验证码');
  await p.locator('#auth-otp').waitFor();
  await p.locator('#auth-otp').fill(code);
  const claim = p.waitForResponse(
    (r) => r.url().endsWith('/resumes/claim') && r.request().method() === 'POST'
  );
  await click('验证并继续');
  assert.equal((await claim).status(), 200);
  const save = p.waitForResponse((r) => r.request().method() === 'PUT');
  await p.locator('#basics-name').fill('林杉甲');
  assert.equal((await save).status(), 200);
  await p.getByRole('button', { name: '更多文档操作' }).click();
  await click('分享');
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
});
