const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { chromium } = require('playwright');
const fs = require('node:fs/promises');
const path = require('node:path');
const { fixture } = require('./boss-adapter.cjs');

async function exercise(browser, width) {
  assert.equal(process.env.APP_ENV, 'test');
  const origin = process.env.FRONTEND_INTERNAL_URL,
    base =
      process.env.NEXT_PUBLIC_API_BASE_URL ||
      'http://127.0.0.1:' + (process.env.BACKEND_PORT || 3001) + '/api';
  assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.match(base, /^http:\/\/127\.0\.0\.1:\d+\/api$/);
  const fixtureServer = await fixture();
  const mobile = width < 800;
  const context = await browser.newContext({
    viewport: { width, height: mobile ? 844 : 960 },
    hasTouch: mobile,
    isMobile: mobile,
  });
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url());
    return url.origin === origin || url.origin === new URL(base).origin
      ? route.continue()
      : route.abort();
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 120)));
  page.on('request', (r) => {
    if (new URL(r.url()).hostname.endsWith('zhipin.com'))
      errors.push('unexpected platform call');
  });
  page.setDefaultTimeout(9000);
  const button = (name, p = page) =>
    p.getByRole('button', { name, exact: true });
  const field = (name) => page.getByRole('textbox', { name, exact: true });
  const press = async (target) => {
    await target.scrollIntoViewIfNeeded();
    if (mobile) await target.tap();
    else {
      await target.focus();
      await target.press('Enter');
    }
  };
  const click = async (label, p) => press(button(label, p));
  const tab = async (name) =>
    press(page.getByRole('tab', { name, exact: true }));
  const expanded = 'BOSS 直聘 · 模拟环境 · 授权与执行';
  const connect = 'BOSS 直聘 · 模拟环境 · 连接渠道';
  async function capture(label) {
    if (process.env.CAREER_CAPTURE_DIR) {
      await fs.mkdir(process.env.CAREER_CAPTURE_DIR, { recursive: true });
      await page.screenshot({
        path: path.join(
          process.env.CAREER_CAPTURE_DIR,
          'channel-' + width + '-' + label + '.png'
        ),
        animations: 'disabled',
      });
    }
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth + 1
      ),
      false
    );
  }
  const api = async (route, body, token) => {
    const res = await fetch(base + route, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: 'Bearer ' + token } : {}),
      },
      body: JSON.stringify(body),
    });
    assert.ok(res.ok, route + ' ' + res.status);
    return res.json();
  };
  try {
    const session = await api('/auth/password/register', {
      email: randomUUID() + '@example.org',
      password: 'fiction-' + randomUUID(),
    });
    const file = await api(
      '/resumes',
      {
        title: '虚构林杉',
        template_id: 'classic-single',
        contract_version: 1,
        content: { basics: { full_name: '虚构林杉' }, sections: [] },
      },
      session.access_token
    );
    await page.goto(origin + '/career');
    await page.evaluate(
      (s) => localStorage.setItem('cvory:v1:auth', JSON.stringify(s)),
      session
    );
    await page.goto(origin + '/career?resume=' + file.id);
    // The guest journey is replaced when the signed-in account is restored.
    await button(connect).waitFor();
    // This import is intentionally untrusted. It may only enter the current page
    // after explicit review, and cannot grant any platform capability.
    await click('浏览器单岗投递');
    const marker = page.locator('[data-cvory-screening]');
    await marker.waitFor();
    const accept = await marker.evaluate(
      (el) =>
        !el.dispatchEvent(
          new CustomEvent('cvory:boss-import', {
            detail: JSON.stringify([
              {
                ref: 'web-8',
                company: '虚构山川',
                role: '后端研发',
                city: '杭州',
                salary: '28-35K',
                team: '',
                jd: 'Java 开发',
                event: 'detail',
                at: Date.now(),
              },
            ]),
            cancelable: true,
            bubbles: true,
          })
        )
    );
    assert.equal(accept, true);
    await click('确认加入本页');
    await click('从候选中选择');
    await click('比较经历');
    await tab('投递准备');
    await field('联系草稿').fill('您好，请问团队的职责？');
    await click('核对并选用 虚构林杉 · v1');
    await button('取消选择附件').waitFor();
    await click('加入投递清单');
    await page
      .getByText(/投递清单 · 1/)
      .first()
      .waitFor();
    await tab('经历与岗位');
    await click('浏览器单岗投递');
    await press(page.getByRole('combobox', { name: '用于人工对照的简序稿件' }));
    await press(
      page.getByRole('option', { name: /虚构山川.*web-8.*虚构林杉/ })
    );
    const proposal = JSON.parse(
      await marker.getAttribute('data-cvory-screening')
    );
    assert.equal(proposal.material.version, 1);
    assert.equal(proposal.material.ref, 'web-8');
    assert.equal(proposal.material.title, '虚构林杉');
    assert.doesNotMatch(
      JSON.stringify(proposal),
      /团队的职责|access_token|resume_id/
    );
    await capture('material');
    assert.equal(fixtureServer.writes.length, 0);
    await page.reload();
    await button(connect).waitFor();
    await click('从候选中选择');
    await field('职位关键词').fill('后端');
    await field('职责技能词').fill('Java');
    await field('最低月薪（K）').fill('25');
    await field('屏蔽企业').fill('保密甲');
    await click('应用条件');
    await press(page.getByRole('dialog').getByRole('button', { name: '关闭' }));
    await click(connect);
    await click('核实渠道权限');
    for (const cap of [
      '发起沟通',
      '请求发送附件',
      '递交指定附件',
      '查证原操作',
      '每日后台筛选',
      '按确认清单后台执行',
    ]) {
      await pressSwitch(page, cap, mobile);
    }
    await click('确认授权并同意留存');
    await click('按当前条件同步');
    await click('确认同步');
    await button('准备此岗').first().waitFor();
    assert.equal(
      JSON.stringify(fixtureServer.requests).includes('保密甲'),
      false
    );
    await click('设置每日筛选');
    await field('筛选时区').fill('bad/zone');
    await click('核对日程');
    await page.getByText('请核对时区、时刻和本地停止日期。').waitFor();
    await field('筛选时区').fill('Asia/Shanghai');
    await click('核对日程');
    await page.getByText(/首次筛选为本地时间/).waitFor();
    await click('确认每日筛选');
    await button('停止每日筛选').waitFor();
    await capture('schedule');
    await press(button('准备此岗').first());
    await tab('投递准备');
    await field('联系草稿').fill('您好，请问交易平台的团队分工？');
    await click('核对并选用 虚构林杉 · v1');
    await button('取消选择附件').waitFor();
    await click('加入投递清单');
    const packet = page
      .getByRole('button', { name: /虚构云帆.*交易后端开发.*材料已准备/ })
      .first();
    await press(packet);
    const panel = page.locator(
      '[id="' + (await packet.getAttribute('aria-controls')) + '"]'
    );
    const downloadEvent = page.waitForEvent('download', { timeout: 30000 });
    await press(button('下载 PDF', panel));
    const download = await downloadEvent;
    assert.match(download.suggestedFilename(), /\.pdf$/i);
    assert.equal(
      (await fs.readFile(await download.path())).subarray(0, 5).toString(),
      '%PDF-'
    );
    assert.equal(fixtureServer.writes.length, 0);
    await click('留存本项', panel);
    await click('确认留存');
    await panel
      .getByRole('button', { name: '留存本项' })
      .waitFor({ state: 'detached' });
    await press(
      packet
        .or(
          page.getByRole('button', { name: /虚构云帆.*交易后端开发.*已记录/ })
        )
        .first()
    );
    if (process.env.CAREER_CAPTURE_DIR)
      await page
        .locator('[data-slot="toast"]')
        .first()
        .waitFor({ state: 'hidden' });
    await click(expanded);
    await click('预览开聊');
    await click('仅办理这一项');
    await capture('preview');
    const dialog = page.getByRole('alertdialog');
    assert.match(await dialog.innerText(), /平台在线简历/);
    assert.equal(fixtureServer.writes.length, 0);
    await click('模拟确认办理');
    await page
      .getByText(/已开聊 1 · 附件请求已受理 0 · 指定附件已发 0/)
      .waitFor();
    await click('预览请求附件');
    await click('仅办理这一项');
    await click('模拟确认办理');
    await page
      .getByText(/已开聊 1 · 附件请求已受理 1 · 指定附件已发 0/)
      .waitFor();
    await click('预览递交附件');
    await click('仅办理这一项');
    await click('模拟确认办理');
    await page
      .getByText(/已开聊 1 · 附件请求已受理 1 · 指定附件已发 1/)
      .waitFor();
    assert.equal(fixtureServer.writes.length, 3);
    await page
      .getByText('模拟渠道记录', { exact: true })
      .evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await capture('receipts');
    await tab('经历与岗位');
    await press(button('准备此岗').nth(1));
    await click('确认切换');
    await tab('投递准备');
    await field('联系草稿').fill('您好，这是第二条虚构测试消息。');
    await click('加入投递清单');
    if (process.env.CAREER_CAPTURE_DIR)
      await page
        .locator('[data-slot="toast"]')
        .first()
        .waitFor({ state: 'hidden' });
    await click(expanded);
    await press(button('预览开聊').first());
    await click('确认本项并加入批次');
    await click('两分钟后至半小时内');
    await click('核对自动执行清单');
    await capture('batch');
    await click('模拟确认自动执行');
    await page.getByText('等待执行', { exact: true }).waitFor();
    const peer = await context.newPage();
    await peer.goto(origin + '/career');
    await click(expanded, peer);
    await click('沿用上次同步条件', peer);
    await button('准备此岗', peer).first().waitFor();
    assert.equal(await button('准备此岗', peer).first().isEnabled(), true);
    await click('暂停执行', peer);
    await click('确认暂停执行', peer);
    await button('恢复执行', peer).waitFor();
    await peer.close();
    await page.reload();
    await button('恢复执行').waitFor();
    await click(expanded);
    await page.getByText('已暂停', { exact: true }).first().waitFor();
    await click('查看批次项');
    await click('取消此批次项');
    await click('确认取消此项');
    await page.getByText('本人已取消', { exact: true }).waitFor();
    await click('撤销渠道授权');
    await click('确认撤销渠道授权');
    await button('清除渠道资料').waitFor();
    await click('清除渠道资料');
    await click('确认清除渠道资料');
    await button('核实渠道权限').waitFor();
    assert.equal(fixtureServer.writes.length, 3);
    assert.deepEqual(errors, []);
    console.log(
      'PASS',
      width,
      'authenticated sandbox, grant, sync, schedule, independent actions and events, batch, peer pause, revoke'
    );
  } catch (e) {
    await capture('failure').catch(() => {});
    console.error((await page.locator('body').innerText()).slice(0, 750));
    throw e;
  } finally {
    await context.close();
    await fixtureServer.close();
  }
}
async function pressSwitch(page, name, mobile) {
  const el = page.getByRole('switch', { name, exact: true });
  if (mobile) await el.tap();
  else await el.press('Space');
  assert.equal(await el.getAttribute('aria-checked'), 'true');
}
module.exports = exercise;
if (require.main === module)
  (async () => {
    const { createApp } = require('../dist/main');
    const app = await createApp();
    const browser = await chromium.launch();
    try {
      await app.listen(Number(process.env.BACKEND_PORT || 3001), '127.0.0.1');
      for (const width of [1360, 390]) await exercise(browser, width);
    } finally {
      await browser.close();
      await app.close();
    }
  })().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
