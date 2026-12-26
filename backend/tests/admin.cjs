const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { PrismaService } = require('../dist/core');

module.exports = async function verifyAdmin(app, browser, origin) {
  const db = app.get(PrismaService);
  const code = randomUUID();
  const admin = {
    id: randomUUID(),
    identity: 'google:' + code,
    role: 'admin',
    email: code + '@example.org',
    created_at: new Date(),
  };
  const target = {
    id: randomUUID(),
    identity: 'github:' + randomUUID(),
    email: randomUUID() + '@example.org',
    created_at: new Date(),
  };
  await db.user.createMany({ data: [admin, target] });
  const p = await browser.newPage({ viewport: { width: 320, height: 720 } });
  p.setDefaultTimeout(10000);
  async function checkRole(scope, role) {
    const badge = scope
      .locator('[data-slot="badge"][data-variant="outline"]:visible')
      .filter({ hasText: role });
    await badge.waitFor();
    assert.equal(await badge.locator('svg').count(), 1);
  }
  try {
    await p
      .context()
      .route('https://accounts.google.com/o/oauth2/v2/auth**', (route) => {
        const url = new URL(route.request().url());
        const callback = new URL(url.searchParams.get('redirect_uri'));
        callback.searchParams.set('state', url.searchParams.get('state'));
        callback.searchParams.set('code', code);
        return route.fulfill({
          status: 302,
          headers: { location: callback.href },
        });
      });
    await p.goto(origin + '/resumes');
    await p.getByRole('button', { name: '登录', exact: true }).first().click();
    await p.getByRole('button', { name: '使用 Google 登录' }).click();
    const account = p.getByRole('button', { name: '账号菜单' });
    await account.waitFor();
    assert.equal(p.url(), origin + '/resumes');
    const adminLink = p.locator('a[href="/admin/users"]');
    assert.equal(await adminLink.count(), 0);
    await p.getByRole('button', { name: '打开导航' }).click();
    await p.getByRole('navigation', { name: '主导航' }).waitFor();
    assert.equal(await adminLink.count(), 0);
    await p.keyboard.press('Escape');
    await account.click();
    await p.getByRole('menu').getByText(admin.email).waitFor();
    await checkRole(p.getByRole('menu'), '管理员');
    await p.getByRole('menuitem', { name: '我的账号' }).click();
    await p.getByRole('main').getByText(admin.email).waitFor();
    await checkRole(p.getByRole('main'), '管理员');
    assert.equal(await adminLink.count(), 0);
    await account.click();
    await p.getByRole('menuitem', { name: '用户管理' }).click();
    await p.getByRole('heading', { name: '用户管理' }).waitFor();
    assert.equal(await p.locator('[data-layout="site"] > main').count(), 1);
    assert.equal(await p.locator('aside, [role="tablist"]').count(), 0);
    await p.getByRole('searchbox').fill(target.email);
    await p.getByRole('button', { name: '搜索' }).click();
    await p.getByText('共 1 人', { exact: false }).first().waitFor();
    const manage = p.getByRole('button', { name: '管理 ' + target.email });
    await manage.waitFor();
    const targetRow = p.getByRole('row').filter({ hasText: target.email });
    await checkRole(targetRow, '普通用户');
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth),
      320
    );
    await manage.press('Enter');
    await p.getByRole('menuitem', { name: '停用账号' }).click();
    await p.getByRole('button', { name: '取消' }).click();
    await manage.and(p.locator(':focus')).waitFor();
    await manage.click();
    await p.getByRole('menuitem', { name: '停用账号' }).click();
    // Hold the real request while checking keyboard and screen reader behaviour.
    const gate = Promise.withResolvers();
    const confirm = p.getByRole('button', { name: '确认', exact: true });
    await p.route('**/api/admin/users/action', async (route) => {
      await gate.promise;
      await route.continue();
    });
    try {
      await confirm.click();
      await confirm.and(p.locator('[aria-busy="true"]:disabled')).waitFor();
      assert.ok(await p.getByRole('button', { name: '取消' }).isDisabled());
      await p.keyboard.press('Escape');
      assert.ok(await p.getByRole('alertdialog').isVisible());
    } finally {
      gate.resolve();
    }
    await p.getByText('停用', { exact: true }).waitFor();
    assert.equal(
      (await db.user.findUnique({ where: { id: target.id } })).disabled,
      true
    );
    await p.setViewportSize({ width: 1280, height: 800 });
    await p.getByRole('navigation', { name: '主导航' }).waitFor();
    await checkRole(targetRow, '普通用户');
    assert.equal(await adminLink.count(), 0);
    await manage.click();
    await p.getByRole('menuitem', { name: '启用账号' }).click();
    await p.getByRole('button', { name: '确认' }).click();
    await p.getByText('正常', { exact: true }).waitFor();
    const history = p.getByRole('button', { name: '最近操作' });
    await history.click();
    const dialog = p.getByRole('dialog', { name: '最近操作' });
    await dialog.getByText('启用账号', { exact: true }).first().waitFor();
    await p.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    await history.and(p.locator(':focus')).waitFor();
    assert.equal(await p.getByRole('searchbox').inputValue(), target.email);
    await p.getByRole('combobox', { name: '筛选用户' }).click();
    await p.getByRole('option', { name: '停用账号' }).click();
    await p.getByText('没有匹配的用户').waitFor();
    await p.getByRole('button', { name: '清除筛选' }).click();
    assert.equal(await p.getByRole('searchbox').inputValue(), '');
    await p
      .getByRole('combobox', { name: '筛选用户' })
      .getByText('全部用户')
      .waitFor();
    await p.getByRole('searchbox').fill(admin.email);
    await p.getByRole('searchbox').press('Enter');
    const adminRow = p.getByRole('row').filter({ hasText: admin.email });
    await checkRole(adminRow, '管理员');
    await p.setViewportSize({ width: 320, height: 720 });
    await checkRole(adminRow, '管理员');
  } finally {
    await p.close();
  }
};
