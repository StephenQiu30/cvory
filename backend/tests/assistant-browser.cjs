const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const storedDrafts = require('./stored-drafts.cjs');

// The ordinary browser suite never submits a model request. The live suite
// needs an explicit test environment and the free, local Ollama policy.
module.exports = async function assistantBrowser({
  browser,
  origin,
  base,
  session,
  width,
  model = false,
}) {
  assert.equal(process.env.APP_ENV, 'test');
  assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.match(base, /^http:\/\/127\.0\.0\.1:\d+\/api$/);
  const touch = width <= 820;
  const viewport = { width, height: touch ? 844 : 900 };
  const context = await browser.newContext({
    viewport,
    hasTouch: touch,
    isMobile: touch,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const errors = [],
    requests = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 150)));
  page.on('request', (r) => {
    if (new URL(r.url()).pathname.startsWith('/api/agent/')) requests.push(r);
  });
  const role = (kind, name, target = page) =>
    target.getByRole(kind, { name, exact: true });
  const button = (name, target) => role('button', name, target);
  const panel = role('region', '简序 AI 助手');
  const ball = button('打开简序 AI 助手');
  const command = role('textbox', '助手指令', panel);
  const activate = (locator) =>
    touch ? locator.tap() : locator.press('Enter');
  const open = async () => {
    if (await panel.isVisible()) return;
    await activate(ball);
    await panel.waitFor();
    await ball.waitFor({ state: 'hidden' });
    if (!touch)
      assert.equal(
        await panel.evaluate((el) => el.contains(document.activeElement)),
        true
      );
  };
  async function type(text) {
    await command.fill(text);
    if (touch) await button('执行指令', panel).tap();
    else await command.press('Enter');
  }
  async function snapshot(name) {
    if (process.env.CAREER_CAPTURE_DIR)
      await page.screenshot({
        path:
          process.env.CAREER_CAPTURE_DIR +
          '/' +
          width +
          '-assistant-' +
          name +
          '.png',
        animations: 'disabled',
      });
  }
  async function api(path, body) {
    const response = await fetch(base + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        authorization: 'Bearer ' + session.access_token,
        'content-type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    assert.ok(response.ok, path + ' returned ' + response.status);
    return response.json();
  }
  // Wait for layout and focus adjustments, without tying the checks to a CSS duration.
  async function bounds(target) {
    await target.waitFor();
    await target.evaluate(async (el) => {
      await new Promise(requestAnimationFrame);
      await Promise.all(
        el
          .getAnimations()
          .filter(
            (animation) => animation.effect?.getComputedTiming().endTime < 1000
          )
          .map((animation) => animation.finished.catch(() => {}))
      );
      await new Promise(requestAnimationFrame);
    });
    return target.boundingBox();
  }
  async function checkHeaders(expanded, rootSize = 16) {
    const navbar = page.locator('[data-slot="navbar"]');
    const { height, y } = await bounds(navbar);
    const viewportWidth = page.viewportSize().width;
    assert.equal(
      height,
      rootSize * (viewportWidth >= 821 ? 4 : 3.5),
      'navbar at ' + viewportWidth
    );
    assert.equal(
      await navbar.evaluate((el) => getComputedStyle(el).borderBottomWidth),
      '0px'
    );
    if (!expanded) return;
    const header = panel.locator('[data-slot="assistant-header"]');
    const assistant = await header.boundingBox();
    assert.equal(
      assistant.height,
      height,
      'assistant header at ' + viewportWidth
    );
    if ((await panel.getAttribute('data-mode')) === 'docked')
      assert.equal(assistant.y, y, 'docked headers at ' + viewportWidth);
    assert.equal(
      await header.evaluate((el) => getComputedStyle(el).borderBottomWidth),
      '0px'
    );
    assert.equal(
      await panel.evaluate((el) => getComputedStyle(el).borderLeftWidth),
      '0px'
    );
  }
  async function moveHandle(handle, dx, dy) {
    const box = await bounds(handle);
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    if (touch) {
      const client = await context.newCDPSession(page);
      try {
        for (const [type, touchPoints] of [
          ['touchStart', [{ x, y }]],
          ['touchMove', [{ x: x + dx, y: y + dy }]],
          ['touchEnd', []],
        ])
          await client.send('Input.dispatchTouchEvent', { type, touchPoints });
      } finally {
        await client.detach();
      }
    } else {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + dx, y + dy, { steps: 7 });
      await page.mouse.up();
    }
  }
  async function checkDock(expectedWidth) {
    const box = await bounds(panel);
    await checkHeaders(true);
    const workspace = await page
      .locator('[data-layout="editor"]')
      .boundingBox();
    assert.equal(await panel.getAttribute('data-mode'), 'docked');
    assert.ok(Math.abs(box.x + box.width - width) <= 1, JSON.stringify(box));
    if (touch) {
      assert.equal(workspace.width, width);
    } else {
      if (expectedWidth) assert.equal(box.width, expectedWidth);
      assert.ok(workspace.width >= 821);
      assert.ok(Math.abs(workspace.x + workspace.width - box.x) <= 1);
    }
    return box;
  }
  async function checkPanelLayout() {
    const docked = await checkDock(380);
    await snapshot('docked');
    // Larger system text must scale both bars, even across the body portal.
    const previousSize = await page.evaluate(() => {
      const style = document.documentElement.style;
      const value = style.fontSize;
      style.fontSize = '20px';
      return value;
    });
    try {
      await checkHeaders(true, 20);
    } finally {
      await page.evaluate((value) => {
        document.documentElement.style.fontSize = value;
      }, previousSize);
    }
    await checkHeaders(true);
    const input = panel.locator('[data-slot="composer"]');
    assert.equal(
      await input.evaluate((el) => getComputedStyle(el).borderTopWidth),
      '0px'
    );
    if (touch) return;

    const draft = '想给这份简历换个模板';
    await command.fill(draft);
    const horizontal = role('separator', '调整助手宽度', panel);
    await horizontal.press('ArrowLeft');
    const resized = await checkDock();
    assert.notEqual(resized.width, docked.width);
    await moveHandle(horizontal, -120, 0);
    const expanded = await checkDock();
    assert.ok(expanded.width > resized.width);
    await activate(button('切换为悬浮窗', panel));
    const floating = await bounds(panel);
    assert.equal(await panel.getAttribute('data-mode'), 'floating');
    assert.equal(
      (await page.locator('[data-layout="editor"]').boundingBox()).width,
      width
    );
    assert.equal(await command.inputValue(), draft);
    await moveHandle(
      panel.locator('[data-assistant-move]'),
      -150,
      floating.y > 64 ? -50 : 50
    );
    const moved = await bounds(panel);
    assert.ok(
      moved.x < floating.x && moved.y !== floating.y,
      JSON.stringify(moved)
    );
    const vertical = role('separator', '调整助手高度', panel);
    const edge = await bounds(vertical);
    await moveHandle(
      vertical,
      0,
      edge.y < moved.y + moved.height / 2 ? 60 : -60
    );
    const shorter = await bounds(panel);
    assert.ok(shorter.height < moved.height);
    const side = await bounds(horizontal);
    await moveHandle(
      horizontal,
      side.x < shorter.x + shorter.width / 2 ? 36 : -36,
      0
    );
    const saved = await bounds(panel);
    assert.ok(saved.width < shorter.width);
    assert.ok(
      saved.x >= 0 &&
        saved.y >= 0 &&
        saved.x + saved.width <= width &&
        saved.y + saved.height <= viewport.height
    );
    await snapshot('floating');
    await activate(button('收起助手', panel));
    await ball.waitFor();
    await open();
    assert.equal(await panel.getAttribute('data-mode'), 'floating');
    const reopened = await bounds(panel);
    for (const field of ['x', 'y', 'width', 'height'])
      assert.ok(Math.abs(reopened[field] - saved[field]) <= 1, field);
    assert.equal(await command.inputValue(), draft);
    await activate(button('停靠到右侧', panel));
    await checkDock(expanded.width);
    await activate(button('助手布局', panel));
    await activate(role('menuitem', '恢复默认布局'));
    await checkDock(380);
    assert.equal(await command.inputValue(), draft);
    await command.fill('');
  }
  async function drag() {
    const before = await ball.boundingBox();
    const dock = page.locator('#assistant-dock');
    if (touch) {
      const tabs = await role('tablist', '工作台视图').boundingBox();
      assert.ok(tabs.x + tabs.width <= before.x);
      assert.ok(before.y >= tabs.y - 10);
      assert.deepEqual(await dock.boundingBox(), before);
    }
    const x = before.x + before.width / 2,
      y = before.y + before.height / 2;
    await moveHandle(ball, 3 - x, 105 - y);
    const point = await ball.boundingBox();
    assert.ok(
      point.x >= 0 && point.x <= 20 && point.y >= 56 && point.y < 120,
      JSON.stringify(point)
    );
    assert.equal(await panel.isVisible(), false);
    await page.reload();
    await ball.waitFor();
    assert.deepEqual(await ball.boundingBox(), point);
    if (touch) assert.equal(await dock.isVisible(), false);
    await ball.press('ArrowRight');
    assert.equal((await ball.boundingBox()).x, point.x + 12);
    await ball.press('Home');
    assert.deepEqual(await ball.boundingBox(), before);
    if (touch) assert.deepEqual(await dock.boundingBox(), before);
    await open();
    await checkPanelLayout();
    await command.press('Escape');
    await ball.and(page.locator(':focus')).waitFor();
    await checkHeaders(false);
    await snapshot('collapsed');
    await open();
    if (touch) {
      await page.setViewportSize({ width: 320, height: 360 });
      await command.focus();
      await page.waitForFunction(() => {
        const el = document.activeElement.getBoundingClientRect();
        return el.top > 0 && el.bottom <= innerHeight && el.right <= innerWidth;
      });
      await checkHeaders(true);
      await snapshot('short');
      await page.setViewportSize(viewport);
      await activate(button('收起助手', panel));
      await ball.waitFor();
      await page.waitForFunction(() => {
        const anchor = document
          .getElementById('assistant-dock')
          .getBoundingClientRect();
        const button = document
          .querySelector(
            '[data-assistant] button[aria-label="打开简序 AI 助手"]'
          )
          .getBoundingClientRect();
        return (
          anchor.y > innerHeight - 80 &&
          button.x === anchor.x &&
          button.y === anchor.y
        );
      });
      await open();
    }
  }
  const sentence = '负责每周汇总门店报表，核对异常。';
  async function approve(capability, label, expectedSource) {
    assert.equal(model, true);
    const pending = page.waitForResponse(
      (r) =>
        r.request().method() === 'POST' && r.url() === base + '/agent/consents'
    );
    await activate(button('预览 · ' + label, panel));
    const response = await pending;
    assert.ok(response.ok(), 'consent returned ' + response.status());
    const { input, policy } = await response.json();
    assert.equal(policy.model, 'qwen3:1.7b');
    assert.equal(policy.max_cost_micros, 0);
    assert.match(
      policy.recipient,
      /^http:\/\/(?:127\.0\.0\.1|host\.docker\.internal):11434$/
    );
    assert.equal(input.capability, capability);
    assert.equal(input.source, expectedSource);
    assert.doesNotMatch(
      response.request().postData(),
      /隐藏资料|归档记录|example.org|青屿生活/
    );
    const dialog = page.getByRole('dialog');
    await dialog.getByText(/qwen3:1\.7b/).waitFor();
    assert.match(await dialog.innerText(), /单次费用上限\s*0 美元/);
    if (capability === 'tailor') {
      assert.equal(policy.local_writing, true);
      await dialog.getByText('岗位要求（仅作参考）').waitFor();
      if (input.supplement) await dialog.getByText('已核实补充').waitFor();
    }
    await activate(
      button(capability === 'tailor' ? '确认并共写' : '确认并运行一次', dialog)
    );
    await panel
      .locator('[data-career-suggestion]')
      .waitFor({ timeout: 125000 });
    return input;
  }

  try {
    await page.goto(origin + '/career');
    const company = role('textbox', '公司');
    await company.fill('虚构公司');
    await checkHeaders(false);
    await open();
    await checkHeaders(true);
    if (!touch) {
      // The site and the portal must cross the mobile breakpoint together.
      for (const nextWidth of [820, 821, width]) {
        await page.setViewportSize({ ...viewport, width: nextWidth });
        await checkHeaders(true);
      }
    }
    await activate(role('radio', '转到面试', panel));
    await role('textbox', '面试邀请或轮次').waitFor();
    await role('tab', '面试').and(page.locator(':focus')).waitFor();
    await open();
    await activate(role('radio', '转到经历与岗位', panel));
    assert.equal(await company.inputValue(), '虚构公司');
    await page.evaluate(
      (s) => localStorage.setItem('cvory:v1:auth', JSON.stringify(s)),
      session
    );
    const html =
      '<ul><li><p>' +
      sentence +
      '</p></li><li><p><strong>门店复盘</strong>：' +
      sentence +
      '保留归档记录。</p></li></ul>';
    const created = await api('/resumes', {
      title: '运营专员 · 春季求职 ' + randomUUID().slice(0, 4),
      contract_version: 1,
      template_id: 'classic-single',
      content: {
        basics: {
          full_name: '林知夏',
          email: 'example@example.org',
          target_role: '运营专员',
        },
        sections: [
          {
            id: 'hidden',
            title: '隐藏资料',
            type: 'campus',
            visible: false,
            rich_text_html: '<p>隐藏资料</p>',
          },
          {
            id: 'work',
            title: '工作经历',
            type: 'work',
            items: ['first', 'second'].map((id, i) => ({
              id,
              title: '青屿生活',
              subtitle: i ? '运营专员' : '运营实习生',
              start_month: i ? '2025-03' : '2024-02',
              end_month: i ? '2026-06' : '2024-10',
              content_html: html,
            })),
          },
          { id: 'projects', type: 'projects', title: '项目经历', items: [] },
          {
            id: 'skills',
            type: 'skills',
            title: '专业技能',
            rich_text_html: '<p>使用表格整理门店数据。</p>',
          },
        ],
      },
    });
    const path = '/resumes/' + created.id;
    const before = await api(path);
    await page.goto(origin + '/resume/' + created.id);
    await ball.waitFor();
    await checkHeaders(false);
    await snapshot('entry');
    await drag();
    const unsent = '这句话能更简洁吗？';
    await command.fill(unsent);
    await activate(button('工作经历', panel));
    await page.locator('#entry-title:focus').waitFor();
    await open();
    assert.equal(await command.inputValue(), unsent);
    assert.equal(requests.length, 0);
    await activate(button('针对岗位共写', panel));
    const briefField = role('textbox', '本次岗位要求', panel);
    const factField = role('textbox', '补充本人事实（可选）', panel);
    await briefField.fill('门店运营');
    await factField.fill('整理每周报表');
    await activate(button('更多助手操作', panel));
    await activate(role('menuitem', '预览'));
    await open();
    await activate(button('更多助手操作', panel));
    await activate(role('menuitem', '继续填写'));
    await open();
    assert.equal(await briefField.inputValue(), '门店运营');
    assert.equal(await factField.inputValue(), '整理每周报表');
    assert.equal(await command.inputValue(), unsent);
    assert.equal(requests.length, 0);
    await type('打开基本信息');
    await page.locator('#basics-name:focus').waitFor();
    await open();
    await command.fill('打开预览');
    await command.dispatchEvent('keydown', { key: 'Enter', isComposing: true });
    assert.equal(await command.inputValue(), '打开预览');
    await command.press('Shift+Enter');
    assert.equal(await command.inputValue(), '打开预览\n');
    await activate(button('更多助手操作', panel));
    await role('menuitem', '校对').waitFor();
    await page.keyboard.press('Escape');
    await panel.waitFor();
    await type('你好，你能帮我做什么？');
    const conversation = panel.locator(
      '[data-slot="message-scroller-viewport"]'
    );
    await conversation
      .locator('.typeset')
      .getByText(/我可以帮你定位章节/)
      .waitFor();
    await conversation
      .locator('[data-slot="message"] [data-slot="bubble"]')
      .getByText('你好，你能帮我做什么？', { exact: true })
      .waitFor();
    assert.equal(requests.length, 0);
    await type('发给招聘方');
    await panel.getByText(/没有执行/).waitFor();
    await type('带我去项目经历');
    const title = page.locator('#entry-title');
    await page.locator('#entry-title:focus').waitFor();
    await title.fill('新的项目');
    const trialBody = page.locator('#editor-fields [contenteditable=true]');
    await trialBody.fill(sentence);
    await open();
    await panel.getByText(/新的项目/).waitFor();
    await panel.getByText(sentence, { exact: true }).waitFor();
    if (model) {
      const trial = await approve('rewrite', '用 STAR 改写这句', sentence);
      assert.equal(trial.resume_id, undefined);
      await activate(button('替换试填选段', panel));
      await button('恢复试填原文', panel).waitFor();
      assert.notEqual(await trialBody.innerText(), sentence);
      assert.equal((await api(path)).version, before.version);
      await activate(button('恢复试填原文', panel));
      await trialBody.getByText(sentence, { exact: true }).waitFor();
    }
    await type('打开工作经历');
    const alert = page.getByRole('alertdialog');
    await activate(button('取消', alert));
    assert.equal(await title.inputValue(), '新的项目');
    await activate(button('取消'));
    await open();
    await type('打开校对');
    await button('返回编辑器').waitFor();
    assert.equal(await page.locator('[data-assistant]').count(), 0);
    await activate(button('返回编辑器'));
    await open();
    await type('帮我去第二条工作经历的部门');
    await page.locator('#entry-department:focus').waitFor();
    assert.equal(
      await page.locator('#entry-subtitle').inputValue(),
      '运营专员'
    );
    await open();
    await type('打开第三条工作经历的部门');
    await panel.getByText(/没有找到这条经历/).waitFor();
    assert.equal(
      await page.locator('#entry-subtitle').inputValue(),
      '运营专员'
    );
    await type('带我去第二条工作经历');
    await page.locator('#entry-title:focus').waitFor();
    assert.equal(
      await page.locator('#entry-subtitle').inputValue(),
      '运营专员'
    );
    await open();
    await panel.getByText(/第 2 条/).waitFor();
    await activate(button('下一个片段', panel));
    assert.equal(
      await panel.locator('[data-assistant-quote]').textContent(),
      '门店复盘'
    );
    await activate(button('收起助手'));
    const body = page.locator('#editor-fields [contenteditable=true]');
    const choose = async () => {
      await body.evaluate((el, length) => {
        el.focus();
        const node = el.querySelectorAll('li p')[1].lastChild;
        const selection = window.getSelection();
        selection.setBaseAndExtent(node, 1, node, 1 + length);
      }, sentence.length);
      await page.evaluate(() => new Promise(requestAnimationFrame));
      await open();
      await panel.getByText(/已选文字/).waitFor();
      assert.equal(
        await panel.locator('[data-assistant-quote]').textContent(),
        sentence
      );
    };
    await choose();
    const draft = '对照选中这句准备面试';
    await command.fill(draft);
    if (!touch) {
      // An old inset during resize must never switch the form to mobile tabs.
      const field = await title.elementHandle();
      const richText = await body.elementHandle();
      for (const viewportWidth of [1180, 1179, 1024, 1536, width]) {
        await page.setViewportSize({ ...viewport, width: viewportWidth });
        const box = await bounds(panel);
        await checkHeaders(true);
        const workspace = await page
          .locator('[data-layout="editor"]')
          .boundingBox();
        assert.equal(
          workspace.width,
          viewportWidth >= 1180 ? box.x : viewportWidth
        );
        assert.ok(
          await field.evaluate((el) => el.isConnected),
          'entry title at ' + viewportWidth
        );
        assert.ok(
          await richText.evaluate((el) => el.isConnected),
          'rich text at ' + viewportWidth
        );
      }
      await field.dispose();
      await richText.dispose();
    }
    await activate(button('切换为悬浮窗', panel));
    const original = await bounds(panel);
    const header = panel.locator('[data-assistant-move]');
    await moveHandle(header, 0, -48);
    const raised = await bounds(panel);
    assert.ok(raised.y < original.y);
    await moveHandle(panel.locator('[data-assistant-corner]'), 28, -48);
    const smaller = await bounds(panel);
    await checkHeaders(true);
    assert.ok(smaller.width < raised.width && smaller.height < raised.height);
    assert.equal(smaller.x + smaller.width, raised.x + raised.width);
    assert.equal(smaller.y, raised.y);
    await header.press('ArrowLeft');
    assert.equal((await bounds(panel)).x, smaller.x - 12);
    await role('separator', '调整助手高度', panel).press('ArrowDown');
    assert.equal((await bounds(panel)).height, smaller.height + 12);
    await command.focus();
    await snapshot('writing-window');
    await activate(button('收起助手', panel));
    await open();
    await activate(button('停靠到右侧', panel));
    assert.equal(await command.inputValue(), draft);
    await panel.getByText(/已选文字/).waitFor();
    assert.equal(
      await panel.locator('[data-assistant-quote]').textContent(),
      sentence
    );
    const layout = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('cvory:v1:assistant-layout'))
    );
    assert.deepEqual(Object.keys(layout).sort(), [
      'height',
      'mode',
      'rail',
      'width',
      'x',
      'y',
    ]);
    await command.fill('');
    for (const label of [
      '用 STAR 改写这句',
      '核对经历与冲突',
      '练习面试问答',
    ]) {
      await button('预览 · ' + label, panel).waitFor();
    }
    await snapshot('quote');
    assert.ok(
      !(await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth + 1
      ))
    );
    if (!model) assert.equal(requests.length, 0);
    assert.equal(
      JSON.parse(await storedDrafts(page))[0].content.sections[1].items[1]
        .content_html,
      html
    );
    assert.equal((await api(path)).version, before.version);
    if (model) {
      const submissions = () =>
        requests.filter(
          (r) => r.method() === 'POST' && r.url() === base + '/agent/runs'
        ).length;
      const priorRuns = submissions();
      await activate(button('预览 · 用 STAR 改写这句', panel));
      const dialog = page.getByRole('dialog');
      await dialog.getByText(sentence, { exact: true }).waitFor();
      const dismissed = page.waitForResponse(
        (r) =>
          r.request().method() === 'DELETE' &&
          r.url().includes('/agent/runs/') &&
          r.ok()
      );
      await activate(button('取消', dialog));
      await dismissed;
      assert.equal(submissions(), priorRuns);
      assert.equal(
        await panel.locator('[data-assistant-quote]').textContent(),
        sentence
      );
      for (const [commandText, capability, label] of [
        ['这段经历有哪些地方需要核实？', 'evidence', '核对经历与冲突'],
        ['针对这段经历模拟面试，问我一个问题', 'interview', '练习面试问答'],
      ]) {
        await type(commandText);
        const input = await approve(capability, label, sentence);
        assert.equal(input.context, '');
        assert.equal(await button('替换当前选段', panel).count(), 0);
        await activate(button('撤回并清理', panel));
        await button('查看全部任务', panel).waitFor();
        assert.equal((await api(path)).version, before.version);
      }
      await type('帮我润色一下选中的这句话');
      const selected = await approve('rewrite', '用 STAR 改写这句', sentence);
      await panel
        .getByText('帮我润色一下选中的这句话', { exact: true })
        .waitFor();
      assert.equal(selected.resume_id, created.id);
      assert.equal(selected.expected_version, before.version);
      assert.equal(selected.range_start, 1);
      assert.equal(selected.range_end, 1 + sentence.length);
      assert.equal((await api(path)).version, before.version);
      const suggested = await panel
        .locator('[data-career-suggestion]')
        .innerText();
      assert.notEqual(suggested, sentence);
      await snapshot('compare');
      const calls = requests.filter((r) => r.method() !== 'GET').length;
      await activate(button('切换为悬浮窗', panel));
      await snapshot('compare-window');
      await activate(button('收起助手'));
      await open();
      await activate(button('停靠到右侧', panel));
      await type('采纳');
      await panel.getByText(/输入指令不会改稿/).waitFor();
      await type('再帮我分析一下');
      await panel.getByText(/请先处理建议/).waitFor();
      assert.equal(
        await panel.locator('[data-career-suggestion]').innerText(),
        suggested
      );
      assert.equal(requests.filter((r) => r.method() !== 'GET').length, calls);
      assert.equal((await api(path)).version, before.version);
      const sync = () =>
        page.waitForResponse(
          (r) =>
            r.url() === base + path &&
            ['PATCH', 'PUT'].includes(r.request().method()) &&
            r.ok()
        );
      const written = sync();
      await activate(button('替换当前选段', panel));
      await written;
      const changed = await api(path);
      const expected = structuredClone(before.content);
      expected.sections[1].items[1].content_html = html.replace(
        '：' + sentence,
        () => '：' + suggested
      );
      assert.deepEqual(changed.content, expected);
      assert.equal(
        await panel.locator('[data-assistant-quote]').textContent(),
        suggested
      );
      await snapshot('applied');
      // Undo belongs to the editor toolbar, which is covered by the phone panel.
      await activate(button('收起助手'));
      const restored = sync();
      await activate(button('撤销'));
      await restored;
      assert.deepEqual((await api(path)).content, before.content);
      await choose();
      await type('根据 JD 优化这句');
      const jd = '招聘要求为独立搭建看板，要求 3 年运营经验。';
      await role('textbox', '本次岗位要求', panel).fill(jd);
      const brief = await approve('tailor', '针对岗位共写', sentence);
      assert.equal(brief.context, jd);
      assert.equal(brief.supplement, undefined);
      const prompt = panel.locator('[data-career-question]');
      const beforeSupplement = await prompt.innerText();
      assert.equal(brief.resume_id, created.id);
      assert.equal(brief.range_start, 1);
      assert.equal(brief.range_end, 1 + sentence.length);
      const revoked = page.waitForResponse(
        (r) =>
          r.url().includes('/agent/runs/') &&
          r.request().method() === 'DELETE' &&
          r.ok()
      );
      await activate(button('补充事实或修改岗位要求', panel));
      const addition = '逐店核实 2 处差异';
      await role('textbox', '补充本人事实（可选）', panel).fill(addition);
      await revoked;
      assert.equal(
        await button('预览 · 针对岗位共写', panel).isDisabled(),
        true
      );
      assert.equal(await panel.locator('[data-career-suggestion]').count(), 0);
      await panel.getByRole('switch').click();
      const second = await approve('tailor', '针对岗位共写', sentence);
      assert.equal(second.supplement, addition);
      const afterSupplement = await prompt.innerText();
      assert.notEqual(afterSupplement, beforeSupplement);
      assert.ok(afterSupplement.includes(addition));
      assert.match(afterSupplement, /记录|核实|证据|凭证/);
      const proposed = await panel
        .locator('[data-career-suggestion]')
        .innerText();
      assert.match(proposed, /逐店核实 2 处差异/);
      assert.doesNotMatch(proposed, /看板|3 年/);
      await snapshot('tailor-compare');
      await activate(button('联系草稿与面试练习', panel));
      await button('复制联系草稿', panel).waitFor();
      await role('textbox', '试答（仅留在本次建议中）', panel).fill(
        '先与各店确认当周的报表版本。'
      );
      await snapshot('tailor');
      assert.deepEqual((await api(path)).content, before.content);
      const coWritten = sync();
      await activate(button('替换当前选段', panel));
      await coWritten;
      const tailored = structuredClone(before.content);
      tailored.sections[1].items[1].content_html = html.replace(
        '：' + sentence,
        () => '：' + proposed
      );
      assert.deepEqual((await api(path)).content, tailored);
      await activate(button('收起助手'));
      const restoreOriginal = sync();
      await activate(button('撤销'));
      await restoreOriginal;
      assert.deepEqual((await api(path)).content, before.content);
      // Let the real authorization check finish only after the visible target has changed.
      await choose();
      await approve('rewrite', '用 STAR 改写这句', sentence);
      let release, received;
      const pause = new Promise((resolve) => {
        release = resolve;
      });
      const started = new Promise((resolve) => {
        received = resolve;
      });
      await page.route('**/api/agent/runs/*', async (route) => {
        if (route.request().method() !== 'GET') return route.continue();
        const response = await route.fetch();
        received();
        await pause;
        return route.fulfill({ response });
      });
      try {
        await activate(button('替换当前选段', panel));
        await Promise.race([
          started,
          page.waitForTimeout(5000).then(() => {
            throw Error('missing recheck');
          }),
        ]);
        await activate(button('上一个片段', panel));
        await panel.getByText('门店复盘', { exact: true }).waitFor();
      } finally {
        release();
        await page.unrouteAll({ behavior: 'wait' });
      }
      assert.deepEqual(
        JSON.parse(await storedDrafts(page))[0].content,
        before.content
      );
      await type('我想换一下整份简历的主题颜色，要在哪里设置');
      const action = await approve('navigate', '识别页面操作', '');
      assert.equal(action.resume_id, undefined);
      assert.equal(
        action.context,
        '我想换一下整份简历的主题颜色，要在哪里设置'
      );
      assert.equal(
        await panel.locator('[data-career-suggestion]').innerText(),
        '整稿排版'
      );
      await snapshot('navigation');
      await activate(button('执行页面操作', panel));
    } else {
      await type('打开排版');
    }
    await role('group', '纸面排版').waitFor();
    await open();
    await type('返回编辑');
    await title.waitFor();
    await open();
    const prior = await api(path);
    await type('字号调大');
    await alert.getByText(/11 pt → 12 pt/).waitFor();
    await activate(button('取消', alert));
    assert.equal((await api(path)).version, prior.version);
    await open();
    await type('把行距调小一点');
    await alert.getByText(/1.5 倍 → 1.4 倍/).waitFor();
    const syncStyle = () =>
      page.waitForResponse(
        (r) =>
          r.url() === base + path && r.request().method() === 'PUT' && r.ok()
      );
    const styleChanged = syncStyle();
    await activate(button('应用调整', alert));
    await styleChanged;
    const styled = await api(path);
    assert.equal(styled.content.style_overrides.line_height, 1.4);
    assert.deepEqual(styled.content.sections, before.content.sections);
    const styleRestored = syncStyle();
    await activate(button('撤销'));
    await styleRestored;
    assert.deepEqual((await api(path)).content, before.content);
    await open();
    await type('打开预览');
    await page.locator('article').first().waitFor();
    await open();
    await type('打开邮箱');
    await page.locator('#basics-email:focus').waitFor();
    if (!model) assert.equal(requests.length, 0);
    assert.deepEqual(errors, []);
  } catch (error) {
    await snapshot('failure');
    throw error;
  } finally {
    await context.close();
  }
};
