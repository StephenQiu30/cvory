const assert = require('node:assert/strict');

module.exports = async function verifyPublicSite(browser, origin, templateIds) {
  const page = await browser.newPage({ javaScriptEnabled: false });
  try {
    await page.goto(origin + '/?example=graduate&templates=all');
    const canonical = page.locator('link[rel=canonical]');
    const root = await canonical.getAttribute('href');
    assert.equal(new URL(root).pathname, '/');
    assert.equal(new URL(root).search, '');
    const graph = JSON.parse(
      await page.locator('script[type="application/ld+json"]').textContent()
    )['@graph'];
    const faq = graph.find((part) => part['@type'] === 'FAQPage').mainEntity;
    const answers = await page
      .locator('#faq [data-slot=accordion-content]')
      .allTextContents();
    assert.equal(faq.length, answers.length);
    assert.ok(faq.length > 0);
    assert.deepEqual(
      answers,
      faq.map((item) => item.acceptedAnswer.text)
    );
    assert.deepEqual(
      await page.locator('#faq h3').allTextContents(),
      faq.map((item) => item.name)
    );

    const sitemap = await (
      await page.request.get(origin + '/sitemap.xml')
    ).text();
    const links = await page
      .locator('#guides a')
      .evaluateAll((anchors) => anchors.map((a) => a.pathname));
    assert.deepEqual(links.sort(), [
      '/guides/graduate-resume',
      '/guides/import-resume',
      '/guides/one-page-resume',
    ]);
    const urls = Array.from(
      sitemap.matchAll(/<loc>([^<]+)<\/loc>/g),
      (match) => match[1]
    );
    assert.deepEqual(
      urls.sort(),
      ['/', ...links, ...templateIds.map((id) => '/templates/' + id)]
        .map((path) => new URL(path, root).href)
        .sort()
    );
    const summary = await (await page.request.get(origin + '/llms.txt')).text();
    for (const path of links) {
      const response = await page.goto(origin + path);
      assert.equal(response.status(), 200);
      const target = new URL(path, root).href;
      assert.equal(await canonical.getAttribute('href'), target);
      assert.equal(
        await page.locator('meta[property="og:url"]').getAttribute('content'),
        target
      );
      const question = await page.locator('main h1').innerText();
      assert.ok((await page.title()).includes(question));
      assert.ok(summary.includes(question) && summary.includes(target));
      assert.ok((await page.locator('article section').count()) >= 3);
      // A missing stylesheet still leaves all the right tags in the HTML.
      assert.ok(
        await page
          .locator('article section')
          .first()
          .evaluate((section) => {
            const heading = getComputedStyle(section.querySelector('h2'));
            const body = getComputedStyle(section.querySelector('p'));
            return (
              parseFloat(heading.fontSize) > parseFloat(body.fontSize) &&
              parseFloat(body.marginBlockStart) > 0
            );
          })
      );
    }
    assert.equal(
      (await page.goto(origin + '/guides/unknown-guide')).status(),
      404
    );
    for (const path of [
      '/account',
      '/admin/users',
      '/resumes',
      '/resume/example',
      '/print/render',
      '/share/example',
      '/auth/callback',
    ]) {
      const response = await page.request.get(origin + path);
      const policy = response.headers()['x-robots-tag'];
      for (const keyword of ['noindex', 'nofollow', 'nosnippet'])
        assert.ok(policy?.includes(keyword), path + ' ' + keyword);
    }
  } finally {
    await page.close();
  }
};
