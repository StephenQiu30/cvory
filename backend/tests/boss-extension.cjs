// Only a disposable Chromium profile. All zhipin.com requests are fulfilled in-process.
// Run after building the extension. CVORY_BROWSER_WEB optionally points at a local /career build.
const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');
const { resolve } = require('node:path');
const { chromium } = require('playwright');
const fake = 'https://www.zhipin.com';
const fixture = {
  roles: '后端',
  cities: '杭州',
  minimum: '25',
  skills: 'Java',
  blocked: '保密甲',
  exclude: '外包',
  prefer: '',
};
const user =
  '<div class="nav-figure"><span class="label-text">虚构求职者</span></div>';
function detail() {
  return (
    user +
    `<div class="job-banner"><h1>后端开发</h1><span class="text-city">杭州</span>
  <span class="salary">30-40K</span><div><button onclick="document.body.dataset.count++;this.innerText='继续沟通'">立即沟通</button></div></div>
  <div class="sider-company"><div class="company-info"><a>示例技术</a></div></div>
  <div class="job-detail-section"><div class="job-boss-info"><span class="name">甲先生</span></div>
  <div class="job-sec-text">Java 开发</div></div>
  <div class="detail-section-item company-info-box"><div class="job-sec-text fold-text">外包 Java</div></div>`
  );
}
function chat() {
  return (
    user +
    `<div class="chat-conversation" id="current-panel">
  <div class="top-info-content"><div class="name-content"><span class="name-text">甲先生</span>
  <div><span>示例技术</span><i></i><span class="base-title">HR</span></div></div>
  <span class="job-name">后端开发</span></div>
  <div class="history"></div>
  <div class="editor-container"><span class="resume-name">虚构甲.pdf</span>
  <button class="toolbar-btn" onclick="document.body.dataset.count++;document.querySelector('.dialog-wrap').hidden=false">发简历</button></div></div>
  <div class="dialog-wrap" hidden>是否确认发送附件简历？
  <span class="file-name">虚构甲.pdf</span>
  <button class="btn-sure-v2" onclick="document.body.dataset.count++;this.parentElement.hidden=true;document.querySelector('.history').innerHTML=window.receipt">确认发送</button></div>`
  );
}
async function until(check) {
  for (let n = 0; n < 120; n++) {
    const x = await check();
    if (x) return x;
    await delay(100);
  }
  throw Error('browser step timed out');
}
// Trigger the real action, including Chrome's activeTab grant, without adding test host permissions.
async function openPopup(cdp, extensionId) {
  const getPopup = async () =>
    (await cdp.send('Target.getTargets')).targetInfos.find(
      (t) => t.url === 'chrome-extension://' + extensionId + '/popup.html'
    );
  const old = await getPopup();
  if (old) {
    await cdp.send('Target.closeTarget', { targetId: old.targetId });
    await until(async () => !(await getPopup()));
  }
  const tabs = (
    await cdp.send('Target.getTargets', { filter: [{ type: 'tab' }] })
  ).targetInfos;
  assert.equal(tabs.length, 1);
  await cdp.send('Extensions.triggerAction', {
    id: extensionId,
    targetId: tabs[0].targetId,
  });
  const { targetId } = await until(getPopup);
  const { sessionId } = await cdp.send('Target.attachToTarget', {
    targetId,
    flatten: false,
  });
  let id = 0;
  function evaluate(expression) {
    const current = ++id;
    return new Promise((ok, bad) => {
      const done = () => {
        clearTimeout(timeout);
        cdp.off('Target.receivedMessageFromTarget', receive);
      };
      const timeout = setTimeout(() => {
        done();
        bad(Error('popup timed out'));
      }, 3000);
      function receive(event) {
        if (event.sessionId !== sessionId) return;
        const message = JSON.parse(event.message);
        if (message.id !== current) return;
        done();
        if (message.error || message.result.exceptionDetails)
          bad(Error('popup evaluation failed'));
        else ok(message.result.result.value);
      }
      cdp.on('Target.receivedMessageFromTarget', receive);
      const message = JSON.stringify({
        id: current,
        method: 'Runtime.evaluate',
        params: { expression, returnByValue: true },
      });
      cdp.send('Target.sendMessageToTarget', { sessionId, message }).catch(bad);
    });
  }
  const read = () =>
    until(() =>
      evaluate(
        'document.getElementById("action") && !document.getElementById("action").disabled && document.getElementById("notice").innerText && document.body.innerText'
      )
    );
  const click = async (button = 'action') => {
    assert.equal(
      await evaluate('document.getElementById("' + button + '").hidden'),
      false
    );
    await evaluate('document.getElementById("' + button + '").click()');
    return read();
  };
  return { text: await read(), click };
}
async function exercise(context, readOnly) {
  const worker =
    context.serviceWorkers()[0] ||
    (await context.waitForEvent('serviceworker', { timeout: 8000 }));
  const cdp = await context.browser().newBrowserCDPSession();
  const popup = () => openPopup(cdp, new URL(worker.url()).hostname);
  const page = context.pages()[0];
  const local = process.env.CVORY_BROWSER_WEB;
  if (local) assert.match(local, /^http:\/\/127\.0\.0\.1:\d+$/);
  await context.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (local && u.origin === local) return route.continue();
    if (!route.request().isNavigationRequest()) return route.abort();
    const body =
      u.origin === fake
        ? u.pathname.startsWith('/job_detail/')
          ? detail()
          : chat()
        : `<div data-cvory-screening='${JSON.stringify({ version: 1, rules: fixture })}'>规则</div>`;
    return route.fulfill({
      contentType: 'text/html; charset=UTF-8',
      body: '<!doctype html><body data-count="0">' + body + '</body>',
    });
  });
  await page.goto((local || 'http://127.0.0.1:4409') + '/career');
  if (local) {
    const click = (name) =>
      page.getByRole('button', { name, exact: true }).click();
    await click('从候选中选择');
    await page.getByLabel('职位关键词').fill('后端');
    await page.getByLabel('职责技能词').fill('Java');
    await page.getByLabel('最低月薪（K）').fill('25');
    await page.getByLabel('屏蔽企业').fill('保密甲');
    await page.getByLabel('排除词').fill('外包');
    await click('应用条件');
    await page
      .getByRole('dialog')
      .getByRole('button', { name: '关闭' })
      .click();
    await click('浏览器单岗投递');
    await page.locator('[data-cvory-screening]').waitFor();
  }
  const rules = await popup();
  assert.match(rules.text, /保密甲/);
  assert.match(await rules.click(), /已在本次浏览器/);
  const job = async (id) => page.goto(fake + '/job_detail/' + id + '.html');
  const clicks = () => page.locator('body').getAttribute('data-count');
  if (readOnly) {
    await job('readonly');
    const initial = await popup();
    assert.match(initial.text, /只读核对/);
    assert.match(initial.text, /页面显示「立即沟通」/);
    assert.doesNotMatch(initial.text, /确认并立即沟通/);
    assert.match(await initial.click(), /已选定此岗/);
    assert.equal(await clicks(), '0');
    await page.locator('.job-banner button').evaluate((button) => {
      button.innerText = '继续沟通';
    });
    const existing = await popup();
    assert.match(existing.text, /页面显示「继续沟通」/);
    assert.match(await existing.click(), /已选定此岗/);
    assert.equal(await clicks(), '0');
    await page.goto(fake + '/web/geek/chat');
    const assertReadOnly = async () => {
      const card = await popup();
      assert.match(card.text, /虚构甲\.pdf/);
      assert.match(card.text, /未申请、同意或发送/);
      assert.doesNotMatch(card.text, /所示附件|仅在本机选定/);
      assert.equal(await clicks(), '0');
      assert.deepEqual(
        await worker.evaluate(() => chrome.storage.local.get(null)),
        {}
      );
      assert.equal(
        await worker.evaluate(
          async () => !!(await chrome.storage.session.get('review')).review
        ),
        false
      );
    };
    await assertReadOnly();
    await page.locator('.dialog-wrap').evaluate((el) => (el.hidden = false));
    await assertReadOnly();
    await page.locator('.dialog-wrap').evaluate((el) => (el.hidden = true));
    await page.locator('.history').evaluate((el) => {
      el.innerHTML =
        '<div class="item-friend" id="request"><div class="message-card-wrap">向您索要附件简历<span class="resume-name">虚构甲.pdf</span><button onclick="document.body.dataset.count++">同意</button></div></div>';
    });
    await assertReadOnly();
    console.log(
      'PASS read-only preview, new and existing jobs, three attachment states, zero site clicks'
    );
    return;
  }
  await job('sample0');
  await page
    .locator('.job-detail-section > .job-sec-text')
    .evaluate((el) => (el.innerText = 'Go 开发'));
  assert.match((await popup()).text, /职责技能未命中/);
  assert.equal(await clicks(), '0');
  await job('sample1');
  await page
    .locator('.company-info a')
    .evaluate((el) => (el.innerText = '保密甲'));
  assert.match((await popup()).text, /已排除/);
  await job('sample1');
  const review = await popup();
  assert.match(review.text, /确认并立即沟通/);
  await page
    .locator('.job-boss-info .name')
    .evaluate((el) => (el.innerText = '乙女士'));
  assert.match(await review.click(), /页面已变化/);
  assert.equal(await clicks(), '0');
  await job('sample1');
  assert.match(await (await popup()).click(), /页面提示已开聊/);
  assert.equal(await clicks(), '1');
  await job('sample1');
  assert.match((await popup()).text, /已有操作记录/);
  console.log(
    'PASS CVory filters, rejection, changed recipient, confirmed greeting, replay'
  );
  const conversation = async (receipt = '') => {
    await page.goto(fake + '/web/geek/chat');
    await page.evaluate((value) => (window.receipt = value), receipt);
  };
  await conversation();
  await page.locator('.name-text').evaluate((el) => (el.innerText = '乙女士'));
  assert.match((await popup()).text, /不一致/);
  await conversation();
  const attachment = await popup();
  await page
    .locator('.resume-name')
    .evaluate((el) => (el.innerText = '其他.pdf'));
  assert.match(await attachment.click(), /页面已变化/);
  assert.equal(await clicks(), '0');
  await conversation();
  await page.locator('.dialog-wrap').evaluate((el) => {
    el.hidden = false;
    el.prepend('需付费');
  });
  assert.match((await popup()).text, /费用/);
  assert.equal(await clicks(), '0');
  await conversation(
    '<div class="item-myself" id="new">附件简历请求已发送</div>'
  );
  assert.match(await (await popup()).click(), /尚未核实附件已发/);
  assert.equal(await clicks(), '2');
  assert.match((await popup()).text, /已有操作记录/);
  console.log(
    'PASS wrong conversation, changed file, payment, request only, local deduplication'
  );
  await job('sample2');
  await (await popup()).click('pin');
  const file =
    '<div class="item-myself" id="file1"><div class="file-card"><span class="file-name">虚构甲.pdf</span></div></div>';
  await conversation(file);
  assert.match(await (await popup()).click(), /出现同名/);
  await job('sample3');
  await (await popup()).click('pin');
  await conversation(file);
  await page
    .locator('.history')
    .evaluate((el, markup) => (el.innerHTML = markup), file);
  assert.match((await popup()).text, /会话已有附件/);
  assert.equal(await clicks(), '0');
  await conversation(
    '<div class="item-myself" id="file2"><span class="file-name">另一份.pdf</span></div>'
  );
  assert.match(await (await popup()).click(), /结果未知/);
  assert.match((await popup()).text, /已有操作记录/);
  await job('sample4');
  await (await popup()).click('pin');
  await conversation(file);
  await page
    .locator('.history')
    .evaluate(
      (el) =>
        (el.innerHTML =
          '<div class="item-friend" id="inbound"><div class="message-card-wrap">我想要一份您的附件简历<span class="resume-name">虚构甲.pdf</span><button onclick="document.body.dataset.count++;document.querySelector(\'.history\').innerHTML=window.receipt">同意</button></div></div>')
    );
  const card = await popup();
  assert.match(card.text, /同意索要/);
  assert.match(await card.click(), /出现同名/);
  assert.equal(await clicks(), '1');
  await job('sample5');
  await (await popup()).click('pin');
  await conversation(file);
  await page.locator('.dialog-wrap').evaluate((el) => (el.hidden = false));
  const direct = await popup();
  assert.match(direct.text, /确认递交/);
  assert.match(await direct.click(), /出现同名/);
  assert.equal(await clicks(), '1');
  const stored = JSON.stringify(
    await worker.evaluate(() => chrome.storage.local.get(null))
  );
  assert.doesNotMatch(stored, /虚构|示例|pdf|sample|甲先生|保密甲/);
  console.log(
    'PASS new attachment, old card, unknown outcome, no plaintext in persistent history'
  );
}
async function runExtension(readOnly) {
  const ext = resolve(
    __dirname,
    readOnly ? '../../browser/preview/dist' : '../../browser/dist'
  );
  const context = await chromium.launchPersistentContext('', {
    headless: true,
    channel: 'chromium',
    serviceWorkers: 'allow',
    args: [
      '--enable-unsafe-extension-debugging',
      '--disable-extensions-except=' + ext,
      '--load-extension=' + ext,
    ],
  });
  try {
    await exercise(context, readOnly);
  } finally {
    await context.close();
  }
}
runExtension(true)
  .then(() => runExtension(false))
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
