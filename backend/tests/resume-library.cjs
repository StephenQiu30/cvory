const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

// The local NestJS app verifies the OAuth exchange. Only the provider is simulated.
module.exports = async function verifyResumeLibrary(browser, registeredOrigin) {
  // Exercise the same-port alias while the provider accepts only the registered host.
  const origin = registeredOrigin.replace('127.0.0.1', 'localhost');
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  try {
    await page
      .context()
      .route('https://github.com/login/oauth/authorize**', (route) => {
        const params = new URL(route.request().url()).searchParams;
        const callback = new URL(params.get('redirect_uri'));
        assert.equal(callback.href, registeredOrigin + '/auth/callback');
        callback.searchParams.set('state', params.get('state'));
        callback.searchParams.set('code', randomUUID());
        return route.fulfill({
          status: 302,
          headers: { location: callback.href },
        });
      });
    const button = (name) => page.getByRole('button', { name, exact: true });
    const radio = (name) => page.getByRole('radio', { name, exact: true });
    const list = page.getByRole('list', { name: '我的简历' });
    const rows = list.getByRole('listitem');
    await page.goto(origin);
    const bounds = () =>
      page
        .locator(
          '[data-slot="navbar"] > div, main#main-content, [data-slot="footer"] > div'
        )
        .evaluateAll((nodes) =>
          nodes.map((node) => {
            const { x, width } = node.getBoundingClientRect();
            return [x, width];
          })
        );
    const navPosition = () =>
      button('切换主题').evaluate((el) => el.getBoundingClientRect().x);
    const beforeLogin = await navPosition();
    const home = await bounds();
    assert.equal(home.length, 3);
    await button('登录').click();
    await button('使用 GitHub 登录').click();
    await page.waitForURL(origin + '/resumes');
    await button('账号菜单').waitFor();
    await button('新建简历').waitFor();
    assert.equal(
      await page.getByRole('region', { name: '创建简历' }).count(),
      0
    );
    assert.equal(await rows.count(), 0);
    assert.equal(await navPosition(), beforeLogin);
    assert.deepEqual(await bounds(), home);
    assert.equal(
      await page.getByRole('navigation', { name: '个人空间' }).count(),
      0
    );
    const fromAccountMenu = async (name) => {
      await button('账号菜单').click();
      await page.getByRole('menuitem', { name }).click();
    };
    await fromAccountMenu('我的账号');
    await button('编辑资料').click();
    const name = page.getByRole('textbox', { name: '显示名称' });
    await name.fill('林舟');
    await page.route(
      '**/api/auth/me',
      (route) => route.fulfill({ status: 503, json: { detail: 'fixture' } }),
      { times: 1 }
    );
    await button('保存修改').click();
    await page.getByText('资料未能保存，请重试。').waitFor();
    assert.equal(await name.inputValue(), '林舟');
    await button('保存修改').click();
    await page.getByRole('heading', { name: '林舟' }).waitFor();
    await page.reload();
    await page.getByRole('heading', { name: '林舟' }).waitFor();
    assert.deepEqual(await bounds(), home);
    await fromAccountMenu('我的简历');
    await button('新建简历').click();
    await button('新建空白简历').click();
    assert.equal(await page.locator('#basics-name').inputValue(), '');
    const claim = page.waitForResponse(
      (r) =>
        r.url().endsWith('/resumes/claim') && r.request().method() === 'POST'
    );
    await page.locator('#basics-name').fill('林杉');
    assert.equal((await claim).status(), 200);
    await page.waitForFunction(
      () => JSON.parse(localStorage.getItem('cvory:v1:drafts'))[0].remote_id
    );
    await page.getByLabel('返回我的简历').click();
    await list.getByText('已同步到云端').waitFor();
    await button('新建简历').click();
    await button('新建空白简历').click();
    await page.locator('#basics-name').waitFor();
    await page.getByLabel('返回我的简历').click();
    await radio('本机').waitFor();
    assert.equal(await rows.count(), 2);
    await rows.first().getByText('已保存到本机').waitFor();
    const recent = list.getByRole('link', { name: '继续编辑', exact: true });
    assert.equal(await recent.count(), 1);
    await radio('云端').click();
    assert.equal(await rows.count(), 1);
    await list.getByText('已同步到云端').waitFor();
    await page.setViewportSize({ width: 1440, height: 900 });
    await radio('本机').click();
    assert.equal(await rows.count(), 1);
    await list.getByText('已保存到本机').waitFor();
    await radio('全部').click();
    await button('导入简历').click();
    await button('上传简历').waitFor();
    const preview = button('识别并预览');
    assert.equal(await preview.isDisabled(), true);
    await page.locator('#resume-import-file').setInputFiles({
      name: '无效简历.txt',
      mimeType: 'text/plain',
      buffer: Buffer.alloc(0),
    });
    await page.getByText(/这个文件是空的/).waitFor();
    assert.equal(await preview.isDisabled(), true);
    await button('移除文件').click();
    await button('上传简历').waitFor();
    await button('收起').click();
    assert.equal(await page.locator('#resume-import-file').count(), 0);
    await recent.click();
    await page.locator('#basics-name').waitFor();
    assert.equal(await page.locator('#basics-name').inputValue(), '');
  } finally {
    await page.close();
  }
};
