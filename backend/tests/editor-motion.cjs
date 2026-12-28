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
    await button('新建简历').click();
    await button('新建空白简历').first().click();
    const name = page.locator('#basics-name');
    await name.fill('虚构');
    await name.pressSequentially('ABC');
    assert.equal(await name.inputValue(), '虚构ABC');
    if (mobile) {
      const active = tab('填写');
      await active.hover();
      const contrast = await active.evaluate(async (el) => {
        await Promise.all(el.getAnimations().map((a) => a.finished));
        const ctx = document.createElement('canvas').getContext('2d');
        function luminance(color) {
          ctx.fillStyle = color;
          ctx.fillRect(0, 0, 1, 1);
          const [r, g, b] = Array.from(
            ctx.getImageData(0, 0, 1, 1).data,
            (v) => {
              const c = v / 255;
              return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
            }
          );
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        }
        const style = getComputedStyle(el);
        const text = luminance(style.color);
        const fill = luminance(style.backgroundColor);
        return (Math.max(text, fill) + 0.05) / (Math.min(text, fill) + 0.05);
      });
      assert.ok(contrast >= 4.5, 'Selected tab lost contrast on hover');
      await tab('章节').click();
    }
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
