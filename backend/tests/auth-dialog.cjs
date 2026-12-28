const assert = require('node:assert/strict');

module.exports = async function checkAuthDialog(browser, origin, width) {
  const mobile = width <= 820;
  const twoColumns = width >= 768;
  const page = await browser.newPage({
    viewport: { width, height: 844 },
    hasTouch: mobile,
    isMobile: mobile,
    reducedMotion: 'reduce',
  });
  try {
    const button = (name) => page.getByRole('button', { name, exact: true });
    const dialog = page.getByRole('dialog', { name: '登录简序' });
    const focused = (target) => target.and(page.locator(':focus')).waitFor();
    // Leave the popup on a local page until the user cancels the attempt.
    const url = origin + '/robots.txt';
    await page.route('**/api/auth/providers', (route) =>
      route.fulfill({ json: { github: true, google: true } })
    );
    await page.route('**/api/auth/oauth/start', (route) =>
      route.fulfill({ json: { url, state: 'wait', proof: 'fixture' } })
    );
    await page.goto(origin);
    await button('登录').click();
    const github = button('使用 GitHub 登录');
    const google = button('使用 Google 登录');
    await focused(dialog.getByRole('textbox', { name: '邮箱' }));
    await github.waitFor();
    await page.evaluate(() => document.fonts.ready);
    const art = dialog.locator('[data-auth-art]');
    assert.equal(await art.isVisible(), twoColumns);
    if (twoColumns) {
      await art
        .locator('img')
        .first()
        .evaluate((img) => img.decode());
      const panel = await art.boundingBox();
      assert.ok(panel.x + panel.width < (await github.boundingBox()).x);
    }
    const before = await google.boundingBox();
    await github.focus();
    await page.keyboard.press('Tab');
    await focused(google);
    const [popup] = await Promise.all([
      page.context().waitForEvent('page'),
      page.keyboard.press('Enter'),
    ]);
    await popup.waitForURL(url);
    const pending = button('等待 Google 授权');
    assert.equal(await pending.getAttribute('aria-busy'), 'true');
    assert.equal(await github.isDisabled(), true);
    assert.deepEqual(await pending.boundingBox(), before);
    await focused(button('取消授权'));
    await Promise.all([
      popup.waitForEvent('close'),
      page.keyboard.press('Enter'),
    ]);
    await focused(google);
    assert.equal(await github.isEnabled(), true);
    assert.deepEqual(await google.boundingBox(), before);
    if (mobile) {
      await page.setViewportSize({ width: 568, height: 320 });
      assert.ok(
        await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)
      );
    }
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    await focused(button('登录'));
  } finally {
    await page.close();
  }
};
