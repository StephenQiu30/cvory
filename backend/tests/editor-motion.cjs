const assert = require('node:assert/strict');

module.exports = async function checkEditorMotion(browser, origin, width) {
  const mobile = width < 821;
  const page = await browser.newPage({
    viewport: { width, height: 900 },
    isMobile: mobile,
    hasTouch: mobile,
    reducedMotion: 'no-preference',
  });
  const button = (name) => page.getByRole('button', { name, exact: true });
  const tab = (name) => page.getByRole('tab', { name, exact: true });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await page.goto(origin + '/resumes');
    await button('新建空白简历').first().click();
    const name = page.locator('#basics-name');
    await name.fill('虚构');
    await name.pressSequentially('ABC');
    assert.equal(await name.inputValue(), '虚构ABC');
    if (mobile) await tab('章节').click();
    await page
      .getByRole('navigation', { name: '章节导航' })
      .getByRole('button', { name: '工作经历', exact: true })
      .click();
    const company = page.getByLabel('公司名称');
    await company.fill('虚构公司');
    await company.press('ArrowLeft');
    await company.pressSequentially('XYZ');
    assert.deepEqual(
      await company.evaluate((el) => [
        el === document.activeElement,
        el.value,
        el.selectionStart,
      ]),
      [true, '虚构公XYZ司', 6]
    );
    const rich = page.locator('#editor-fields [contenteditable=true]');
    await rich.fill('试写');
    await rich.press('End');
    await rich.pressSequentially('abc123');
    await rich.and(page.locator(':focus')).waitFor();
    if (mobile) {
      const toggle = button('实时预览');
      if ((await toggle.getAttribute('aria-pressed')) === 'false')
        await toggle.click();
    }
    const preview = mobile
      ? page.getByRole('region', { name: '当前段落实时预览' })
      : page.locator('article').first();
    await preview
      .getByText('试写abc123', { exact: true })
      .waitFor({ state: 'attached' });
    const original = await rich.elementHandle();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await rich.press('End');
    await rich.pressSequentially('def');
    await preview
      .getByText('试写abc123def', { exact: true })
      .waitFor({ state: 'attached' });
    await rich.and(page.locator(':focus')).waitFor();
    assert.ok(
      await original.evaluate(
        (el) => el.isConnected && document.activeElement === el
      )
    );
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
};
