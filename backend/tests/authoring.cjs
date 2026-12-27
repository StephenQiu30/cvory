const assert = require('node:assert/strict');
const pickMonth = require('./month-picker.cjs');

const drafts = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('cvory:v1:drafts')));
const byName = (page, name, role = 'button') =>
  page.getByRole(role, { name, exact: true });

module.exports = async function verifyAuthoring(
  t,
  browser,
  origin,
  source,
  remoteId
) {
  for (const width of [1440, 390])
    await t.test('locate, proofread and discard on ' + width, async (t) => {
      const mobile = width <= 820;
      const p = await browser.newPage({
        viewport: { width, height: 844 },
        isMobile: mobile,
        hasTouch: mobile,
      });
      t.after(() => p.close());
      p.setDefaultTimeout(10000);
      const click = (name, r) => byName(p, name, r).click();
      await p.goto(origin);
      await click('保存副本并继续编辑');
      await p.locator('#basics-name').waitFor();
      if (!mobile) {
        await click('专注预览');
        await p.waitForFunction(
          () =>
            document.activeElement?.getAttribute('aria-label') ===
            '退出专注预览'
        );
        await p.keyboard.press('Escape');
        await p.waitForFunction(
          () =>
            document.activeElement?.getAttribute('aria-label') === '专注预览'
        );
      }
      const [base] = await drafts(p);
      const work = base.content.sections.find((s) => s.type === 'work');
      const row = work.items[1];
      assert.equal(work.items[0].title, row.title);
      if (mobile) await click('预览', 'tab');
      await p
        .locator('[data-resume-item="' + row.id + '"] [data-field=end_month]')
        .click();
      const end = p.locator('#entry-end_month');
      await p.waitForFunction(
        () => document.activeElement?.id === 'entry-end_month'
      );
      assert.equal(
        await end.textContent(),
        row.end_month.replace('-', ' 年 ') + ' 月'
      );
      // An earlier end is disabled. Changing the start on an existing entry can still reverse the range.
      const afterEnd = String(Number(row.end_month.slice(0, 4)) + 1) + '-01';
      await pickMonth(p, '开始月份', afterEnd);
      await click(mobile ? '导出' : '校对并导出');
      assert.ok(await byName(p, '下载 PDF 文档').isDisabled());
      if (mobile) await click('查看问题');
      await p.getByRole('button', { name: /结束月份不能早于开始月份/ }).click();
      await p.waitForFunction(
        () => document.activeElement?.id === 'entry-end_month'
      );
      await click('撤销');
      assert.deepEqual((await drafts(p))[0].content, base.content);
      if (mobile) await click('章节', 'tab');
      await click('添加章节');
      await byName(p, '自定义章节名称', 'textbox').fill(work.title);
      await click('开始试填');
      await p.waitForFunction(
        () => document.activeElement?.id === 'entry-title'
      );
      assert.ok(await byName(p, '确认添加').isDisabled());
      await p.locator('#entry-title').fill('不应写入的试填');
      if (mobile) await click('预览', 'tab');
      await p.getByText('不应写入的试填', { exact: true }).waitFor();
      await click('取消');
      const [after] = await drafts(p);
      assert.deepEqual(after.content, base.content);
      await p.reload();
      await p.locator('#basics-name').waitFor();
      assert.deepEqual((await drafts(p))[0], after);
      if (!mobile) {
        // Choose in a different order than schema serialization.
        for (const [property, choice] of [
          [/^间距/, '紧凑'],
          [/^字号/, '10 pt'],
          [/^字体/, '思源宋体'],
        ]) {
          await p.getByRole('button', { name: property }).click();
          await click(choice, 'menuitemradio');
        }
        for (let i = 0; i < 3; i++) await click('撤销');
        assert.deepEqual((await drafts(p))[0].content, after.content);
        for (let i = 0; i < 3; i++) await click('重做');
        assert.deepEqual((await drafts(p))[0].content.style_overrides, {
          spacing: 'compact',
          font_size_pt: 10,
          font_family: 'serif',
        });
      }
    });
  await t.test(
    'two devices keep both editions before resolving a cloud conflict',
    async (t) => {
      const storageState = await source.context().storageState();
      async function device(width) {
        const page = await browser.newPage({
          storageState,
          viewport: { width, height: 900 },
        });
        t.after(() => page.close());
        page.setDefaultTimeout(10000);
        await page.goto(origin + '/resume/' + remoteId);
        await page.locator('#basics-name').waitFor();
        return page;
      }
      const a = await device(1440);
      const b = await device(390);
      const update = async (p, name) => {
        const request = p.waitForResponse(
          (r) =>
            r.request().method() === 'PUT' &&
            r.url().endsWith('/resumes/' + remoteId)
        );
        await p.locator('#basics-name').fill(name);
        return (await request).status();
      };
      assert.equal(await update(a, '林杉乙'), 200);
      assert.equal(await update(b, '林杉丙'), 409);
      await byName(b, '覆盖云端').click();
      await byName(b, '返回选择').click();
      await byName(b, '另存副本').click();
      const local = (await drafts(b)).find((d) => d.title.includes('冲突副本'));
      assert.equal(local.content.basics.full_name, '林杉丙');
      assert.ok(!local.remote_id && !local.owner_id && !local.share_token);
      await byName(b, '更多文档操作').click();
      await byName(b, '同步云端', 'menuitem').click();
      await byName(b, '使用云端版本').click();
      await byName(b, '确认替换本机稿').click();
      await b.waitForFunction(
        () => document.querySelector('#basics-name')?.value === '林杉乙'
      );
      assert.ok(
        (await drafts(b)).some(
          (d) => d.id === local.id && d.content.basics.full_name === '林杉丙'
        )
      );
    }
  );
};
