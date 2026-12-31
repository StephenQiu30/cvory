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
  '<div class="nav-figure" data-geek-id="geek-a"><span class="label-text">虚构求职者</span></div>';
function detail() {
  return (
    user +
    `<div class="job-banner"><h1>后端开发</h1><span class="text-city">杭州</span>
  <span class="salary">30-40K</span><div><button onclick="document.body.dataset.count++;this.innerText='继续沟通'">立即沟通</button></div></div>
  <div class="sider-company"><div class="company-info"><a>示例技术</a></div></div>
  <div class="job-detail-section"><div class="job-boss-info" data-boss-id="boss-a"><span class="name">甲先生</span></div>
  <div class="job-sec-text">Java 开发</div></div>
  <div class="detail-section-item company-info-box"><div class="job-sec-text fold-text">外包 Java</div></div>`
  );
}
function chat(jobId) {
  return (
    user +
    `<div class="chat-conversation" id="current-panel">
  <div class="top-info-content" data-boss-id="boss-a"><div class="name-content"><span class="name-text">甲先生</span>
  <div><span>示例技术</span><i></i><span class="base-title">HR</span></div></div>
  <a class="job-name" href="/job_detail/${jobId}.html">后端开发</a></div>
  <div class="history"></div>
  <div class="editor-container"><span class="resume-name" data-file-id="doc-a" data-version="v1">虚构甲.pdf</span>
  <span class="resume-tip">仅申请接收，不会自动发送</span><button class="toolbar-btn" onclick="document.body.dataset.count++;document.querySelector('.dialog-wrap').hidden=false">发简历</button></div></div>
  <div class="dialog-wrap" hidden>是否确认发送附件简历？
  <span class="file-name" data-file-id="doc-a" data-version="v1">虚构甲.pdf</span>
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
async function openPopup(cdp, extensionId, tabId) {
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
  assert.ok(tabs.some((tab) => tab.targetId === tabId));
  await cdp.send('Extensions.triggerAction', {
    id: extensionId,
    targetId: tabId,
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
async function exercise(context, suite) {
  const worker =
    context.serviceWorkers()[0] ||
    (await context.waitForEvent('serviceworker', { timeout: 8000 }));
  const cdp = await context.browser().newBrowserCDPSession();
  const tabs = async () =>
    (await cdp.send('Target.getTargets', { filter: [{ type: 'tab' }] }))
      .targetInfos;
  const sourceId = (await tabs())[0].targetId;
  const popup = (tab = sourceId) =>
    openPopup(cdp, new URL(worker.url()).hostname, tab);
  const source = context.pages()[0];
  let page = source;
  const local =
    suite === 'material' ? undefined : process.env.CVORY_BROWSER_WEB;
  if (local) assert.match(local, /^http:\/\/127\.0\.0\.1:\d+$/);
  let currentId = '';
  await context.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (local && u.origin === local) return route.continue();
    if (!route.request().isNavigationRequest()) return route.abort();
    const body =
      u.origin === fake
        ? u.pathname === '/web/geek/job'
          ? user +
            ['one', 'two', 'one']
              .map(
                (id) =>
                  '<article class="job-card-wrapper"><a class="job-name" href="/job_detail/' +
                  id +
                  '.html?token=secret">后端开发</a><span class="company-name">示例技术</span><span class="job-area">杭州</span><span class="salary">30-40K</span><span class="job-experience">1-3年</span><span class="job-degree">本科</span></article>'
              )
              .join('') +
            '<article class="job-card-wrapper" style="display:none"><a class="job-name" href="/job_detail/hide.html">隐藏</a><span class="company-name">隐藏</span></article><article class="job-card-wrapper"><a class="job-name" href="https://example.org/job_detail/foreign.html">跨站</a><span class="company-name">跨站</span></article>'
          : u.pathname.startsWith('/job_detail/')
            ? detail()
            : chat(currentId)
        : `<div data-cvory-screening='${JSON.stringify({ version: 2, rules: fixture, context: 'b23e1629-5e5c-4d13-9455-1d398dce9933' })}'>规则</div>
          <script>
          document.addEventListener('cvory:boss-check',e=>{if(!window.conflict)e.preventDefault()});
          document.addEventListener('cvory:boss-import',e=>{window.review=e.detail;e.preventDefault()});
          </script>`;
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
  page = await context.newPage();
  await page.bringToFront();
  const second = (await tabs()).find((t) => t.targetId !== sourceId).targetId;
  const site = () => popup(second);
  const job = async (id) => {
    currentId = id;
    await page.goto(fake + '/job_detail/' + id + '.html');
  };
  const clicks = () => page.locator('body').getAttribute('data-count');
  if (suite === 'material') {
    await source.bringToFront();
    await source.locator('[data-cvory-screening]').evaluate((el) => {
      const value = JSON.parse(el.dataset.cvoryScreening);
      value.material = {
        id: '9ad8c3bb-7dc3-4f54-85f8-13507c3cc426',
        version: 7,
        title: '虚构项目稿',
        ref: 'material',
        company: '示例技术',
        role: '后端开发',
        jd: 'Java 开发',
      };
      el.dataset.cvoryScreening = JSON.stringify(value);
    });
    assert.match(await (await popup()).click(), /已在本次浏览器/);
    await page.bringToFront();
    await job('other');
    assert.match((await site()).text, /对照稿件的岗位不一致/);
    await job('material');
    await page
      .locator('.job-detail-section > .job-sec-text')
      .evaluate((el) => (el.innerText = 'Java 策略开发'));
    assert.match((await site()).text, /对照稿件的岗位不一致/);
    await job('material');
    assert.match(await (await site()).click('pin'), /已选定/);
    await page.goto(fake + '/web/geek/chat');
    const map = await site();
    assert.match(map.text, /虚构项目稿.*v7/);
    assert.match(map.text, /仅记录对应关系/);
    assert.doesNotMatch(map.text, /申请发送所示附件/);
    assert.match(await map.click(), /不能证明/);
    assert.equal(await clicks(), '0');
    assert.match((await site()).text, /申请发送所示附件/);
    await source.evaluate(() => (window.conflict = true));
    assert.match((await site()).text, /简序中已有相关操作/);
    await source.evaluate(() => (window.conflict = false));
    await page
      .locator('.resume-name')
      .evaluate((el) => (el.dataset.version = 'v3'));
    assert.match((await site()).text, /稿件发生变化/);
    await page
      .locator('.resume-name')
      .evaluate((el) => (el.dataset.version = 'v1'));
    await source.locator('[data-cvory-screening]').evaluate((el) => {
      const value = JSON.parse(el.dataset.cvoryScreening);
      value.material.version = 8;
      el.dataset.cvoryScreening = JSON.stringify(value);
    });
    assert.match((await site()).text, /重新读取/);
    assert.equal(await clicks(), '0');
    await source.bringToFront();
    const back = await popup();
    assert.match(await back.click('transfer'), /请在简序/);
    const returned = await source.evaluate(() => JSON.parse(window.review));
    assert.equal(returned[0].event, 'paired');
    assert.equal(returned[0].material, '9ad8c3bb-7dc3-4f54-85f8-13507c3cc426');
    assert.doesNotMatch(
      JSON.stringify(returned),
      /虚构甲|虚构项目稿|pdf|boss-a|geek-a|甲先生/
    );
    console.log(
      'PASS explicit material pairing, stale JD, file revision, CVory version and cross-source veto with zero external actions'
    );
    return;
  }
  if (suite === 'bridge') {
    await page.goto(fake + '/web/geek/job');
    await page
      .locator('.job-card-wrapper')
      .first()
      .evaluate((card) => {
        const unsafe = card.cloneNode(true);
        unsafe.querySelector('a').href = '/job_detail/rejected.html';
        unsafe.querySelector('.company-name').innerText =
          '示例 password：虚构值';
        card.after(unsafe);
      });
    const cards = await site();
    assert.match(cards.text, /2 个岗位/);
    assert.doesNotMatch(cards.text, /隐藏|跨站|token|secret|虚构值/);
    assert.match(await cards.click('collect'), /已暂存/);
    assert.equal(await clicks(), '0');
    await job('sensitive');
    await page
      .locator('.job-detail-section > .job-sec-text')
      .evaluate((el) => (el.innerText = 'Java 开发，访问 www.example.invalid'));
    const privateJob = await site();
    assert.match(privateJob.text, /仅限本人手工核对/);
    assert.doesNotMatch(privateJob.text, /example.invalid|确认并立即沟通/);
    assert.equal(await clicks(), '0');
    await job('one');
    assert.match(await (await site()).click('collect'), /已暂存/);
    assert.equal(await clicks(), '0');
    const queued = JSON.stringify(
      await worker.evaluate(() => chrome.storage.session.get('queue'))
    );
    assert.doesNotMatch(
      queued,
      /secret|甲先生|geek-a|boss-a|虚构求职者|www.zhipin/
    );
    await source.bringToFront();
    const send = await popup();
    assert.match(send.text, /带回简序/);
    assert.match(await send.click('transfer'), /请在简序/);
    if (local) {
      await source.getByText(/待核对的网页摘要/).waitFor();
      if (process.env.CAREER_CAPTURE_DIR) {
        await source.getByText(/待核对的网页摘要/).scrollIntoViewIfNeeded();
        await source.screenshot({
          path: resolve(process.env.CAREER_CAPTURE_DIR, 'browser-transfer.png'),
          animations: 'disabled',
          fullPage: true,
        });
      }
      await source
        .getByRole('button', { name: '确认加入本页', exact: true })
        .click();
      await source
        .getByRole('button', { name: '从候选中选择', exact: true })
        .click();
      const dialog = source.getByRole('dialog');
      await dialog.getByText('后端开发', { exact: true }).first().waitFor();
      assert.equal(
        await dialog
          .getByRole('button', { name: '比较经历', exact: true })
          .count(),
        2
      );
      await dialog
        .getByRole('button', { name: '比较经历', exact: true })
        .first()
        .click();
      await source.getByRole('tab', { name: '投递准备', exact: true }).click();
      await source
        .getByText(/网页观察 · one/)
        .first()
        .waitFor();
      await source.getByRole('tab', { name: '跟进', exact: true }).click();
      await source
        .getByText(/网页观察 · 2 岗/)
        .first()
        .waitFor();
      await source
        .getByRole('button', { name: '清除网页观察', exact: true })
        .click();
      await source
        .getByRole('button', { name: '确认清除网页观察', exact: true })
        .click();
      await source.getByText(/网页观察 · 2 岗/).waitFor({ state: 'hidden' });
    } else {
      const batch = JSON.parse(await source.evaluate(() => window.review));
      assert.deepEqual([...new Set(batch.map((v) => v.ref))].sort(), [
        'one',
        'two',
      ]);
      assert.equal(batch.find((v) => v.ref === 'one').jd, 'Java 开发');
      assert.equal(batch.find((v) => v.ref === 'two').education, '本科');
      await page.bringToFront();
      await job('blocked');
      await (await site()).click('collect');
      await source.bringToFront();
      await source.reload();
      assert.doesNotMatch((await popup()).text, /带回简序/);
    }
    console.log(
      'PASS user-initiated current list and detail transfer, no navigation, no site writes, no chat or login data'
    );
    return;
  }
  if (suite === 'readonly') {
    await job('readonly');
    const initial = await site();
    assert.match(initial.text, /只读核对/);
    assert.match(initial.text, /页面显示「立即沟通」/);
    assert.doesNotMatch(initial.text, /确认并立即沟通/);
    assert.match(await initial.click(), /已选定此岗/);
    assert.equal(await clicks(), '0');
    await page.locator('.job-banner button').evaluate((button) => {
      button.innerText = '继续沟通';
    });
    const existing = await site();
    assert.match(existing.text, /页面显示「继续沟通」/);
    assert.match(await existing.click(), /已选定此岗/);
    assert.equal(await clicks(), '0');
    await page.goto(fake + '/web/geek/chat');
    const assertReadOnly = async () => {
      const card = await site();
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
        '<div class="item-friend" id="request"><div class="message-card-wrap">向您索要附件简历<span class="resume-name" data-file-id="doc-a" data-version="v1">虚构甲.pdf</span><button onclick="document.body.dataset.count++">同意</button></div></div>';
    });
    await assertReadOnly();
    console.log(
      'PASS read-only preview, new and existing jobs, three attachment states, zero site clicks'
    );
    return;
  }
  const conversation = async (receipt = '') => {
    await page.goto(fake + '/web/geek/chat');
    await page.evaluate((value) => (window.receipt = value), receipt);
  };
  if (suite === 'interruption') {
    await job('interrupted');
    await (await site()).click('pin');
    await conversation();
    await page.locator('.editor-container').evaluate((el) => {
      const duplicate = el.querySelector('.resume-name').cloneNode(true);
      duplicate.dataset.fileId = 'another-document';
      el.append(duplicate);
    });
    assert.match((await site()).text, /唯一附件/);
    assert.equal(await clicks(), '0');
    await conversation();
    await page.locator('.dialog-wrap').evaluate((el) => {
      el.hidden = false;
      el.setAttribute('data-boss-id', 'other');
    });
    assert.doesNotMatch((await site()).text, /确认递交所示附件/);
    await conversation();
    await page.locator('.toolbar-btn').evaluate((button) => {
      button.onclick = () => {
        document.body.dataset.count++;
        document.querySelector('.nav-figure').remove();
      };
    });
    assert.match(await (await site()).click(), /结果未知/);
    assert.equal(await clicks(), '1');
    await conversation();
    assert.match((await site()).text, /已有操作记录/);
    await job('interrupted');
    assert.doesNotMatch((await site()).text, /确认并立即沟通/);
    assert.equal(await clicks(), '0');
    console.log(
      'PASS multiple attachments, mismatched dialog, interrupted page and replay across actions'
    );
    return;
  }
  if (suite === 'identity') {
    await job('sample0');
    await page
      .locator('.job-detail-section > .job-sec-text')
      .evaluate((el) => (el.innerText = 'Go 开发'));
    assert.match((await site()).text, /职责技能未命中/);
    assert.equal(await clicks(), '0');
    await job('sample1');
    await page
      .locator('.company-info a')
      .evaluate((el) => (el.innerText = '保密甲'));
    assert.match((await site()).text, /已排除/);
    await job('missing-id');
    await page
      .locator('.job-boss-info')
      .evaluate((el) => el.removeAttribute('data-boss-id'));
    const noIdentity = await site();
    assert.match(noIdentity.text, /缺少唯一/);
    assert.doesNotMatch(noIdentity.text, /确认并立即沟通/);
    assert.equal(await clicks(), '0');
    await job('sample1');
    const review = await site();
    assert.match(review.text, /确认并立即沟通/);
    await page
      .locator('.job-boss-info .name')
      .evaluate((el) => (el.innerText = '乙女士'));
    assert.match(await review.click(), /页面已变化/);
    assert.equal(await clicks(), '0');
    await job('sample1');
    assert.match(await (await site()).click(), /页面提示已开聊/);
    assert.equal(await clicks(), '1');
    await job('sample1');
    assert.match((await site()).text, /已有操作记录/);
    console.log(
      'PASS CVory filters, rejection, changed recipient, confirmed greeting, replay'
    );
    await conversation();
    await page
      .locator('.name-text')
      .evaluate((el) => (el.innerText = '乙女士'));
    assert.match((await site()).text, /不一致/);
    for (const [selector, attr, value, reason] of [
      ['.nav-figure', 'data-geek-id', 'geek-b', /不一致/],
      ['.top-info-content', 'data-boss-id', 'boss-b', /不一致/],
      ['.job-name', 'href', '/job_detail/different.html', /不一致/],
      ['.job-name', 'href', '', /岗位编号/],
      ['.resume-name', 'data-file-id', '', /附件标识/],
      ['.resume-name', 'data-version', '', /版本/],
    ]) {
      await conversation();
      await page
        .locator(selector)
        .evaluate((el, [k, v]) => el.setAttribute(k, v), [attr, value]);
      const blocked = await site();
      assert.match(blocked.text, reason);
      assert.doesNotMatch(blocked.text, /申请发送所示附件|确认递交所示附件/);
      assert.equal(await clicks(), '0');
    }
    await conversation();
    await page.locator('.resume-tip').evaluate((el) => el.remove());
    assert.match((await site()).text, /无法区分/);
    assert.equal(await clicks(), '0');
    await conversation();
    await page
      .locator('.resume-tip')
      .evaluate((el) => (el.innerText = '对方同意后将自动发送附件简历'));
    const auto = await site();
    assert.match(auto.text, /申请并允许对方同意后自动递交/);
    await page
      .locator('.resume-name')
      .evaluate((el) => (el.dataset.version = 'v2'));
    assert.match(await auto.click(), /页面已变化/);
    assert.equal(await clicks(), '0');
    await conversation();
    const attachment = await site();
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
    assert.match((await site()).text, /费用/);
    assert.equal(await clicks(), '0');
    await conversation();
    await page.locator('.toolbar-btn').evaluate((el) => {
      el.onclick = () => {
        document.body.dataset.count++;
        document.querySelector('.history').innerHTML =
          '<div class="item-myself" id="new">附件简历请求已发送</div>';
      };
    });
    assert.match(await (await site()).click(), /尚未核实附件已发/);
    assert.equal(await clicks(), '1');
    assert.match((await site()).text, /已有操作记录/);
    console.log(
      'PASS wrong conversation, changed file, payment, request only, local deduplication'
    );
    return;
  }
  await job('sample2');
  await (await site()).click('pin');
  const file =
    '<div class="item-myself" id="file1"><div class="file-card"><span class="file-name" data-file-id="doc-a" data-version="v1">虚构甲.pdf</span></div></div>';
  await conversation(file);
  const requestOnly = await (await site()).click();
  assert.equal(await clicks(), '1', '申请不能连点最终递交');
  assert.match(requestOnly, /再次核对|单独确认/);
  await page
    .locator('.dialog-wrap .file-name')
    .evaluate((el) => (el.dataset.version = 'v2'));
  assert.doesNotMatch((await site()).text, /确认递交所示附件/);
  assert.equal(await clicks(), '1');
  await page
    .locator('.dialog-wrap .file-name')
    .evaluate((el) => (el.dataset.version = 'v1'));
  const separate = await site();
  assert.match(separate.text, /确认递交/);
  assert.match(await separate.click(), /出现同名/);
  assert.equal(await clicks(), '2');
  await job('sample3');
  await (await site()).click('pin');
  await conversation(file);
  await page
    .locator('.history')
    .evaluate((el, markup) => (el.innerHTML = markup), file);
  assert.match((await site()).text, /会话已有附件/);
  assert.equal(await clicks(), '0');
  await conversation(
    '<div class="item-myself" id="file2"><span class="file-name">另一份.pdf</span></div>'
  );
  await page.locator('.dialog-wrap').evaluate((el) => (el.hidden = false));
  assert.match(await (await site()).click(), /结果未知/);
  assert.match((await site()).text, /已有操作记录/);
  await job('sample4');
  await (await site()).click('pin');
  await conversation(file);
  await page
    .locator('.history')
    .evaluate(
      (el) =>
        (el.innerHTML =
          '<div class="item-friend" id="inbound"><div class="message-card-wrap">我想要一份您的附件简历<span class="resume-name" data-file-id="doc-a" data-version="v1">虚构甲.pdf</span><button onclick="document.body.dataset.count++;document.querySelector(\'.history\').innerHTML=window.receipt">同意</button></div></div>')
    );
  const card = await site();
  assert.match(card.text, /同意索要/);
  assert.match(await card.click(), /出现同名/);
  assert.equal(await clicks(), '1');
  await job('sample5');
  await (await site()).click('pin');
  await conversation(file);
  await page.locator('.dialog-wrap').evaluate((el) => (el.hidden = false));
  const direct = await site();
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
async function runExtension(suite) {
  const ext = resolve(
    __dirname,
    ['readonly', 'bridge'].includes(suite)
      ? '../../browser/preview/dist'
      : '../../browser/dist'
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
    await exercise(context, suite);
  } finally {
    await context.close();
  }
}
runExtension('bridge')
  .then(() => runExtension('material'))
  .then(() => runExtension('readonly'))
  .then(() => runExtension('interruption'))
  .then(() => runExtension('identity'))
  .then(() => runExtension('delivery'))
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
