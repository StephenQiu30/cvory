const { test } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const templateIds =
  require('../openapi.json').components.schemas.ExportSnapshotRequest.properties
    .template_id.enum;
test('guest can add an experience with live preview and reopen the saved draft', async (t) => {
  const origin = process.env.FRONTEND_INTERNAL_URL;
  assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  for (const width of [1440, 390]) {
    await t.test(String(width), async (t) => {
      const mobile = width < 1280;
      const page = await browser.newPage({
        viewport: { width, height: 844 },
        isMobile: mobile,
        hasTouch: mobile,
      });
      t.after(() => page.close());
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.setDefaultTimeout(10000);
      const button = (name) => page.getByRole('button', { name, exact: true });
      const preview = () =>
        page.getByRole('tab', { name: '预览', exact: true }).click();
      await page.goto(origin);
      await button('对比模板').click();
      const gallery = page.getByRole('dialog', { name: '对比模板' });
      await gallery.waitFor();
      assert.equal(
        await gallery.getByRole('link', { name: /完整纸样/ }).count(),
        templateIds.length
      );
      assert.ok(
        await gallery.evaluate((el) => el.scrollWidth <= el.clientWidth)
      );
      await page.keyboard.press('Escape');
      await gallery.waitFor({ state: 'hidden' });
      await page.getByRole('radio', { name: '中文书简' }).click();
      await button('新建空白简历').click();
      await page.waitForURL('**/resume/*');
      if (mobile) await preview();
      await button('填写基本信息').click();
      await page.locator('#basics-name').fill('林杉');
      if (!mobile) {
        await button('收起模块栏').click();
        await button('展开模块栏').click();
        await button('上移项目经历').click();
        await button('下移项目经历').click();
      }
      await button('添加GitHub').click();
      await page.locator('#basics-github').fill('https://example.org/profile');
      await button('隐藏GitHub').click();
      await button('添加GitHub').click();
      assert.equal(
        await page.locator('#basics-github').inputValue(),
        'https://example.org/profile'
      );
      await button('添加工作经历').click();
      await page.getByLabel('公司名称').fill('虚构设计工作室');
      await page.getByLabel('开始月份').fill('2024-01');
      await page.getByLabel('结束月份').fill('2023-09');
      assert.ok(await button('保存经历').isDisabled());
      await page.locator('#entry-current').click();
      await button('保存经历').click();
      await page.getByRole('dialog').waitFor({ state: 'hidden' });
      await page.reload();
      if (mobile) await preview();
      await page
        .locator('article')
        .getByText('虚构设计工作室', { exact: false })
        .first()
        .waitFor();
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth
        )
      );
      await page.getByRole('button', { name: /切换模板，当前/ }).click();
      const sheet = page.getByRole('dialog', { name: '模板与排版' });
      const papers = sheet.locator('article');
      await papers.nth(templateIds.length - 1).waitFor();
      assert.equal(
        await papers.filter({ hasText: '虚构设计工作室' }).count(),
        templateIds.length
      );
      await sheet.getByRole('radio', { name: '示例简历' }).click();
      assert.equal(
        await papers.filter({ hasText: '虚构设计工作室' }).count(),
        0
      );
      await sheet.getByRole('radio', { name: '经典单栏' }).click();
      await sheet.getByRole('tab', { name: '调整排版' }).click();
      await sheet.getByRole('radio', { name: '紧凑' }).click();
      await button('完成').click();
      await page.reload();
      await page.locator('#basics-name').waitFor();
      const saved = await page.evaluate(
        () => JSON.parse(localStorage.getItem('cvory:v1:drafts'))[0]
      );
      assert.equal(saved.template_id, 'classic-single');
      assert.equal(saved.content.style_overrides.spacing, 'compact');
      assert.equal(saved.content.basics.full_name, '林杉');
      await page.getByLabel('返回我的简历').click();
      await page.getByText('经典单栏', { exact: true }).first().waitFor();
      const more = page.getByRole('button', { name: /的更多操作$/ }).first();
      await more.click();
      await page.getByRole('menuitem', { name: '重命名' }).click();
      const name = '设计实习' + 'A'.repeat(111);
      await page.locator('#resume-rename-input').fill(name);
      await button('保存名称').click();
      await page.getByRole('link', { name, exact: true }).waitFor();
      await page.getByLabel('列表视图').click();
      await page.getByLabel('搜索我的简历').fill('经典单栏');
      await more.click();
      await page.getByRole('menuitem', { name: '删除草稿' }).click();
      const cancel = button('取消');
      await cancel.click();
      await page.waitForFunction(() =>
        document.activeElement
          ?.getAttribute('aria-label')
          ?.endsWith('的更多操作')
      );
      assert.deepEqual(errors, []);
    });
  }
});
