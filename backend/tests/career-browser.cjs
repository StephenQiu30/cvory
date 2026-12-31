const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

/** Real browser and API only. Model use is explicitly opt-in and guarded by the displayed local policy. */
module.exports = async function careerBrowser({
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
  const touch = width < 800;
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    hasTouch: touch,
    isMobile: touch,
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const page = await context.newPage();
  const requests = [];
  page.on('request', (r) => {
    if (new URL(r.url()).pathname.startsWith('/api/agent/'))
      requests.push([r.method(), new URL(r.url()).pathname]);
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
  page.setDefaultTimeout(10000);
  const role = (type, name) => page.getByRole(type, { name, exact: true });
  const button = (name) => role('button', name);
  const field = (name) => role('textbox', name);
  const activate = async (item) => {
    await item.scrollIntoViewIfNeeded();
    if (touch) await item.tap();
    else {
      await item.focus();
      await item.press('Enter');
    }
  };
  const tab = async (name) => {
    await activate(role('tab', name));
  };
  async function choice(label, option) {
    const trigger = role('combobox', label);
    await activate(trigger);
    const item = page.getByRole('option', { name: option });
    await item.waitFor();
    if (touch) await item.tap();
    else {
      await item.focus();
      await item.press('Enter');
    }
  }
  async function api(path, method = 'GET', body) {
    const r = await fetch(base + path, {
      method,
      headers: {
        authorization: 'Bearer ' + session.access_token,
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    assert.ok(r.ok, 'fixture ' + path + ' ' + r.status);
    return r.json();
  }
  async function capture(name) {
    const geometry = await page.evaluate(() => {
      const list = document.querySelector('[role=tablist]'),
        panel = document.querySelector('[role=tabpanel]:not([hidden])');
      return {
        overflow: document.documentElement.scrollWidth - innerWidth,
        cover:
          Math.max(
            ...Array.from(
              list.querySelectorAll('[role=tab]'),
              (e) => e.getBoundingClientRect().bottom
            )
          ) - panel.getBoundingClientRect().top,
      };
    });
    assert.ok(
      geometry.overflow < 2 && geometry.cover <= 0,
      JSON.stringify(geometry)
    );
    if (process.env.CAREER_CAPTURE_DIR) {
      await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
      await page.screenshot({
        path:
          process.env.CAREER_CAPTURE_DIR + '/' + width + '-' + name + '.png',
        fullPage: true,
        animations: 'disabled',
      });
    }
  }
  try {
    await page.goto(origin + '/career');
    await field('公司').waitFor();
    await tab('方向');
    await field('现有时间或必要条件').fill('每天只有半小时');
    await page.getByText(/带着.*半小时/).waitFor();
    await activate(button('先暂停'));
    await activate(button('继续准备'));
    await tab('面试');
    await field('面试邀请或轮次').fill('下周参加门店运营一面');
    await field('我的回答').fill('我在门店核对过异常记录。');
    await activate(button('记录回答并继续'));
    await page.getByText(/本次练习 · 1 题/).waitFor();
    await tab('录用比较');
    await field('1 · 书面固定条件').fill('书面 8,000');
    await field('2 · 口头约定').fill('浮动，待确认');
    await capture('offers');
    assert.equal(requests.length, 0);
    const body = {
      title: '虚构母稿 ' + randomUUID().slice(0, 6),
      contract_version: 1,
      template_id: 'classic-single',
      content: {
        basics: { full_name: '示例甲', email: 'example@example.org' },
        sections: [
          {
            id: 'hidden',
            title: '隐藏',
            type: 'skills',
            visible: false,
            rich_text_html: '<p>不应发送</p>',
          },
          {
            id: 'work',
            title: '工作经历',
            type: 'work',
            items: ['first', 'second'].map((id) => ({
              id,
              title: '虚构门店',
              content_html: '<p>负责每周汇总门店报表，核对异常。</p>',
            })),
          },
        ],
      },
    };
    const mother = await api('/resumes', 'POST', body);
    const before = (await api('/resumes')).items.length;
    await page.evaluate(
      (s) => localStorage.setItem('cvory:v1:auth', JSON.stringify(s)),
      session
    );
    await page.goto(origin + '/resumes');
    await role('link', '求职准备').waitFor();
    const more = button(mother.title + '的更多操作');
    await activate(more);
    await activate(role('menuitem', '删除草稿'));
    const deletion = page.getByRole('alertdialog');
    assert.match(await deletion.innerText(), /关联辅助授权会失效.*机会附件/);
    await activate(deletion.getByRole('button', { name: '取消', exact: true }));
    await activate(more);
    await activate(role('menuitem', '求职准备'));
    await page.waitForURL(origin + '/career?resume=' + mother.id);
    await page.getByText(mother.title, { exact: true }).first().waitFor();
    await field('公司').fill('示例公司');
    await field('团队').fill('西区');
    await field('岗位名称').fill('门店运营');
    await field('岗位描述，每行一项要求').fill('搭建数据看板\n汇总门店报表');
    await page.getByText(/请问这是入职前/).waitFor();
    await activate(button('复制询问'));
    await page.getByText('已复制', { exact: true }).first().waitFor();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    assert.match(copied, /搭建数据看板.*请问这是入职前/);
    assert.doesNotMatch(copied, /负责每周|核对异常/);
    await activate(button('暂缓这个岗位'));
    await page.getByText(/未发送申请/).waitFor();
    await activate(button('继续准备'));
    assert.equal((await api('/resumes')).items.length, before);
    await choice('本次选段', /2\. 虚构门店/);
    await field('我具体做了什么').fill('核实每周异常明细');
    await field('团队结果（可留空）').fill('团队完成门店月报');
    await field('另一份资料或待核实的细节').fill('旧稿写三月，周报日期是四月');
    await choice('这条经历的使用范围', /已确认本人贡献/);
    await page.getByText(/请核对时间 三月、四月/).waitFor();
    await capture('source');
    await activate(button('创建岗位副本'));
    await activate(button('创建副本'));
    await page.getByText('岗位副本 · v1', { exact: true }).waitFor();
    const copy = (await api('/resumes')).items.find(
      (r) => r.title === '示例公司 · 西区 · 门店运营' && r.version === 1
    );
    assert.ok(copy);
    if (model) {
      const show = () => activate(button('预览 · 用 STAR 改写这句'));
      await show();
      const dialog = page.getByRole('dialog');
      const preview = await dialog.innerText();
      assert.match(preview, /qwen3:1.7b/);
      assert.match(preview, /(?:127\.0\.0\.1|host\.docker\.internal):11434/);
      assert.match(preview, /0 美元/);
      assert.doesNotMatch(
        preview,
        /不应发送|example@|示例甲|三月|搭建数据看板|团队完成门店月报/
      );
      await activate(dialog.getByRole('button', { name: '取消', exact: true }));
      assert.equal(
        requests.filter(
          ([m, path]) => m === 'POST' && path === '/api/agent/runs'
        ).length,
        0
      );
      await show();
      await activate(button('确认并运行一次'));
      await button('放入改写栏').waitFor({ timeout: 130000 });
      await capture('suggestion');
      const expected = await page
        .locator('[data-career-suggestion]')
        .innerText();
      const target = field('拟替换为');
      const deferred = Promise.withResolvers();
      const checking = Promise.withResolvers();
      await page.route('**/api/agent/runs/*', async (route) => {
        if (route.request().method() !== 'GET') return route.continue();
        const actual = await route.fetch();
        checking.resolve();
        await deferred.promise;
        await route.fulfill({ response: actual });
      });
      await activate(button('放入改写栏'));
      await checking.promise;
      await target.fill('保留刚刚输入的内容');
      deferred.resolve();
      await page
        .getByText('已保留你的新输入', { exact: true })
        .first()
        .waitFor();
      assert.equal(await target.inputValue(), '保留刚刚输入的内容');
      await page.unroute('**/api/agent/runs/*');
      await activate(button('放入改写栏'));
      await page.waitForFunction(
        ({ id, text }) => document.getElementById(id)?.value === text,
        { id: await target.getAttribute('id'), text: expected }
      );
      assert.equal((await api('/resumes/' + copy.id)).version, 1);
      await activate(button('撤回并清理'));
      await activate(button('针对岗位共写'));
      assert.equal(await field('本次岗位要求').inputValue(), '搭建数据看板');
      await field('补充本人事实（可选）').fill('逐店核实 2 处差异');
      await role('switch', '补充内容已核实，属于本人且可以公开').click();
      await activate(button('预览 · 针对岗位共写'));
      await dialog.getByText('逐店核实 2 处差异').waitFor();
      assert.doesNotMatch(
        await dialog.innerText(),
        /团队完成门店月报|旧稿写三月|示例甲/
      );
      await activate(button('确认并共写'));
      await button('放入岗位改写栏').waitFor({ timeout: 125000 });
      await activate(button('放入岗位改写栏'));
      await page.waitForFunction(
        (id) => document.getElementById(id)?.value.includes('2 处差异'),
        await target.getAttribute('id')
      );
      assert.equal(await button('仅采纳到岗位副本').isEnabled(), true);
      assert.doesNotMatch(await target.inputValue(), /搭建数据看板/);
      await activate(button('补充事实或修改岗位要求'));
      await field('本次岗位要求').fill('查看库存');
      assert.doesNotMatch(await target.inputValue(), /2 处差异/);
      assert.equal(await button('仅采纳到岗位副本').isEnabled(), false);
      await target.fill('核实 20 处差异。');
      assert.equal(await button('仅采纳到岗位副本').isEnabled(), false);
      await field('本次岗位要求').fill('盘点库存');
      assert.equal(await target.inputValue(), '核实 20 处差异。');
      assert.equal(await button('放入岗位改写栏').count(), 0);
      assert.equal((await api('/resumes/' + copy.id)).version, 1);
    } else {
      await activate(page.getByRole('switch', { name: '显示辅助' }));
      await role('combobox', '经历来源').waitFor();
      assert.equal(requests.length, 0);
    }
    await field('拟替换为').fill('逐周核对门店报表与异常记录。');
    await activate(button('仅采纳到岗位副本'));
    await button('撤销采纳').waitFor();
    const first = await api('/resumes/' + copy.id);
    assert.equal(first.version, 2);
    const items = first.content.sections[1].items;
    assert.equal(
      items[0].content_html,
      '<p>负责每周汇总门店报表，核对异常。</p>'
    );
    assert.equal(items[1].content_html, '<p>逐周核对门店报表与异常记录。</p>');
    await activate(button('撤销采纳'));
    await page.getByText('岗位副本 · v3', { exact: true }).waitFor();
    assert.equal(
      (await api('/resumes/' + copy.id)).content.sections[1].items[1]
        .content_html,
      items[0].content_html
    );
    await activate(button('准备联系'));
    await field('收件方').fill('recruiting@example.org');
    await field('渠道').fill('邮件');
    const mail = role('link', '打开邮件草稿');
    const url = new URL(await mail.getAttribute('href'));
    assert.equal(url.protocol, 'mailto:');
    assert.equal(decodeURIComponent(url.pathname), 'recruiting@example.org');
    assert.equal(url.searchParams.get('subject'), '门店运营');
    assert.equal(
      url.searchParams.get('body'),
      await field('联系草稿').inputValue()
    );
    // Stop the OS protocol handoff. Exercise the actual link and assert no submission or state change.
    await mail.evaluate((node) =>
      node.addEventListener(
        'click',
        (event) => {
          event.preventDefault();
          node.dataset.checked = 'yes';
        },
        { once: true }
      )
    );
    await activate(mail);
    assert.equal(await mail.getAttribute('data-checked'), 'yes');
    assert.match(await role('combobox', '状态依据').innerText(), /材料已准备/);
    assert.equal((await api('/career/records')).items.length, 0);
    await activate(button('核对并选用 示例公司 · 西区 · 门店运营 · v3'));
    await button('取消选择附件').waitFor();
    await field('下一步').fill('确认下一轮时间');
    await field('约定时间').fill('本周五');
    await tab('跟进');
    await tab('投递准备');
    await button('取消选择附件').waitFor();
    assert.equal(await field('下一步').inputValue(), '确认下一轮时间');
    assert.equal(await field('收件方').inputValue(), 'recruiting@example.org');
    await capture('packet');
    await activate(button('保存到我的机会'));
    await activate(button('确认留存'));
    const record = page
      .getByRole('button', { name: /示例公司 · 西区 · 门店运营/ })
      .first();
    await record.waitFor();
    assert.match(await record.innerText(), /材料已准备/);
    await activate(record);
    for (const state of ['本人记录已投', '提交待核实']) {
      await choice('状态依据', state);
      await activate(button('保存跟进'));
      await record.getByText(state, { exact: true }).waitFor();
      assert.doesNotMatch(await record.innerText(), /渠道已确认/);
    }
    await activate(button('取回当时附件'));
    await page
      .getByText('示例公司 · 西区 · 门店运营', { exact: true })
      .first()
      .waitFor();
    await choice('状态依据', '本人记录已投');
    await field('下一步').fill('核实准备事项');
    await field('约定时间').fill('下周二');
    await activate(button('暂停待办'));
    await page.getByText(/待跟进 · 0/).waitFor();
    await button('恢复待办').waitFor();
    const savedRecord = async () => (await api('/career/records')).items[0];
    const paused = await savedRecord();
    assert.equal(paused.status, 'pending');
    assert.equal(paused.due, '本周五');
    assert.equal(paused.next_action, '确认下一轮时间');
    assert.ok(paused.has_attachment && paused.paused);
    assert.equal(await field('下一步').inputValue(), '核实准备事项');
    await capture('history');
    await tab('录用比较');
    await page.getByText(/待跟进 · 0/).waitFor();
    await tab('跟进');
    await field('查找公司、团队或岗位').fill('东区');
    await record.waitFor({ state: 'hidden' });
    await field('查找公司、团队或岗位').fill('西区');
    await record.waitFor();
    if (!(await button('恢复待办').isVisible())) await activate(record);
    assert.equal(await field('约定时间').inputValue(), '下周二');
    assert.match(
      await role('combobox', '状态依据').innerText(),
      /本人记录已投/
    );
    await activate(button('移除附件'));
    await activate(
      page.getByRole('alertdialog').getByRole('button', { name: '确认' })
    );
    await page.getByText(/原附件已移除/).waitFor();
    const detached = await savedRecord();
    assert.equal(detached.status, 'pending');
    assert.equal(detached.next_action, '确认下一轮时间');
    assert.equal(detached.has_attachment, false);
    assert.equal(await field('约定时间').inputValue(), '下周二');
    await activate(button('保存跟进'));
    await activate(button('改期前的约定'));
    await page.getByText(/本周五 · 确认下一轮时间/).waitFor();
    const rescheduled = await savedRecord();
    assert.equal(rescheduled.status, 'reported');
    assert.equal(rescheduled.due, '下周二');
    assert.equal(rescheduled.agreements[0].due, '本周五');
    assert.equal(rescheduled.paused, true);
    await activate(button('删除记录'));
    await activate(
      page.getByRole('alertdialog').getByRole('button', { name: '确认' })
    );
    await record.waitFor({ state: 'hidden' });
    await tab('经历与岗位');
    const peer = await context.newPage();
    await peer.goto(origin + '/career?resume=' + copy.id);
    await peer.getByText('岗位副本 · v3', { exact: true }).waitFor();
    await peer.getByRole('combobox', { name: '本次选段' }).click();
    await peer.getByRole('option', { name: /2\. 虚构门店/ }).click();
    await peer.getByRole('combobox', { name: '这条经历的使用范围' }).click();
    await peer.getByRole('option', { name: /已确认本人贡献/ }).click();
    await peer
      .getByRole('textbox', { name: '拟替换为' })
      .fill('另一端的核对说明');
    await peer.getByRole('button', { name: '仅采纳到岗位副本' }).click();
    await peer.getByText('岗位副本 · v4', { exact: true }).waitFor();
    await peer.close();
    await field('拟替换为').fill('迟到的修改');
    await activate(button('仅采纳到岗位副本'));
    await button('重载并重新比较').waitFor();
    await page.getByText('另一端的核对说明', { exact: true }).first().waitFor();
    await capture('conflict');
    await activate(button('重载并重新比较'));
    await page.getByText('岗位副本 · v4', { exact: true }).waitFor();
    await choice('这条经历的使用范围', /已确认本人贡献/);
    assert.equal(await field('拟替换为').inputValue(), '迟到的修改');
    await choice('与本人经历的关系', /直接依据/);
    assert.ok(
      (
        await page.locator('ol').filter({ hasText: '搭建数据看板' }).innerText()
      ).includes('另一端的核对说明')
    );
    await choice('这条经历的使用范围', /保密/);
    await choice('本次选段', /1\. 虚构门店/);
    assert.doesNotMatch(
      await page.locator('ol').filter({ hasText: '搭建数据看板' }).innerText(),
      /另一端的核对说明/
    );
    await activate(button('准备联系'));
    await page.getByText(/含有本页标为保密的经历/).waitFor();
    assert.equal(
      await page.getByRole('button', { name: /核对并选用/ }).count(),
      0
    );
    assert.match(
      (await api('/resumes/' + copy.id)).content.sections[1].items[1]
        .content_html,
      /另一端的核对说明/
    );
    assert.equal((await api('/resumes/' + mother.id)).version, 1);
    await tab('经历与岗位');
    await choice('经历来源', /手动粘贴/);
    // Reload the same protected copy after an editor split a text node for bold formatting.
    const savedCopy = await api('/resumes/' + copy.id);
    savedCopy.content.sections[1].items[1].content_html =
      '<p><strong>另一端</strong>的核对说明</p>';
    await api('/resumes/' + copy.id, 'PUT', {
      title: savedCopy.title,
      template_id: savedCopy.template_id,
      content: savedCopy.content,
      contract_version: savedCopy.contract_version,
      expected_version: savedCopy.version,
    });
    await choice('经历来源', /示例公司 · 西区 · 门店运营 · v4/);
    await page.getByText('岗位副本 · v5', { exact: true }).waitFor();
    await page.getByText(/保密片段已变化/).waitFor();
    await activate(button('准备联系'));
    await page.getByText(/含有本页标为保密的经历/).waitFor();
    assert.equal(
      await page.getByRole('button', { name: /核对并选用/ }).count(),
      0
    );
    await tab('经历与岗位');
    await choice('经历来源', /手动粘贴/);
    const paste = field('粘贴原文，每行一条');
    await paste.fill('客户甲项目。\n整理门店周报。');
    await choice('本次选段', /客户甲项目/);
    await choice('这条经历的使用范围', /保密/);
    await paste.fill('客户甲，项目。\n整理门店周报。');
    await choice('本次选段', /客户甲，项目/);
    await page.getByText(/保密片段已变化/).waitFor();
    assert.equal(
      await role('combobox', '这条经历的使用范围').isDisabled(),
      true
    );
    await activate(button('重新核对本稿的公开范围'));
    await activate(button('已核对本稿'));
    await choice('这条经历的使用范围', /已确认本人贡献/);
    await tab('面试');
    await role('switch', '引用已选经历').click();
    const originalQuestion = '关于“客户甲，项目。”，你亲自做了什么？';
    await page.getByText(originalQuestion, { exact: true }).waitFor();
    await field('我的回答').fill('先对照客户记录。');
    await tab('经历与岗位');
    await choice('本次选段', /整理门店周报/);
    await choice('这条经历的使用范围', /已确认本人贡献/);
    await tab('面试');
    await page.getByText(originalQuestion, { exact: true }).waitFor();
    assert.equal(await field('我的回答').inputValue(), '先对照客户记录。');
    assert.equal(await button('预览 · 练习面试问答').count(), 0);
    await role('switch', '引用已选经历').click();
    await activate(button('记录原题回答并换题'));
    await page
      .getByText('关于“整理门店周报。”，你亲自做了什么？', { exact: true })
      .waitFor();
    assert.equal(await field('我的回答').inputValue(), '');
    await activate(button('本次练习 · 1 题'));
    await page.getByText(originalQuestion, { exact: true }).waitFor();
    await page.getByText('先对照客户记录。', { exact: true }).waitFor();
    assert.deepEqual(errors, []);
  } catch (err) {
    if (process.env.CAREER_CAPTURE_DIR)
      await page.screenshot({
        path: process.env.CAREER_CAPTURE_DIR + '/' + width + '-failure.png',
        fullPage: true,
      });
    throw err;
  } finally {
    await context.close();
  }
};
