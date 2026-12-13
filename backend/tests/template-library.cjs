const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const { extractPdfText: pdfText } = require('../dist/common');
const { extractResumeText: extract } = require('../dist/modules/imports');
const sharp = require('sharp');
const ids =
  require('../openapi.json').components.schemas.ExportSnapshotRequest.properties
    .template_id.enum;

// Reuse the live NestJS server started in browser.test.cjs.
module.exports = async function checkTemplateLibrary(t, browser, origin) {
  for (const id of ids)
    for (const width of [1440, 390])
      await t.test(id + ' ' + width, async (t) => {
        const mobile = width < 1024;
        const page = await browser.newPage({
          viewport: { width, height: 900 },
          isMobile: mobile,
          hasTouch: mobile,
        });
        t.after(() => page.close());
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        page.setDefaultTimeout(12000);
        const click = (name) =>
          page.getByRole('button', { name, exact: true }).click();
        const paper = page
          .locator('article[data-paper-style="' + id + '"]')
          .first();
        const showPreview = async () => {
          if (mobile)
            await page.getByRole('tab', { name: '预览', exact: true }).click();
        };
        await page.goto(origin);
        await click('对比模板');
        const gallery = page.getByRole('dialog', { name: '对比模板' });
        const card = gallery.locator('a[href="/templates/' + id + '"]');
        await card.scrollIntoViewIfNeeded();
        await card.locator('img').evaluate((img) => img.decode());
        await card.click();
        await page.waitForURL('**/templates/' + id);
        await paper.getByText('林叙白', { exact: true }).waitFor();
        assert.ok(
          await paper.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)
        );
        await click('使用模板');
        await page.waitForURL('**/resume/*');
        await showPreview();
        await click('填写基本信息');
        await page.locator('#basics-name').fill('林杉');
        await page.getByLabel('邮箱', { exact: true }).fill('lin@example.org');
        await click('添加工作经历');
        await page.getByLabel('公司名称').fill('虚构设计工作室');
        await page.getByLabel('岗位名称').fill('产品设计师');
        await page.getByLabel('开始月份').fill('2024-01');
        await page.locator('#entry-current').click();
        await page
          .locator('[role=dialog] [contenteditable=true]')
          .first()
          .fill('完成排版验收');
        await click('保存经历');
        await page.getByRole('dialog').waitFor({ state: 'hidden' });
        await showPreview();
        await paper.getByText('完成排版验收').waitFor();
        await page.getByRole('button', { name: /切换模板，当前/ }).click();
        const sheet = page.getByRole('dialog', { name: '模板与排版' });
        const radios = sheet
          .locator('[role="radio"]')
          .filter({ hasNotText: /示例简历|当前简历/ });
        const current = await radios.evaluateAll((buttons) =>
          buttons.findIndex(
            (button) => button.getAttribute('aria-checked') === 'true'
          )
        );
        assert.equal(current, ids.indexOf(id));
        await radios.nth((current + 1) % ids.length).click();
        await click('完成');
        await page
          .locator(
            'article[data-paper-style="' +
              ids[(current + 1) % ids.length] +
              '"]'
          )
          .first()
          .getByText('完成排版验收')
          .waitFor();
        await page.getByRole('button', { name: /切换模板，当前/ }).click();
        await radios.nth(current).click();
        await click('完成');
        await page.reload();
        await showPreview();
        await paper.getByText('虚构设计工作室', { exact: false }).waitFor();
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth
          )
        );
        const check = (text) => {
          for (const value of [
            '林杉',
            'lin@example.org',
            '虚构设计工作室',
            '产品设计师',
            '2024-01',
            '完成排版验收',
          ])
            assert.ok(text.replace(/\s/g, '').includes(value), value);
        };
        check(await paper.innerText());
        for (const [name, ext] of [
          ['PDF 文档', 'pdf'],
          ['Word 文档', 'docx'],
          ['PNG 图片', 'png'],
        ]) {
          await click('选择导出格式');
          const pending = page.waitForEvent('download', { timeout: 30000 });
          await page.getByRole('menuitem', { name: new RegExp(name) }).click();
          const download = await pending;
          assert.ok(download.suggestedFilename().endsWith('.' + ext));
          const data = await readFile(await download.path());
          if (ext === 'pdf') check(await pdfText(data));
          else if (ext === 'docx')
            check((await extract('edited.docx', data)).text);
          else {
            const image = sharp(data);
            const { width: w, height: h, format } = await image.metadata();
            assert.equal(format, 'png');
            assert.ok(Math.abs(h / w - Math.SQRT2) < 0.01);
            assert.ok((await image.stats()).channels[0].min < 130);
          }
        }
        assert.deepEqual(errors, []);
      });
};
