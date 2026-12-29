const assert = require('node:assert/strict');

// Wait for the same end state with and without reduced motion.
async function surface(element) {
  return element.evaluate(async (el) => {
    const animations = el.getAnimations({ subtree: true });
    await Promise.all(animations.map((animation) => animation.finished));
    return {
      fill: getComputedStyle(el).backgroundColor,
      height: el.getBoundingClientRect().height,
    };
  });
}

module.exports = async function checkPaperSurface(page, paper, mobile) {
  const edge = await paper.evaluate(async (article) => {
    await document.fonts.ready;
    const frame = article.closest('[data-paper-frame]');
    const css = getComputedStyle(frame);
    const rect = frame.getBoundingClientRect();
    // Test the hit area, not just the radius. A square white child can cover a rounded parent.
    const covered = [rect.left + 0.5, rect.right - 0.5].map((x) =>
      frame.contains(document.elementFromPoint(x, rect.top + 0.5))
    );
    return {
      covered,
      radius: parseFloat(css.borderTopLeftRadius),
      border: parseFloat(css.borderTopWidth),
      ring: css.boxShadow.includes('0px 0px 0px 1px'),
    };
  });
  assert.ok(edge.radius > 0);
  assert.deepEqual(
    edge.covered,
    [false, false],
    'paper covers the rounded corners'
  );
  assert.equal(edge.border, 0);
  assert.equal(edge.ring, false, 'unexpected outline around paper');
  if (mobile) return;

  const nav = page.getByRole('navigation', { name: '章节导航' });
  const row = nav.locator('[data-slot=item]').filter({
    has: page.getByRole('button', { name: '教育经历', exact: true }),
  });
  const section = paper.locator('[data-resume-section=sec-education]');
  const item = section.locator('[data-resume-item]').first();
  await page.mouse.move(2, 2);
  const idleRow = await surface(row);
  const initial = await surface(section);
  await row.getByRole('button', { name: '教育经历', exact: true }).hover();
  assert.notEqual((await surface(row)).fill, idleRow.fill);
  await item.hover();
  const hovered = await surface(section);
  assert.notEqual(hovered.fill, initial.fill);
  assert.equal(hovered.height, initial.height);
  assert.equal(
    await item.evaluate((el) => getComputedStyle(el).outlineStyle),
    'none'
  );
  assert.deepEqual(await surface(row), idleRow);
  await page.emulateMedia({ media: 'print' });
  assert.equal((await surface(section)).fill, initial.fill);
  await page.emulateMedia({ media: 'screen' });
  await page.mouse.move(2, 2);
  assert.deepEqual(await surface(section), initial);
};
