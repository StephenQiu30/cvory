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
  await t.test(
    'template covers match each example before hydration',
    async (t) => {
      const page = await browser.newPage({ javaScriptEnabled: false });
      t.after(() => page.close());
      for (const [search, prefix] of [
        ['', ''],
        ['?example=graduate', 'graduate-'],
      ]) {
        await page.goto(origin + '/' + search);
        for (const id of templateIds) {
          const cover = page.locator('li#' + id + ' img');
          assert.equal(
            await cover.getAttribute('src'),
            '/templates/' + prefix + id + '.webp'
          );
          await cover.evaluate((img) => img.decode());
        }
      }
    }
  );
  for (const width of [1440, 390]) {
    await t.test(String(width), async (t) => {
      const mobile = width <= 820;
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
      const option = (name) => page.getByRole('option', { name, exact: true });
      const tab = (name) => page.getByRole('tab', { name, exact: true });
      const select = (name) =>
        page.getByRole('combobox', { name, exact: true });
      const id = 'chinese-letter';
      await page.getByRole('radio', { name: '应届' }).click();
      if (mobile) {
        await select('选择模板').click();
        assert.equal(
          await page.getByRole('option').count(),
          templateIds.length
        );
        await page.getByRole('option').nth(templateIds.indexOf(id)).click();
      } else {
        assert.equal(
          await page.getByRole('link', { name: /放大.*纸样/ }).count(),
          templateIds.length
        );
      }
      await page
        .locator('li#' + id)
        .getByText('陈知行', { exact: true })
        .waitFor();
      assert.equal(
        await page.evaluate(() => localStorage.getItem('cvory:v1:drafts')),
        null
      );
      if (mobile) await button('用此模板').click();
      else
        await page
          .locator('li#' + id)
          .getByRole('button', { name: '用此模板' })
          .click();
      await page.waitForURL('**/resume/*');
      if (mobile) await preview();
      await button('填写姓名').click();
      await page.locator('#basics-name').fill('林杉');
      if (!mobile) {
        await button('收起章节栏').click();
        await button('展开章节栏').click();
        await button('管理').click();
        await button('上移项目经历').click();
        await button('下移项目经历').click();
        await button('完成').click();
      }
      await button('添加GitHub').click();
      await page.locator('#basics-github').fill('https://example.org/profile');
      await button('隐藏GitHub').click();
      await button('添加GitHub').click();
      assert.equal(
        await page.locator('#basics-github').inputValue(),
        'https://example.org/profile'
      );
      if (mobile) await tab('章节').click();
      await page
        .getByRole('navigation', { name: '章节导航' })
        .getByRole('button', { name: '工作经历', exact: true })
        .click();
      await page.getByLabel('公司名称').fill('虚构设计工作室');
      await page.getByLabel('开始月份').fill('2024-01');
      await page.getByLabel('结束月份').fill('2023-09');
      assert.ok(await button('确认添加').isDisabled());
      await page.locator('#entry-is_current').click();
      if (mobile) await preview();
      await page.locator('article').getByText('虚构设计工作室').waitFor();
      await button('确认添加').click();
      await page.getByText('已添加到「工作经历」。', { exact: true }).waitFor();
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
      if (mobile) await tab('排版').click();
      await button('试换模板').click();
      const trial = page.getByRole('region', { name: '试排纸面' });
      await trial.getByText('虚构设计工作室').waitFor();
      assert.equal(await trial.getByText('陈知行').count(), 0);
      if (mobile) {
        await select('选择试排模板').click();
        await page.getByRole('option').first().click();
        await button('排版').click();
      } else await page.getByRole('radio', { name: '经典单栏' }).click();
      await select('间距').click();
      await option('紧凑').click();
      if (mobile) await button('继续对比').click();
      await button('应用版式').click();
      await page.getByRole('button', { name: '返回我的简历' }).waitFor();
      await page.reload();
      await page.locator('#basics-name').waitFor();
      const saved = await page.evaluate(
        () => JSON.parse(localStorage.getItem('cvory:v1:drafts'))[0]
      );
      assert.equal(saved.template_id, 'classic-single');
      assert.equal(saved.content.style_overrides.spacing, 'compact');
      assert.equal(saved.content.basics.full_name, '林杉');
      await page.getByLabel('返回我的简历').click();
      await page
        .getByRole('list', { name: '我的简历' })
        .getByRole('listitem')
        .filter({ hasText: '经典单栏' })
        .waitFor();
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
