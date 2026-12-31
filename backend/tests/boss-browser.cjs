const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs/promises');

async function exercise(browser, width) {
  const { rules, sample } =
    await import('../../frontend/src/lib/storage/job-sample.mjs');
  const origin = process.env.FRONTEND_INTERNAL_URL;
  assert.equal(process.env.APP_ENV, 'test');
  assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
  const mobile = width < 800;
  const context = await browser.newContext({
    viewport: { width, height: mobile ? 844 : 950 },
    hasTouch: mobile,
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url());
    return url.origin === origin || url.hostname === '127.0.0.1'
      ? route.continue()
      : route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  const unexpected = [];
  page.on('pageerror', (error) => unexpected.push(error.message));
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (
      /\/api\/(agent|career|boss)\//.test(url.pathname) ||
      url.hostname.endsWith('zhipin.com')
    )
      unexpected.push(url.pathname);
  });
  const role = (type, name) => page.getByRole(type, { name, exact: true });
  const button = (name) => role('button', name);
  const field = (name) => role('textbox', name);
  const press = async (element) => {
    if (mobile) await element.tap();
    else {
      await element.focus();
      await element.press('Enter');
    }
  };
  const click = async (name) => press(button(name));
  const tab = async (name) => press(role('tab', name));
  async function capture(name) {
    if (process.env.CAREER_CAPTURE_DIR) {
      await fs.mkdir(process.env.CAREER_CAPTURE_DIR, { recursive: true });
      await page.screenshot({
        path: path.join(
          process.env.CAREER_CAPTURE_DIR,
          'boss-' + width + '-' + name + '.png'
        ),
        animations: 'disabled',
      });
    }
    const overflow = await page.evaluate(() =>
      [
        document.documentElement,
        ...document.querySelectorAll('[role="dialog"]'),
      ]
        .filter((el) => el.scrollWidth > el.clientWidth + 1)
        .map((el) => [el.tagName, el.scrollWidth, el.clientWidth])
    );
    assert.deepEqual(overflow, []);
  }
  async function counts(a, b, c) {
    for (const text of ['全部 12', '优先看 ' + a, '待核实 ' + b, '排除 ' + c])
      await button(text).waitFor();
  }
  try {
    await page.goto(origin + '/career');
    await field('公司').waitFor();
    await tab('方向');
    await click('筛选岗位');
    for (const [label, key] of [
      ['职位关键词', 'roles'],
      ['职责技能词', 'skills'],
      ['工作地', 'cities'],
      ['最低月薪（K）', 'minimum'],
      ['屏蔽企业', 'blocked'],
      ['排除词', 'exclude'],
      ['优先考虑', 'prefer'],
    ]) {
      await field(label).fill(rules[key]);
    }
    await click('更多筛选条件');
    await field('工作年限').fill('61');
    assert.equal(await button('应用条件').isDisabled(), true);
    await field('工作年限').fill('2.5');
    await field('期望月薪区间（K）').fill('19-14');
    assert.equal(await button('应用条件').isDisabled(), true);
    await field('期望月薪区间（K）').fill('26-38K');
    await field('行业').fill('虚构行业');
    await field('最近活跃天数').fill('7');
    await press(role('switch', '排除已沟通或已投递'));
    await press(button('派遣'));
    assert.equal(await button('派遣').getAttribute('aria-pressed'), 'true');
    await field('工作年限').scrollIntoViewIfNeeded();
    await capture('extended');
    await click('复制搜索词');
    await page.waitForFunction(async () =>
      (await navigator.clipboard.readText()).includes('Golang')
    );
    assert.equal(
      await page.evaluate(() => navigator.clipboard.readText()),
      '后端 服务端 Java Go Golang 杭州 上海'
    );
    if (process.env.CAREER_CAPTURE_DIR) {
      await page
        .locator('[data-slot="toast"]')
        .first()
        .waitFor({ state: 'hidden' });
      await page.getByRole('dialog').evaluate((el) => el.scrollTo({ top: 0 }));
    }
    await capture('criteria');
    await field('工作年限').fill('');
    await field('期望月薪区间（K）').fill('');
    await field('行业').fill('');
    await field('最近活跃天数').fill('');
    await press(role('switch', '排除已沟通或已投递'));
    await press(button('派遣'));
    await click('更多筛选条件');
    await click('应用条件');
    await click('粘贴岗位');
    await field('岗位表格').fill(sample + '\n残缺行');
    await button('跳过第 15 行').waitFor();
    assert.equal(await button('确认导入 12 个岗位').isDisabled(), true);
    await click('跳过第 15 行');
    await click('确认导入 12 个岗位');
    await counts(3, 4, 5);
    await capture('ranking');
    await click('调整条件');
    await field('最低月薪（K）').fill('22');
    await counts(4, 4, 4);
    await click('取消修改');
    await counts(3, 4, 5);
    await click('修改岗位表格');
    assert.doesNotMatch(await field('岗位表格').inputValue(), /残缺行/);
    await field('岗位表格').fill('职位,描述\n程序员,Web');
    await click('取消导入');
    await counts(3, 4, 5);
    await click('优先看 3');
    await press(button('比较经历').first());
    await field('公司').waitFor();
    assert.equal(await field('公司').inputValue(), '虚构云帆');
    await tab('投递准备');
    assert.equal(await field('渠道').inputValue(), 'BOSS 直聘');
    await field('收件方').fill('林女士');
    await field('联系草稿').fill('能否介绍交易团队的职责？');
    await click('加入投递清单');
    await tab('经历与岗位');
    await click('从候选中选择');
    assert.equal(await button('优先看 3').getAttribute('aria-pressed'), 'true');
    await press(button('比较经历').nth(1));
    await click('取消');
    await page
      .locator('[data-slot="alert-dialog-content"]')
      .waitFor({ state: 'detached' });
    await page.waitForFunction(
      () => document.activeElement?.getAttribute('data-candidate') === '3'
    );
    await press(page.getByRole('dialog').getByRole('button', { name: '关闭' }));
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    await tab('投递准备');
    assert.equal(
      await field('联系草稿').inputValue(),
      '能否介绍交易团队的职责？'
    );
    await tab('经历与岗位');
    await click('从候选中选择');
    await press(button('比较经历').nth(1));
    await click('确认带入');
    await tab('投递准备');
    assert.equal(await field('收件方').inputValue(), '');
    await field('收件方').fill('林女士');
    await field('联系草稿').fill('请问服务端团队如何协作？');
    await click('加入投递清单');
    await page.getByText('投递清单 · 2', { exact: true }).waitFor();
    await page.getByText('同一收件方有多岗', { exact: true }).first().waitFor();
    const item = (roleText) =>
      page.getByRole('button', { name: roleText }).first();
    await press(item(/第1组.*交易后端工程师/));
    await click('移出清单');
    await click('确认移出');
    await press(item(/第2组.*服务端研发工程师/));
    await click('复制本项消息');
    await page.waitForFunction(async () =>
      (await navigator.clipboard.readText()).includes('如何协作')
    );
    await click('加入本页跟进');
    await tab('跟进');
    await press(page.getByRole('button', { name: /第2组.*本页临时/ }));
    await press(role('combobox', '状态依据'));
    await press(role('option', '本人记录仅沟通'));
    await page
      .getByLabel('实际发生时间', { exact: false })
      .fill('2025-10-10T10:10');
    await click('保存跟进');
    await page.getByText(/本人记录仅沟通 · .*2025/).waitFor();
    assert.equal(
      await page.getByText('渠道已确认', { exact: true }).count(),
      0
    );
    await capture('report');
    await tab('经历与岗位');
    await click('从候选中选择');
    await click('修改岗位表格');
    await field('岗位表格').fill('职位,描述\n测试岗,' + '文'.repeat(4001));
    await click('确认导入 1 个岗位');
    await click('比较经历');
    await field('带入的原文选段').fill('文'.repeat(4001));
    assert.equal(await button('使用选段').isDisabled(), true);
    await field('带入的原文选段').fill('文'.repeat(20));
    await click('使用选段');
    await click('确认带入');
    assert.equal(
      await field('岗位描述，每行一项要求').inputValue(),
      '文'.repeat(20)
    );
    await page.reload();
    await field('公司').waitFor();
    assert.equal(await field('公司').inputValue(), '');
    assert.deepEqual(unexpected, []);
    console.log(
      'PASS',
      width,
      'guest screening, preparation, local follow-up, no channel calls'
    );
  } catch (error) {
    await capture('failure').catch(() => {});
    console.error((await page.locator('body').innerText()).slice(-550));
    throw error;
  } finally {
    await context.close();
  }
}
async function main() {
  const browser = await chromium.launch();
  try {
    for (const width of [1360, 390]) await exercise(browser, width);
  } finally {
    await browser.close();
  }
}
if (require.main === module)
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
module.exports = exercise;
