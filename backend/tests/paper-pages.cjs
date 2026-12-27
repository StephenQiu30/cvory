const assert = require('node:assert/strict');

module.exports = async function checkPaperPages(browser, origin, width) {
  const mobile = width <= 820;
  const page = await browser.newPage({
    viewport: { width, height: 844 },
    isMobile: mobile,
    hasTouch: mobile,
    reducedMotion: 'reduce',
  });
  try {
    const button = (name) => page.getByRole('button', { name, exact: true });
    const tab = (name) => page.getByRole('tab', { name, exact: true });
    const saved = () =>
      page.evaluate(() => localStorage.getItem('cvory:v1:drafts'));
    const paper = page.locator('[data-page-count]:visible');
    const gap = paper.locator('[data-page-number="2"]');
    const navigation = page.getByRole('group', { name: '简历翻页' });
    await page.goto(origin);
    await button('导入简历').click();
    await page
      .getByRole('textbox', { name: '粘贴简历正文' })
      .fill(
        [
          '# 林杉 · 产品设计师',
          '邮箱：lin@example.org',
          '## 教育经历',
          '### 示例学院 | 工业设计 本科 | 2017.09 - 2021.06',
          '## 工作经历',
          '### 示例工坊 | 产品设计师 | 2022.01 - 至今',
          ...Array.from(
            { length: 56 },
            (_, i) =>
              '- 第 ' + (i + 1) + ' 次可用性测试，整理反馈并核对新版原型。'
          ),
        ].join('\n')
      );
    await button('开始编辑').click();
    await page.locator('#basics-name').waitFor();
    if (mobile) {
      await tab('预览').click();
      await button('整页预览').tap();
    }
    await gap.waitFor();
    await page.evaluate(() => document.fonts.ready);
    const draft = await saved();
    const count = Number(await paper.getAttribute('data-page-count'));
    const atPage = async (index) => {
      await navigation
        .getByText(index + ' / ' + count, { exact: true })
        .waitFor();
      await page.waitForFunction((second) => {
        const marker = document.querySelector('[data-page-number="2"]');
        const view = marker?.closest('[inert], [role=region]');
        if (!view) return false;
        return second ? view.scrollTop > 0 : view.scrollTop === 0;
      }, index === 2);
    };
    assert.ok(count >= 2);
    assert.ok(await button('上一页').isDisabled());
    await button('下一页').click();
    await atPage(2);
    if (mobile) {
      await tab('排版').tap();
      await atPage(2);
      await button('试换模板').tap();
      const views = page.getByRole('radiogroup', { name: '对比视图' });
      await views.waitFor();
      const currentPage = (index) =>
        navigation.getByText(index + ' / ' + count, { exact: true }).waitFor();
      await currentPage(2);
      await button('上一页').tap();
      await views.getByRole('radio', { name: /^原稿/ }).tap();
      await currentPage(1);
      await button('下一页').tap();
      await views.getByRole('radio', { name: /^试排/ }).tap();
      await currentPage(2);
      await button('取消').tap();
      await atPage(2);
      await button('放大预览').tap();
    } else {
      const height = (await gap.boundingBox()).height;
      await button('放大').click();
      await button('110%，适应宽度').waitFor();
      assert.equal((await gap.boundingBox()).height, height);
    }
    await atPage(2);
    await button(mobile ? '导出' : '校对并导出').click();
    await atPage(2);
    const preview = await page
      .getByRole('region', { name: '导出纸面' })
      .boundingBox();
    const file = await page.locator('#download-name').boundingBox();
    assert.ok(
      mobile
        ? preview.y + preview.height <= file.y
        : preview.x + preview.width <= file.x
    );
    await button('上一页').click();
    await atPage(1);
    await button('返回修改').click();
    await atPage(1);
    await button('下一页').click();
    await atPage(2);
    if (mobile) await tab('章节').tap();
    await page
      .getByRole('navigation', { name: '章节导航' })
      .getByRole('button', { name: '教育经历', exact: true })
      .click();
    if (mobile) await tab('预览').tap();
    await navigation.getByText('1 / ' + count, { exact: true }).waitFor();
    await page.waitForFunction(() => {
      const region = document.querySelector('[aria-label="简历纸面"]');
      const selected = region
        ?.querySelector('[data-selected]')
        ?.getBoundingClientRect();
      const bounds = region?.getBoundingClientRect();
      return (
        selected &&
        selected.top >= bounds.top - 1 &&
        selected.bottom <= bounds.bottom + 1
      );
    });
    assert.equal(await saved(), draft);
  } finally {
    await page.close();
  }
};
