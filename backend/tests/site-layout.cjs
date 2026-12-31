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
      for (const width of [320, 390, 768, 820, 821, 1080, 1081, 1440, 1988]) {
        const mobile = width < 821;
        await page.setViewportSize({ width, height: 844 });
        const header = page.locator('[data-slot="navbar"]');
        await header
          .getByRole('button', {
            name: mobile ? '打开导航' : '简历模板',
            exact: true,
          })
          .waitFor();
        await header
          .getByRole('button', { name: '登录', exact: true })
          .waitFor();
        const layout = await page.evaluate(() => {
          const rect = (el) => [el.getBoundingClientRect().x, el.offsetWidth];
          const nav = document.querySelector('[data-slot="navbar"]');
          const preview = document.querySelector('[data-studio-preview]');
          const card = document.querySelector('#examples');
          return {
            navbar: rect(nav),
            previewOutside:
              preview && card && preview.offsetWidth
                ? preview.getBoundingClientRect().right >
                  card.getBoundingClientRect().right
                : false,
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
        assert.deepEqual(layout.navbar, [0, width], label);
        assert.equal(layout.previewOutside, false, label);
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
    await page.goto(origin + '/?templates=all#templates');
    const hero = page.locator('section[aria-labelledby="studio-title"]');
    await hero.getByRole('button', { name: '新建简历', exact: true }).waitFor();
    await hero.getByRole('button', { name: '导入简历', exact: true }).waitFor();
    assert.equal(
      await hero.getByRole('link', { name: /继续编辑|浏览简历模板/ }).count(),
      0
    );
    await page.locator('header button[aria-current="location"]').waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: '打开导航' }).click();
    await page
      .getByRole('link', { name: '全部模板', exact: true })
      .and(page.locator('[aria-current="location"]'))
      .waitFor();
    // A pre-rendered page can be opened in a later calendar year.
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const year = new Date().getFullYear() + 1;
    await page.clock.setFixedTime(new Date(year, 5, 1));
    for (const path of ['/resumes', '/career']) {
      await page.goto(origin + path);
      await page
        .locator('[data-slot="footer"]')
        .getByText(`© ${year} 简序 CVory`, { exact: true })
        .waitFor();
      assert.deepEqual(errors, [], path);
    }
  } finally {
    await page.close();
  }
};
