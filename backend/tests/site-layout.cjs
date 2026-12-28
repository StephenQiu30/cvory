const assert = require('node:assert/strict');

// Compare CSS pixels, not screenshots: font rasterization differs across CI platforms.
module.exports = async function checkSiteLayout(browser, origin) {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    for (const path of [
      '/',
      '/templates/classic-single',
      '/guides/import-resume',
      '/resumes',
    ]) {
      await page.goto(origin + path);
      for (const width of [320, 390, 768, 820, 821, 1080, 1081, 1440]) {
        const mobile = width < 821;
        await page.setViewportSize({ width, height: 844 });
        const header = page.locator('[data-slot="navbar"]');
        await header
          .getByRole('button', {
            name: mobile ? '打开导航' : '简历模板',
            exact: true,
          })
          .waitFor();
        const layout = await page.evaluate(() => {
          const rect = (el) => [el.getBoundingClientRect().x, el.offsetWidth];
          const nav = document.querySelector('[data-slot="navbar"]');
          return {
            overflow: document.documentElement.scrollWidth - innerWidth,
            columns: [
              nav.firstElementChild,
              document.querySelector('main#main-content'),
              document.querySelector('[data-slot="footer"] > div'),
            ].map(rect),
            heights: Array.from(nav.querySelectorAll('button, nav a'))
              .filter((el) => el.offsetWidth)
              .map((el) => el.offsetHeight),
          };
        });
        const label = path + ' @ ' + width;
        assert.equal(layout.overflow, 0, label);
        const gutter = width < 640 ? 16 : width < 1024 ? 24 : 40;
        const content = Math.min(width - 2 * gutter, 1280);
        assert.deepEqual(
          layout.columns,
          Array(3).fill([Math.round((width - content) / 2), content]),
          label
        );
        assert.deepEqual(
          layout.heights,
          mobile ? [44, 44, 44] : [36, 36, 36, 36],
          label
        );
      }
    }
  } finally {
    await page.close();
  }
};
