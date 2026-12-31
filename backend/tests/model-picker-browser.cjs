const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

// Render the real authorization dialog against fictional policies. No model is
// required, and even an accidental form submission must never reach a worker.
module.exports = async function modelPickerBrowser({
  browser,
  origin,
  base,
  session,
  width,
}) {
  assert.equal(process.env.APP_ENV, 'test');
  assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.match(base, /^http:\/\/127\.0\.0\.1:\d+\/api$/);
  const touch = width < 800;
  const page = await browser.newPage({
    viewport: { width, height: 900 },
    hasTouch: touch,
    isMobile: touch,
  });
  page.setDefaultTimeout(10000);
  const role = (type, name) => page.getByRole(type, { name, exact: true });
  const activate = (locator) => (touch ? locator.tap() : locator.click());
  const primary = 'fixture-default';
  const alternate = 'fixture-alternative';
  const previews = [];
  const writes = [];
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  try {
    await page.route(base + '/agent/**', async (route) => {
      const request = route.request();
      const path = request.url().slice(base.length);
      if (request.method() === 'POST' && path === '/agent/consents') {
        const input = request.postDataJSON();
        const consent_id = randomUUID();
        previews.push({ input, consent_id });
        return route.fulfill({
          json: {
            consent_id,
            expires_at: new Date(Date.now() + 900000).toISOString(),
            input,
            policy: {
              revision: 'a'.repeat(64),
              recipient: 'http://127.0.0.1',
              model: input.model ?? primary,
              ...(previews.length > 1 ? { models: [primary, alternate] } : {}),
              max_cost_micros: 0,
              retention_seconds: 900,
              max_input_bytes: 2048,
              local_writing: true,
            },
          },
        });
      }
      if (['GET', 'OPTIONS'].includes(request.method()))
        return route.continue();
      writes.push(request.method() + ' ' + path);
      return route.fulfill({ status: 204 });
    });
    await page.addInitScript(
      ({ origin, session }) => {
        if (location.origin === origin)
          localStorage.setItem('cvory:v1:auth', JSON.stringify(session));
      },
      { origin, session }
    );
    await page.goto(origin + '/career');
    await role('switch', '显示辅助').waitFor();
    await activate(role('tab', '方向'));
    const source = '希望从事门店运营';
    await role('textbox', '感兴趣的方向').fill(source);
    const preview = role('button', '预览 · 梳理下一步');
    const dialog = role('dialog', '梳理下一步');
    const picker = (model) => role('combobox', '选择模型，当前为 ' + model);
    const revokeOn = async (target) => {
      const url = base + '/agent/runs/' + previews.at(-1).consent_id;
      await Promise.all([
        page.waitForResponse(
          (r) => r.url() === url && r.request().method() === 'DELETE'
        ),
        activate(target),
      ]);
    };
    const cancel = async () => {
      await revokeOn(dialog.getByRole('button', { name: '取消' }));
      await dialog.waitFor({ state: 'hidden' });
    };

    await activate(preview);
    await dialog.getByText(primary, { exact: true }).waitFor();
    assert.equal(await dialog.getByRole('combobox').count(), 0);
    await cancel();
    await activate(preview);
    await activate(picker(primary));
    const list = role('listbox', '可用模型');
    await list.waitFor();
    assert.equal(await list.getByRole('option').count(), 2);
    await revokeOn(role('option', alternate));
    await picker(alternate).waitFor();
    assert.equal(await role('button', '确认并运行一次').isEnabled(), true);
    assert.equal(previews.length, 3);
    assert.deepEqual(previews[2].input, {
      ...previews[1].input,
      model: alternate,
    });
    assert.equal(previews[2].input.source, source);
    await cancel();
    assert.deepEqual(
      writes,
      previews.map(({ consent_id }) => 'DELETE /agent/runs/' + consent_id)
    );
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
};
