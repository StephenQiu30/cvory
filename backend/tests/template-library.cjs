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
        const mobile = width <= 820;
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
        const index = ids.indexOf(id);
        if (mobile) {
          await page.getByRole('combobox', { name: '选择模板' }).click();
          await page.getByRole('option').nth(index).click();
        }
        const card = page.locator('a[href="/templates/' + id + '"]');
        await card.scrollIntoViewIfNeeded();
        await page
          .locator('li#' + id)
          .locator('img[data-resume-portrait]')
          .evaluate((img) => img.decode());
        await card.click();
        await page.waitForURL('**/templates/' + id);
        await paper.getByText('林知夏', { exact: true }).waitFor();
        assert.ok(
          await paper.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)
        );
        await click('用此模板');
        await page.waitForURL('**/resume/*');
        const name = page.locator('#basics-name');
        await name.waitFor();
        assert.equal(await name.inputValue(), '');
        await name.fill('林杉');
        await page.locator('#basics-email').fill('lin@example.org');
        if (mobile)
          await page.getByRole('tab', { name: '章节', exact: true }).click();
        await page
          .getByRole('navigation', { name: '章节导航' })
          .getByRole('button', { name: '工作经历', exact: true })
          .click();
        await page.getByLabel('公司名称').fill('虚构设计工作室');
        await page.getByLabel('岗位名称').fill('产品设计师');
        await page.getByLabel('开始月份').fill('2024-01');
        await page.locator('#entry-is_current').click();
        await page
          .locator('#editor-fields [contenteditable=true]')
          .fill('完成排版验收');
        const saved = () =>
          page.evaluate(
            () => JSON.parse(localStorage.getItem('cvory:v1:drafts'))[0]
          );
        assert.equal(
          (await saved()).content.sections.find((s) => s.type === 'work').items
            .length,
          0
        );
        await click('确认添加');
        await showPreview();
        await paper.getByText('完成排版验收').waitFor();
        const choose = async (from, to, apply) => {
          if (mobile)
            await page.getByRole('tab', { name: '排版', exact: true }).click();
          await click('试换模板');
          const active = await saved();
          assert.equal(active.template_id, ids[from]);
          if (mobile) {
            await page.getByRole('combobox', { name: '选择试排模板' }).click();
            const options = page.getByRole('option');
            assert.equal(await options.count(), ids.length);
            await options.nth(to).click();
          } else {
            const radios = page
              .getByRole('radiogroup', { name: '选择试排模板' })
              .getByRole('radio');
            assert.equal(await radios.count(), ids.length);
            assert.equal(
              await radios.nth(from).getAttribute('aria-checked'),
              'true'
            );
            await radios.nth(to).click();
          }
          await page
            .getByRole('region', { name: '试排纸面' })
            .getByText('完成排版验收')
            .waitFor();
          assert.deepEqual(await saved(), active);
          await click(apply ? '应用版式' : '取消');
          await showPreview();
          const expected = ids[apply ? to : from];
          await page
            .locator('article[data-paper-style="' + expected + '"]')
            .getByText('完成排版验收')
            .waitFor();
          const result = await saved();
          assert.equal(result.template_id, expected);
          assert.deepEqual(result.content, active.content);
        };
        const other = (index + 1) % ids.length;
        await choose(index, other, false);
        await choose(index, other, true);
        await choose(other, index, true);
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
        await click(mobile ? '导出' : '校对并导出');
        for (const [name, ext] of [
          ['PDF 文档', 'pdf'],
          ['Word 文档', 'docx'],
          ['PNG 图片', 'png'],
        ]) {
          await page
            .getByRole('radio', { name: name.split(' ')[0], exact: true })
            .click();
          const pending = page.waitForEvent('download', { timeout: 30000 });
          await click('下载 ' + name);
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
