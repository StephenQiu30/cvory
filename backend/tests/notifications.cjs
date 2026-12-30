const assert = require('node:assert/strict');

module.exports = async function checkNotifications(browser, origin, width) {
  const page = await browser.newPage({
    viewport: { width, height: width < 821 ? 740 : 900 },
    hasTouch: width < 821,
    reducedMotion: 'reduce',
  });
  try {
    const button = (name) =>
      page.getByRole('button', { name, exact: true }).first();
    const toast = page.locator('[data-slot="toast"]');
    // A normal click can wait out the toast and hide an overlap.
    async function assertUncovered(target) {
      const [a, b] = await Promise.all([
        target.boundingBox(),
        toast.boundingBox(),
      ]);
      assert.ok(a && b);
      assert.ok(
        a.x + a.width <= b.x ||
          b.x + b.width <= a.x ||
          a.y + a.height <= b.y ||
          b.y + b.height <= a.y,
        `Toast obscured ${(await target.getAttribute('aria-label')) || (await target.innerText())}`
      );
    }
    const dialog = page.getByRole('dialog', { name: '登录简序' });
    await page.route('**/api/**', (route) =>
      route.fulfill({ status: 503, json: { detail: 'internal_test_failure' } })
    );
    await page.goto(origin);
    await button('登录').click();
    const login = dialog.getByRole('button', { name: '登录', exact: true });
    await dialog.waitFor();
    await dialog
      .getByRole('textbox', { name: '邮箱' })
      .fill('test@example.org');
    await dialog.locator('#auth-password').fill('example-password');
    await page.evaluate(() => document.fonts.ready);
    await dialog.evaluate((el) =>
      Promise.all(el.getAnimations().map((a) => a.finished))
    );
    await login.focus();
    const before = await login.boundingBox();
    await login.click();
    await toast.or(dialog.getByRole('alert')).first().waitFor();
    assert.equal(await toast.count(), 1);
    assert.doesNotMatch(
      await page.locator('body').innerText(),
      /internal_test_failure/
    );
    assert.deepEqual(await login.boundingBox(), before);
    await assertUncovered(login);
    if (width < 821) {
      const portrait = page.viewportSize();
      await page.setViewportSize({ width: 568, height: 320 });
      await assertUncovered(
        dialog.getByRole('button', { name: '关闭', exact: true })
      );
      await login.scrollIntoViewIfNeeded();
      await assertUncovered(login);
      await page.setViewportSize(portrait);
    }
    await button('关闭提示').click();
    await toast.waitFor({ state: 'hidden' });
    assert.ok(await dialog.isVisible());
    await login.click();
    await toast.waitFor();
    await page.keyboard.press('F8');
    assert.ok(
      await page
        .locator('[data-slot="toast-viewport"]')
        .evaluate((el) => el.contains(document.activeElement))
    );
    await page.keyboard.press('Escape');
    await toast.waitFor({ state: 'hidden' });
    assert.ok(await dialog.isVisible());
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });

    await button('保存副本并继续编辑').click();
    const name = page.locator('#basics-name');
    await name.waitFor();
    await page
      .getByRole('button', { name: /修改稿名/ })
      .first()
      .click();
    const title = page.locator('#resume-rename-input');
    await title.fill(
      '林知夏的产品设计师求职简历（上海与杭州互联网公司秋季招聘）'
    );
    // Enter the field between dialog removal and Radix's deferred focus return.
    await name.evaluate((input) => {
      const dialog = document
        .querySelector('#resume-rename-input')
        .closest('[role=dialog]');
      const observer = new MutationObserver(() => {
        if (dialog.isConnected) return;
        observer.disconnect();
        input.focus();
      });
      observer.observe(document.body, { childList: true, subtree: true });
    });
    await button('保存名称').click();
    await title.waitFor({ state: 'detached' });
    await require('./stored-drafts.cjs')(page);
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => {
      const write = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key.endsWith(':drafts'))
          throw new DOMException('Full', 'QuotaExceededError');
        return write.call(this, key, value);
      };
      window.restoreStorage = () => {
        Storage.prototype.setItem = write;
      };
    });
    const pos = await name.boundingBox();
    assert.ok(await name.evaluate((el) => el === document.activeElement));
    await name.fill('林知夏测试');
    await toast.waitFor();
    assert.deepEqual(await name.boundingBox(), pos);
    assert.ok(await name.evaluate((el) => el === document.activeElement));
    await button('关闭提示').click();
    await toast.waitFor({ state: 'hidden' });
    await button('未保存').click();
    assert.equal(await button('备份 JSON').count(), 0);
    await button('重试保存').click();
    await toast.getByText('仍未保存，请保留此页').waitFor();
    assert.equal(await name.inputValue(), '林知夏测试');
    const recovery = button('未保存');
    await assertUncovered(recovery);
    await recovery.click();
    await toast.waitFor({ state: 'hidden' });
    await page.evaluate(() => window.restoreStorage());
    await button('重试保存').click();
    await page.getByText('已保存到本机', { exact: true }).first().waitFor();
    await page.reload();
    assert.equal(await name.inputValue(), '林知夏测试');

    await button(width < 821 ? '导出' : '校对并导出').click();
    const download = button('下载 PDF 文档');
    await download.click();
    await toast.getByText('导出未完成').waitFor();
    await assertUncovered(download);
    assert.doesNotMatch(await toast.innerText(), /internal_test_failure/);
  } finally {
    await page.close();
  }
};
