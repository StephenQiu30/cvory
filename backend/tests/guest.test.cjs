const { test } = require('node:test');
const assert = require('node:assert/strict');
const pickMonth = require('./month-picker.cjs');
const checkPaperSurface = require('./paper-surface.cjs');
const { chromium } = require('playwright');

const storedDrafts = require('./stored-drafts.cjs');

const templateIds =
  require('../openapi.json').components.schemas.ExportSnapshotRequest.properties
    .template_id.enum;
test('guest can add an experience with live preview and reopen the saved draft', async (t) => {
  const origin = process.env.FRONTEND_INTERNAL_URL;
  assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  await t.test(
    'automatic claim preserves in-flight edits and enables read-only QR sharing',
    async (t) => {
      const context = await browser.newContext();
      const p = await context.newPage(),
        user = {
          id: 'fixture',
          role: 'user',
          email: 'demo@example.com',
          provider: 'github',
        };
      t.after(() => context.close());
      p.setDefaultTimeout(6000);
      await p.addInitScript(
        (user) =>
          localStorage.setItem(
            'cvory:v1:auth',
            JSON.stringify({
              user,
              access_token: 'sample',
              refresh_token: 'sample',
            })
          ),
        user
      );
      let releaseSave;
      const firstSave = new Promise((resolve) => {
        releaseSave = resolve;
      });
      t.after(() => releaseSave());
      let claims = 0,
        saves = [],
        release;
      const pause = new Promise((r) => (release = r));
      await p.route('**/api/**', async (r) => {
        const q = r.request(),
          url = q.url(),
          send = (json) =>
            r.fulfill({
              json,
              headers: { 'access-control-allow-origin': origin },
            });
        if (url.endsWith('/auth/me')) return send(user);
        if (url.endsWith('/claim')) {
          claims++;
          await pause;
          return send({
            resume: {
              ...q.postDataJSON(),
              id: 'sample',
              version: 1,
              updated_at: new Date().toISOString(),
              share_enabled: false,
              share_token: null,
            },
            already_claimed: false,
          });
        }
        if (q.method() === 'PUT') {
          const data = q.postDataJSON();
          saves.push(data);
          if (saves.length === 1) await firstSave;
          return send({
            version: data.expected_version + 1,
            updated_at: new Date().toISOString(),
          });
        }
        if (q.method() === 'PATCH')
          return send({ share_enabled: true, share_token: 'demo' });
        return send([]);
      });
      await p.goto(origin + '/resumes');
      const click = (name) =>
        p.getByText(name, { exact: true }).first().click();
      await click('新建简历');
      await click('新建空白简历');
      const input = p.locator('#basics-name');
      const request = p.waitForRequest('**/claim');
      await input.fill('林杉');
      await request;
      await input.fill('林杉乙');
      const sibling = await p.context().newPage();

      await sibling.route(origin + '/lock-test', (route) =>
        route.fulfill({ contentType: 'text/html', body: '<html></html>' })
      );
      await sibling.goto(origin + '/lock-test');
      const lockName = await p.evaluate(
        () =>
          'cvory:sync:' +
          JSON.parse(localStorage.getItem('cvory:v1:drafts'))[0].id
      );
      await sibling.evaluate(
        (name) =>
          new Promise((ready) => {
            navigator.locks.request(
              name,
              () =>
                new Promise((done) => {
                  window.releaseLock = done;
                  ready();
                })
            );
          }),
        lockName
      );
      release();
      await sibling.waitForFunction(
        async (name) =>
          (await navigator.locks.query()).pending.some(
            (lock) => lock.name === name
          ),
        lockName,
        { timeout: 5000 }
      );
      assert.equal(saves.length, 0);
      const writing = p.waitForRequest((req) => req.method() === 'PUT');
      await sibling.evaluate(() => window.releaseLock());
      await writing;
      await input.fill('林杉丙');
      releaseSave();
      await p.getByText('已同步到云端').first().waitFor();
      assert.equal(claims, 1);
      assert.deepEqual(
        saves.map((s) => [s.content.basics.full_name, s.expected_version]),
        [
          ['林杉乙', 1],
          ['林杉丙', 2],
        ]
      );
      await p.getByRole('button', { name: '更多文档操作' }).click();
      assert.equal(await p.getByText(/同步云端|备份 JSON/).count(), 0);
      await p.keyboard.press('Escape');
      await p.getByRole('button', { name: '分享', exact: true }).click();
      await p.locator('#share-enabled').click();
      await p.getByRole('img', { name: '只读分享二维码' }).waitFor();
    }
  );
  await t.test(
    'restores the account without a guest frame and shares theme and profile changes',
    async (t) => {
      const page = await browser.newPage();
      t.after(() => page.close());
      page.setDefaultTimeout(5000);
      const user = {
        id: 'fixture',
        email: 'demo@example.com',
        display_name: '测试甲',
        role: 'user',
        provider: 'github',
      };
      await page.addInitScript(() => {
        window.guestFrame = false;
        new MutationObserver(() => {
          if (
            [...document.querySelectorAll('header button')].some(
              (el) => el.textContent.trim() === '登录'
            )
          )
            window.guestFrame = true;
        }).observe(document, { childList: true, subtree: true });
      });
      await page.goto(origin);
      // Finish the guest bootstrap before seeding the session for the reload.
      await page
        .locator('header')
        .getByRole('button', { name: '登录', exact: true })
        .waitFor();
      await page.evaluate(
        (user) =>
          localStorage.setItem(
            'cvory:v1:auth',
            JSON.stringify({
              user,
              access_token: 'sample',
              refresh_token: 'sample',
            })
          ),
        user
      );
      let reads = 0;
      await page.route('**/api/auth/me', async (route) => {
        if (route.request().method() === 'PATCH')
          user.display_name = route.request().postDataJSON().display_name;
        else reads++;
        return route.fulfill({
          json: user,
          headers: { 'access-control-allow-origin': origin },
        });
      });
      const button = (name) => page.getByRole('button', { name, exact: true });
      await page.reload();
      await button('账号菜单').waitFor();
      assert.equal(await page.evaluate(() => window.guestFrame), false);
      await button('账号菜单').click();
      await page.getByRole('menuitem', { name: '我的账号' }).click();
      await button('编辑资料').click();
      await page.getByLabel('显示名称', { exact: true }).fill('测试乙');
      await button('保存修改').click();
      await page.getByRole('heading', { name: '测试乙' }).waitFor();
      assert.equal(reads, 1);
      await page.getByText('深色', { exact: true }).click();
      await page.locator('html.dark').waitFor();
      await page.reload();
      await page.locator('html.dark').waitFor();
      await page.getByRole('heading', { name: '测试乙' }).waitFor();
      assert.equal(await page.evaluate(() => window.guestFrame), false);
    }
  );
  await t.test(
    'shared site gutters and navigation sizes across breakpoints',
    () => require('./site-layout.cjs')(browser, origin)
  );
  await t.test(
    'public pages expose readable, consistent metadata without JavaScript',
    () => require('./public-site.cjs')(browser, origin, templateIds)
  );
  await t.test(
    'template covers match each example before hydration',
    async (t) => {
      const page = await browser.newPage({ javaScriptEnabled: false });
      t.after(() => page.close());
      for (const [search, prefix] of [
        ['?templates=all', ''],
        ['?example=graduate&templates=all', 'graduate-'],
      ]) {
        await page.goto(origin + '/' + search);
        for (const id of templateIds) {
          const cover = page.locator('li#' + id + ' img');
          assert.equal(
            await cover.getAttribute('src'),
            '/templates/' + prefix + id + '.webp'
          );
          await cover.evaluate((img) => img.decode());
        }
      }
    }
  );
  await t.test(
    'the home page fills each row without overflowing',
    async (t) => {
      const page = await browser.newPage({ javaScriptEnabled: false });
      t.after(() => page.close());
      await page.goto(origin);
      for (const [width, columns] of [
        [1869, 4],
        [1081, 4],
        [1080, 4],
        [821, 4],
        [820, 2],
        [640, 2],
        [390, 2],
        [320, 2],
      ]) {
        await page.setViewportSize({ width, height: 844 });
        const layout = await page.evaluate(() => {
          const root = document.documentElement;
          const hero = document
            .querySelector('section[aria-labelledby="studio-title"]')
            .getBoundingClientRect();
          const title = document.querySelector('#studio-title');
          const trigger = document.querySelector('[aria-controls=import-form]');
          const composer = trigger.getBoundingClientRect();
          const titleStyle = getComputedStyle(title);
          const chapters = Array.from(
            document.querySelectorAll('#examples [role=radio]')
          );
          const sections = ['templates', 'download', 'guides', 'faq'].map(
            (id) => document.getElementById(id + '-heading')
          );
          const paper = document
            .querySelector('#examples')
            .getBoundingClientRect();
          const tiles = Array.from(
            document.querySelectorAll('#templates li[id]'),
            (li) => li.getBoundingClientRect()
          ).filter((box) => box.width);
          return {
            overflow: root.scrollWidth - root.clientWidth,
            centered: Math.abs(root.clientWidth - hero.right - hero.left) < 1,
            count: tiles.length,
            firstScreen:
              composer.top >
                document.querySelector('header').getBoundingClientRect()
                  .bottom && composer.bottom < Math.min(600, innerHeight),
            headingLines: Math.round(
              title.offsetHeight / parseFloat(titleStyle.lineHeight)
            ),
            titleSize: titleStyle.fontSize,
            controlSize: getComputedStyle(trigger).fontSize,
            sectionSizes: [
              ...new Set(sections.map((el) => getComputedStyle(el).fontSize)),
            ],
            chaptersFit:
              chapters.length > 0 &&
              chapters.every((el) => el.scrollWidth <= el.clientWidth + 1),
            bounded: hero.width <= 1280,
            previewPosition:
              paper.top >= composer.bottom &&
              paper.top < innerHeight &&
              Math.abs(paper.width - hero.width) < 1,
            headerJumps: document.querySelectorAll('header a[href*="#"]')
              .length,
            columns: tiles.filter((tile) => tile.top === tiles[0].top).length,
            lastGap: Math.round(hero.right - tiles.at(-1).right),
          };
        });
        assert.deepEqual(
          layout,
          {
            overflow: 0,
            centered: true,
            count: 4,
            firstScreen: true,
            headingLines: 2,
            titleSize: width < 640 ? '30px' : '36px',
            controlSize: '14px',
            sectionSizes: [width < 640 ? '20px' : '24px'],
            chaptersFit: true,
            bounded: true,
            previewPosition: true,
            headerJumps: 0,
            columns,
            lastGap: 0,
          },
          `gallery at ${width}px`
        );
      }
    }
  );

  await t.test(
    'site navigation and pressed controls stay anchored',
    async (t) => {
      const desktop = await chromium.launch({
        ignoreDefaultArgs: ['--hide-scrollbars'],
      });
      t.after(() => desktop.close());
      const page = await desktop.newPage({
        reducedMotion: 'no-preference',
        viewport: { width: 1869, height: 930 },
      });
      await page.goto(origin);
      await page.getByRole('button', { name: '保存副本并继续编辑' }).click();
      await page.waitForURL('**/resume/*');
      await page.goto(origin);
      await page.locator('[data-swap-index]').first().waitFor();
      await page.evaluate(() => document.fonts.ready);
      const button = page
        .locator('section[aria-labelledby="studio-title"]')
        .getByRole('button', { name: '导入简历', exact: true });
      await button.hover();
      const rest = await button.boundingBox();
      await page.mouse.down();
      assert.deepEqual(await button.boundingBox(), rest);
      await page.mouse.move(1, 1);
      await page.mouse.up();
      const link = page.locator('header a[href="/resumes"]');
      const before = await link.boundingBox();
      for (const name of ['切换主题', '登录']) {
        await page
          .locator('header')
          .getByRole('button', { name, exact: true })
          .click();
        await page.locator('body[data-scroll-locked]').waitFor();
        assert.deepEqual(await link.boundingBox(), before);
        await page.keyboard.press('Escape');
        await page
          .locator('body[data-scroll-locked]')
          .waitFor({ state: 'detached' });
      }
      await link.click();
      await page.locator('[data-page-heading] h1').waitFor();
      assert.deepEqual(await link.boundingBox(), before);
      const positions = await page
        .locator('[data-page-heading]')
        .evaluate(async (el) => {
          const samples = [];
          for (let i = 0; i < 12; i++) {
            await new Promise(requestAnimationFrame);
            samples.push(el.getBoundingClientRect().top);
          }
          return samples;
        });
      assert.equal(new Set(positions).size, 1);
    }
  );
  await t.test(
    'motion follows the live system preference without moving controls or losing keyboard focus',
    async (t) => {
      const page = await browser.newPage({ reducedMotion: 'no-preference' });
      t.after(() => page.close());
      await page.goto(origin);
      await page.locator('#examples [contenteditable=true]').first().waitFor();
      await page.evaluate(() => document.fonts.ready);
      const start = page
        .getByRole('button', { name: '新建简历', exact: true })
        .first();
      const arrow = start.locator('svg');
      const geometry = await start.boundingBox();
      await start.hover();
      await arrow.evaluate((icon) =>
        Promise.all(icon.getAnimations().map((animation) => animation.finished))
      );
      assert.notEqual(
        await arrow.evaluate((icon) => getComputedStyle(icon).translate),
        'none'
      );
      assert.deepEqual(await start.boundingBox(), geometry);
      const studio = page.locator('#examples');
      const light = studio.locator('[data-spotlight]');
      const frame = await studio.boundingBox();
      await page.mouse.move(frame.x + 24, frame.y + 12);
      await page.waitForFunction(() => {
        const glow = document.querySelector(
          '#examples [data-spotlight] > span'
        );
        return glow && Number(getComputedStyle(glow).opacity) > 0.12;
      });
      assert.equal(await page.locator('#studio-title .blur-text').count(), 2);
      assert.equal(await page.locator('[data-swap-index]').count(), 3);
      assert.equal(
        await light.evaluate((el) => getComputedStyle(el).pointerEvents),
        'none'
      );
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await light.waitFor({ state: 'detached' });
      await page
        .locator('[data-swap-index]')
        .first()
        .waitFor({ state: 'detached' });
      assert.deepEqual(await studio.boundingBox(), frame);
      await start.hover();
      assert.deepEqual(
        await arrow.evaluate((icon) => [
          getComputedStyle(icon).transitionDuration,
          getComputedStyle(icon).translate,
          getComputedStyle(document.documentElement).scrollBehavior,
        ]),
        ['0s', 'none', 'auto']
      );
      assert.deepEqual(await start.boundingBox(), geometry);
      const question = page
        .locator('#faq [data-slot="accordion-trigger"]')
        .first();
      await question.focus();
      await question.press('Enter');
      assert.equal(await question.getAttribute('aria-expanded'), 'true');
      const answer = page
        .locator('#faq [data-slot="accordion-content"]')
        .first();
      assert.equal(
        await answer.evaluate((el) => getComputedStyle(el).animationName),
        'none'
      );
      assert.ok(await answer.isVisible());
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await question.press('Space');
      assert.equal(await question.getAttribute('aria-expanded'), 'false');
      await question.and(page.locator(':focus')).waitFor();
      await answer.waitFor({ state: 'hidden' });
    }
  );
  await t.test('creation tabs stay in place when panels shrink', async (t) => {
    const page = await browser.newPage({
      viewport: { width: 390, height: 828 },
    });
    t.after(() => page.close());
    await page.goto(origin + '/resumes');
    const tabs = page.getByRole('tablist', { name: '创建简历' });
    const create = page.getByRole('button', { name: '新建简历', exact: true });
    await create.waitFor();
    assert.equal(await tabs.count(), 0);
    assert.equal(await page.locator('#create-resume').count(), 0);
    await create.click();
    await tabs.waitFor();
    await page.evaluate(async () => {
      await document.fonts.ready;
      window.scrollTo(0, 130);
    });
    const before = await tabs.boundingBox();
    assert.ok(await page.evaluate(() => window.scrollY > 0));
    for (const name of ['导入简历', 'Markdown 速写', '从模板新建']) {
      const tab = tabs.getByRole('tab', { name });
      await tab.click();
      assert.equal(await tab.getAttribute('aria-selected'), 'true');
      assert.deepEqual(await tabs.boundingBox(), before);
      if (name === 'Markdown 速写')
        assert.equal(await page.locator('#md-quick-source').inputValue(), '');
    }
    await page.getByRole('button', { name: '收起', exact: true }).click();
    await create.and(page.locator(':focus')).waitFor();
    assert.equal(await tabs.count(), 0);
  });
  await t.test(
    'a stale dialog cannot rename or delete a draft edited in another tab',
    async (t) => {
      const context = await browser.newContext();
      t.after(() => context.close());
      const list = await context.newPage();
      const editor = await context.newPage();
      for (const page of [list, editor]) page.setDefaultTimeout(7000);
      await editor.goto(origin);
      await editor.getByRole('button', { name: '保存副本并继续编辑' }).click();
      const input = editor.locator('#basics-name');
      await input.fill('虚构姓名');
      await list.goto(origin + '/resumes');
      const readName = () =>
        list.evaluate(
          () =>
            JSON.parse(localStorage.getItem('cvory:v1:drafts'))[0].content
              .basics.full_name
        );
      await list.evaluate(
        () =>
          new Promise((ready) => {
            void navigator.locks.request(
              'cvory:drafts:write',
              () =>
                new Promise((release) => {
                  window.releaseDraftWrite = release;
                  ready();
                })
            );
          })
      );
      try {
        await editor.bringToFront();
        await input.fill('锁内甲');
        await input.fill('锁内乙');
        await list.waitForFunction(async () =>
          (await navigator.locks.query()).pending.some(
            (lock) => lock.name === 'cvory:drafts:write'
          )
        );
        assert.equal(await readName(), '虚构姓名');
      } finally {
        await list.evaluate(() => window.releaseDraftWrite());
      }
      await list.waitForFunction(
        () =>
          JSON.parse(localStorage.getItem('cvory:v1:drafts'))[0].content.basics
            .full_name === '锁内乙'
      );
      const more = list.getByRole('button', { name: /的更多操作$/ }).first();
      for (const [action, confirm, name] of [
        ['重命名', '保存名称', '另页甲'],
        ['删除草稿', '确认删除', '另页乙'],
      ]) {
        await more.click();
        await list.getByRole('menuitem', { name: action }).click();
        if (action === '重命名')
          await list
            .getByRole('textbox', { name: '简历名称' })
            .fill('过期修改');
        await editor.bringToFront();
        await input.fill(name);
        await list.bringToFront();
        await list.getByRole('button', { name: confirm, exact: true }).click();
        await list.getByRole('dialog').waitFor({ state: 'hidden' });
        const [stored] = await list.evaluate(() =>
          JSON.parse(localStorage.getItem('cvory:v1:drafts'))
        );
        assert.equal(stored.content.basics.full_name, name);
        assert.notEqual(stored.title, '过期修改');
      }
    }
  );
  await t.test(
    'named editions and pre-import recovery survive reload without changing the draft identity',
    async (t) => {
      const page = await browser.newPage({
        reducedMotion: 'reduce',
        viewport: { width: 1440, height: 900 },
      });
      t.after(() => page.close());
      const button = (name) => page.getByRole('button', { name, exact: true });
      const current = () =>
        storedDrafts(page).then((raw) => JSON.parse(raw)[0]);
      async function versions() {
        await button('更多文档操作').click();
        await page.getByRole('menuitem', { name: '本机备份' }).click();
      }
      await page.goto(origin);
      await button('保存副本并继续编辑').click();
      await button('排版').click();
      await page.getByRole('radio', { name: '项目密集' }).click();
      await page.keyboard.press('Escape');
      await page.locator('#style-trigger:focus').waitFor();
      const original = await current();
      assert.equal(original.content.style_overrides.spacing, 'compact');
      await versions();
      await page.locator('#edition-name').fill('投递前');
      await button('保存备份').click();
      await page.getByText('投递前', { exact: true }).waitFor();
      await page.keyboard.press('Escape');
      await button('导入简历').click();
      await page.getByRole('button', { name: '粘贴文本' }).click();
      await page
        .locator('#resume-import-text')
        .fill(
          '# 余小青\nyu@example.org\n## 项目经历\n### 虚构项目\n- 负责排版'
        );
      await button('识别并预览').click();
      const saveAs = page.getByRole('radio', { name: '另存新稿' });
      await saveAs.waitFor();
      assert.equal(await saveAs.getAttribute('aria-checked'), 'true');
      await page.getByRole('radio', { name: '替换当前稿' }).click();
      await button('替换当前稿内容').click();
      const imported = await current();
      assert.equal(imported.content.basics.full_name, '余小青');
      assert.deepEqual(
        imported.content.style_overrides,
        original.content.style_overrides
      );
      assert.deepEqual(imported.previous_edition.content, original.content);
      await page.reload();
      await versions();
      await page
        .getByRole('listitem')
        .filter({ hasText: '投递前' })
        .getByRole('button', { name: '恢复' })
        .click();
      await button('确认恢复').click();
      const restored = await current();
      assert.equal(restored.id, original.id);
      assert.deepEqual(restored.content, original.content);
      assert.deepEqual(restored.previous_edition.content, imported.content);
      await button('撤销').click();
      assert.deepEqual((await current()).content, imported.content);
    }
  );
  await t.test(
    'chapter navigation keeps the selected entry across the rail, drawer and mobile tab',
    async (t) => {
      const page = await browser.newPage({
        viewport: { width: 1440, height: 900 },
        reducedMotion: 'reduce',
      });
      t.after(() => page.close());
      const button = (name) => page.getByRole('button', { name, exact: true });
      const sidebar = page.getByRole('complementary', { name: '简历章节' });
      const nav = sidebar.getByRole('navigation', { name: '章节导航' });
      const work = nav.getByRole('button', { name: '工作经历', exact: true });
      const current = nav.locator('[aria-current=true]');
      await page.goto(origin + '/templates/timeline');
      await button('试写示例').click();
      await work.waitFor();
      const header = await page
        .locator('header[data-slot=navbar]')
        .boundingBox();
      const expanded = await sidebar.boundingBox();
      assert.ok(expanded.y >= header.y + header.height);
      await button('收起章节栏').click();
      await button('展开章节栏').waitFor();
      assert.ok((await sidebar.boundingBox()).width < expanded.width);
      await work.hover();
      await page.getByRole('tooltip', { name: '工作经历' }).waitFor();
      await work.click();
      assert.equal(await work.getAttribute('aria-current'), 'true');
      await button('展开章节栏').click();
      const entries = nav.getByRole('list', { name: '工作经历条目' });
      const second = entries.getByRole('button').nth(1);
      await second.click();
      assert.equal(await second.getAttribute('aria-current'), 'true');
      const role = page.locator('#entry-subtitle');
      const selected = await role.inputValue();
      assert.equal(await current.locator('span').innerText(), selected);
      const rich = page.locator('#editor-fields [contenteditable=true]');
      await rich.press('End');
      await rich.press('ControlOrMeta+b');
      await page.getByRole('button', { name: '加粗', pressed: true }).waitFor();
      assert.ok(await button('收起章节栏').isVisible());
      await page.setViewportSize({ width: 960, height: 760 });
      const trigger = button('展开章节栏');
      await trigger.click();
      await page.getByRole('dialog', { name: '章节导航' }).waitFor();
      assert.equal(await current.locator('span').innerText(), selected);
      await page.keyboard.press('Escape');
      await trigger.and(page.locator(':focus')).waitFor();
      await page.setViewportSize({ width: 320, height: 568 });
      await page.getByRole('tab', { name: '章节' }).click();
      assert.equal(await current.locator('span').innerText(), selected);
      assert.ok((await current.boundingBox()).height >= 44);
      await button('管理').click();
      assert.ok((await button('上移项目经历').boundingBox()).height >= 44);
      assert.ok(
        await sidebar.evaluate((el) => el.scrollWidth <= el.clientWidth)
      );
      await button('完成').click();
      await current.click();
      assert.equal(await role.inputValue(), selected);
    }
  );
  await t.test(
    'paper corrections share the form, undo and saved draft',
    async (t) => {
      const page = await browser.newPage({
        viewport: { width: 1440, height: 900 },
        reducedMotion: 'reduce',
      });
      t.after(() => page.close());
      const button = (name) => page.getByRole('button', { name, exact: true });
      const paper = page
        .getByRole('region', { name: '实时纸面预览' })
        .locator('article');
      const edit = page.getByRole('region', { name: '纸面修改' });
      await page.goto(origin);
      await button('保存副本并继续编辑').click();
      const fullName = paper.locator('[data-field=full_name]').first();
      await fullName.waitFor();
      await page.evaluate(() => document.fonts.ready);
      const draft = () => storedDrafts(page);
      const rows = paper.locator(
        '[data-resume-section=sec-work] [data-resume-item]'
      );
      const firstId = await rows.first().getAttribute('data-resume-item');
      await rows.first().locator('[data-field=title]').first().hover();
      await button('下移经历').click();
      assert.equal(await rows.nth(1).getAttribute('data-resume-item'), firstId);
      await button('撤销').click();
      assert.equal(
        await rows.first().getAttribute('data-resume-item'),
        firstId
      );
      const before = await draft();
      const top = (await paper.boundingBox()).y;
      // The pencil provides a single local edit without changing the default click-to-locate mode.
      await paper
        .locator('[data-resume-section=basics] [data-paper-edit]')
        .click();
      await edit.getByRole('textbox').and(page.locator(':focus')).waitFor();
      assert.equal((await paper.boundingBox()).y, top);
      await page.keyboard.press('Escape');
      await edit.waitFor({ state: 'hidden' });
      assert.equal(await draft(), before);
      await fullName.click();
      await page.locator('#basics-name:focus').waitFor();
      await button('纸面编辑').click();
      await fullName.click();
      const name = page.locator('#basics-name');
      const original = await name.inputValue();
      await edit.getByRole('textbox').fill('测试姓名');
      assert.equal(await name.inputValue(), '测试姓名');
      assert.equal((await paper.boundingBox()).y, top);
      assert.ok(
        Math.abs(
          (await edit.boundingBox()).y - (await fullName.boundingBox()).y
        ) < 160
      );
      await button('撤销').click();
      assert.equal(await edit.getByRole('textbox').inputValue(), original);
      await name.fill('测试甲');
      assert.equal(await edit.getByRole('textbox').inputValue(), '测试甲');
      await paper.locator('[data-field=title]').first().click();
      await edit.getByRole('textbox').fill('示例公司');
      assert.equal(await page.locator('#entry-title').inputValue(), '示例公司');
      await paper
        .locator('[data-resume-item] .resume-richtext p')
        .first()
        .click();
      await edit.locator('[contenteditable=true]').fill('示例工作成果');
      await page
        .locator('#editor-fields [contenteditable=true]')
        .getByText('示例工作成果')
        .waitFor();
      await page.keyboard.press('Escape');
      await edit.waitFor({ state: 'hidden' });
      const dates = paper.locator('[data-resume-item] .paper-date');
      const first = await dates.first().textContent();
      await dates.nth(1).locator('[data-field=end_month]').click();
      await edit.locator('#paper-end_month').click();
      const picker = page.getByRole('dialog', { name: '选择结束月份' });
      await picker.getByRole('radio', { name: '5 月', exact: true }).click();
      await picker.waitFor({ state: 'hidden' });
      assert.equal(
        await edit.locator('#paper-end_month').textContent(),
        '2024 年 05 月'
      );
      assert.equal(
        await page.locator('#entry-end_month').textContent(),
        '2024 年 05 月'
      );
      assert.equal(await dates.first().textContent(), first);
      await button('关闭纸面修改').click();
      await edit.waitFor({ state: 'hidden' });
      await page.reload();
      await dates.nth(1).getByText('2024-05', { exact: true }).waitFor();
      await paper.getByText('示例工作成果', { exact: true }).first().waitFor();
      await page.setViewportSize({ width: 390, height: 844 });
      await page.getByRole('tab', { name: '预览' }).click();
      assert.ok(await paper.evaluate((el) => el.scrollWidth <= el.clientWidth));
      await paper.locator('[data-resume-section=sec-work] h3').click();
      await button('上移章节').waitFor();
      await button('纸面编辑').click();
      await paper.locator('[data-field=full_name]').first().click();
      await edit.getByRole('textbox').fill('测试乙');
      const box = await edit.boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= 390);
      await page.getByRole('tab', { name: '填写' }).click();
      assert.equal(await name.inputValue(), '测试乙');
    }
  );
  await t.test(
    'four filtered templates fit across a tablet and preserve focus',
    async (t) => {
      const page = await browser.newPage({
        viewport: { width: 820, height: 1024 },
      });
      t.after(() => page.close());
      await page.goto(origin + '/resumes');
      await page.getByRole('button', { name: '新建简历', exact: true }).click();
      await page.locator('#templates img').first().waitFor();
      await page.getByRole('radio', { name: '高密紧凑' }).click();
      const grid = page.getByRole('list', { name: '从模板新建' });
      const detail = grid.getByRole('link', { name: '预览与排版：青玉简报' });
      await detail.waitFor();
      const row = await grid.evaluate((list) => {
        const tiles = Array.from(list.children, (tile) =>
          tile.getBoundingClientRect()
        );
        return {
          count: tiles.length,
          rows: new Set(tiles.map((tile) => tile.top)).size,
          gap: Math.round(
            list.getBoundingClientRect().right - tiles.at(-1).right
          ),
        };
      });
      assert.deepEqual(row, { count: 4, rows: 1, gap: 0 });
      assert.ok((await detail.boundingBox()).height >= 44);
      await detail.click();
      await page.getByRole('link', { name: '返回我的简历' }).click();
      await detail.and(page.locator(':focus')).waitFor();
      assert.equal(await storedDrafts(page), null);
    }
  );

  for (const tagged of [true, false]) {
    await t.test(
      `opens a ${tagged ? 'tagged' : 'vector-list'} PDF as an editable local draft without uploading the file`,
      async (t) => {
        const page = await browser.newPage();
        t.after(() => page.close());
        await page.setContent(`<h1>Robin Chen</h1><p>robin@example.org</p>
      <h2>Experience</h2>
      <h3 style="display:flex;justify-content:space-between"><span>Sample Company</span><span>2022-01 ~ Present</span></h3>
      <ul><li>Built an accessible form.</li><li>Reduced errors by <strong>12%</strong>.</li></ul>`);
        const buffer = await page.pdf({
          format: 'A4',
          tagged,
          margin: { top: '9mm', left: '9mm', right: '9mm' },
        });
        const uploads = [];
        page.on('request', (request) => {
          if (request.url().includes('/resumes/import'))
            uploads.push(request.method());
        });
        await page.goto(origin);
        if (!tagged) {
          await page.getByRole('link', { name: '放大紧凑单栏纸样' }).click();
          await page.getByRole('link', { name: '返回模板库' }).click();
          await page.getByRole('combobox', { name: '示例版式' }).waitFor();
        }

        await page
          .getByRole('button', { name: '导入简历', exact: true })
          .click();
        const choose = page.waitForEvent('filechooser');
        await page
          .getByRole('button', { name: '选择文件', exact: true })
          .click();
        await (
          await choose
        ).setFiles({ name: 'sample.pdf', mimeType: 'application/pdf', buffer });
        await page.waitForURL('**/resume/*');
        assert.equal(
          await page.locator('#basics-name').inputValue(),
          'Robin Chen'
        );
        const [draft] = await page.evaluate(() =>
          JSON.parse(localStorage.getItem('cvory:v1:drafts'))
        );
        assert.equal(
          draft.template_id,
          tagged ? 'classic-single' : 'compact-single'
        );
        const [job] = draft.content.sections[0].items;
        assert.equal(job.title, 'Sample Company');
        assert.equal(job.start_month, '2022-01');
        assert.equal(job.is_current, true);
        assert.equal(job.content_html.match(/<li>/g)?.length, 2);
        assert.deepEqual(uploads, []);
      }
    );
  }

  for (const width of [1440, 390]) {
    await t.test(
      `editor motion preserves caret, focus and live preview at ${width}px`,
      () => require('./editor-motion.cjs')(browser, origin, width)
    );
    await t.test(
      'interactive home rehearsal and template export on ' + width,
      async (t) => {
        const page = await browser.newPage({
          viewport: { width, height: 844 },
          reducedMotion: 'reduce',
        });
        t.after(() => page.close());
        page.setDefaultTimeout(12000);
        await page.goto(origin);
        const button = (name) =>
          page.getByRole('button', { name, exact: true });
        const company = page.getByRole('textbox', { name: '公司名称' }).first();
        const value = '虚构试写工作室';
        await page
          .locator('#examples [contenteditable=true]')
          .first()
          .waitFor();
        const chapters = page.getByRole('radiogroup', { name: '试写章节' });
        const work = chapters.getByRole('radio', { name: '工作经历' });
        const basics = chapters.getByRole('radio', { name: '基本信息' });
        await chapters.getByRole('radio', { name: '个人简介' }).focus();
        await page.keyboard.press(width > 1080 ? 'ArrowUp' : 'ArrowLeft');
        await basics.and(page.locator(':focus')).waitFor();
        await page.keyboard.press('Space');
        await page
          .getByRole('textbox', { name: '姓名', exact: true })
          .waitFor();
        await work.click();
        assert.equal(await work.getAttribute('aria-checked'), 'true');
        const controls = page.locator(
          '#examples [aria-label$="格式工具栏"] button'
        );
        await controls.first().waitFor();
        assert.equal(
          await controls.evaluateAll(
            (buttons) =>
              new Set(buttons.map((el) => el.getBoundingClientRect().top)).size
          ),
          1,
          'all formatting controls fit in a single row'
        );
        const original = await company.inputValue();
        const role = page.locator('#examples #entry-subtitle');
        const firstRole = await role.inputValue();
        await button('下一条').click();
        assert.notEqual(await role.inputValue(), firstRole);
        await button('上一条').click();
        assert.equal(await role.inputValue(), firstRole);
        await page.locator('#examples #entry-location').fill('虚构城市');
        await company.fill(value);
        await button('撤销').click();
        assert.equal(await company.inputValue(), original);
        await button('重做').click();
        assert.equal(await company.inputValue(), value);
        if (width > 820) {
          await page
            .getByRole('region', { name: '试写稿实时预览' })
            .getByText(value, { exact: true })
            .waitFor();
        }
        await button('放大简历示例').click();
        await page
          .getByRole('dialog')
          .getByText(value, { exact: true })
          .waitFor();
        await page.keyboard.press('Escape');
        await page
          .locator('#compact-single')
          .getByRole('button', { name: '试排' })
          .click();
        await page
          .locator('#download [data-paper-style="compact-single"]')
          .getByText(value, { exact: true })
          .waitFor();
        assert.equal(await storedDrafts(page), null);
        await button('保存副本并继续编辑').click();
        await page.waitForURL('**/resume/*');
        const [draft] = await page.evaluate(() =>
          JSON.parse(localStorage.getItem('cvory:v1:drafts'))
        );
        assert.equal(draft.template_id, 'compact-single');
        assert.equal(
          draft.content.sections.find((s) => s.type === 'work').items[0]
            .location,
          '虚构城市'
        );
        assert.equal(
          draft.content.sections.find((s) => s.type === 'work').items[0].title,
          value
        );
      }
    );
    await t.test(
      `A4 navigation keeps the selected page and never changes the draft at ${width}px`,
      () => require('./paper-pages.cjs')(browser, origin, width)
    );
    await t.test(
      `floating notifications keep the dialog and unsaved text at ${width}px`,
      () => require('./notifications.cjs')(browser, origin, width)
    );
    await t.test(
      `sign-in keeps both providers in place and restores focus at ${width}px`,
      () => require('./auth-dialog.cjs')(browser, origin, width)
    );
    await t.test(
      `home navigation preserves the example and template at ${width}px`,
      async (t) => {
        const mobile = width <= 820;
        const page = await browser.newPage({
          viewport: { width, height: 844 },
          isMobile: mobile,
          hasTouch: mobile,
        });
        t.after(() => page.close());
        page.setDefaultTimeout(10000);
        const button = (name) =>
          page.getByRole('button', { name, exact: true });
        const link = (name) => page.getByRole('link', { name, exact: true });
        await page.goto(origin);
        await page.locator('li#classic-single img').waitFor();
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth),
          width
        );
        const covers = page.getByRole('link', { name: /放大.*纸样/ });
        assert.equal(await covers.count(), 4);
        await link(`全部 ${templateIds.length} 款`).click();
        await link('放大青玉简报纸样').click();
        await link('返回模板库').click();
        await link('放大青玉简报纸样').and(page.locator(':focus')).waitFor();
        assert.equal(await covers.count(), templateIds.length);
        await link('收起').click();
        await link(`全部 ${templateIds.length} 款`).waitFor();
        assert.equal(await covers.count(), 4);
        await page.emulateMedia({ reducedMotion: 'reduce' });
        assert.equal(
          await page
            .locator('li#classic-single img')
            .evaluate(
              (img) => getComputedStyle(img.parentElement).transitionDuration
            ),
          '0s'
        );
        const career = page.getByRole('radio', { name: '职场', exact: true });
        await career.focus();
        await page.keyboard.press('ArrowRight');
        await page
          .getByRole('radio', { name: '应届', exact: true })
          .and(page.locator(':focus'))
          .waitFor();
        await page.keyboard.press('Space');
        await page
          .getByRole('radio', { name: '应届', checked: true })
          .waitFor();
        await page.getByRole('heading', { name: '校园项目怎么写？' }).waitFor();
        await career.click();
        await page.emulateMedia({ reducedMotion: 'no-preference' });

        const menu = button(mobile ? '打开导航' : '简历模板');
        await menu.focus();
        await page.keyboard.press('Enter');
        const option = mobile
          ? link('应届毕业生示例')
          : page.getByRole('menuitem', { name: '应届毕业生' });
        await option.waitFor();
        await page.keyboard.press('Escape');
        await menu.and(page.locator(':focus')).waitFor();
        async function visitExample(item, example) {
          await menu.click();
          await item.click();
          await page.waitForURL(`**/?example=${example}#templates`);
          await page.locator('#templates-heading:focus').waitFor();
          const prefix = example === 'graduate' ? 'graduate-' : '';
          await page
            .locator(
              `li#compact-single img[src="/templates/${prefix}compact-single.webp"]`
            )
            .waitFor();
          // Changing examples also changes the height of the trial editor above the gallery.
          await page.waitForFunction(() => {
            const header = document
              .querySelector('header')
              .getBoundingClientRect();
            const section = document
              .getElementById('templates')
              .getBoundingClientRect();
            const title = document
              .getElementById('templates-heading')
              .getBoundingClientRect();
            return (
              Math.abs(section.top - header.bottom) <= 1 &&
              title.top >= header.bottom &&
              title.bottom < innerHeight
            );
          });
        }
        await visitExample(option, 'graduate');
        if (mobile) {
          await page.emulateMedia({ reducedMotion: 'reduce' });
          await visitExample(link('职场人士示例'), 'career');
          await visitExample(option, 'graduate');
          await page.emulateMedia({ reducedMotion: 'no-preference' });
        }
        await page
          .locator('footer')
          .getByRole('link', { name: '常见问题' })
          .click();
        await page.waitForURL('**/?example=graduate#faq');
        if (!mobile)
          await page.locator('[role=menu]').waitFor({ state: 'detached' });
        await page.locator('#faq-heading:focus').waitFor();
        const question = button('能直接导入 PDF、Word 和 Markdown 吗？');
        await question.click();
        assert.equal(await question.getAttribute('aria-expanded'), 'true');

        // Reload a deep link to make sure a return trip does not concatenate two fragments.
        await page.reload();
        await page.locator('li#classic-single img').waitFor();
        await link('放大紧凑单栏纸样').click();
        await link('返回模板库').click();
        await page.waitForURL('**/?example=graduate#compact-single');
        await page.waitForFunction(
          () => document.activeElement?.closest('li')?.id === 'compact-single'
        );
        assert.equal(await storedDrafts(page), null);

        const chosen = page.getByRole('combobox', { name: '示例版式' });
        assert.match(await chosen.innerText(), /紧凑单栏/);
        await button('新建简历').click();
        await page.waitForURL('**/resume/*');
        const [draft] = await page.evaluate(() =>
          JSON.parse(localStorage.getItem('cvory:v1:drafts'))
        );
        assert.equal(draft.template_id, 'compact-single');
        assert.equal(draft.content.basics.full_name, '');
      }
    );

    await t.test(String(width), async (t) => {
      const mobile = width <= 820;
      const page = await browser.newPage({
        viewport: { width, height: 844 },
        isMobile: mobile,
        hasTouch: mobile,
      });
      t.after(() => page.close());
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.setDefaultTimeout(10000);
      const button = (name) => page.getByRole('button', { name, exact: true });
      const preview = () =>
        page.getByRole('tab', { name: '预览', exact: true }).click();
      await page.goto(origin);
      const option = (name) => page.getByRole('option', { name, exact: true });
      const tab = (name) => page.getByRole('tab', { name, exact: true });
      const select = (name) =>
        page.getByRole('combobox', { name, exact: true });
      const id = 'chinese-letter';
      await page.getByRole('radio', { name: '应届' }).click();
      await page
        .locator('li#' + id + ' img[src="/templates/graduate-' + id + '.webp"]')
        .waitFor();
      assert.equal(await storedDrafts(page), null);
      if (mobile) {
        await page.getByRole('link', { name: '放大中文书简纸样' }).click();
        await page
          .locator('article')
          .getByText('陈知行', { exact: true })
          .first()
          .waitFor();
        await button('用此模板').click();
      } else {
        await page
          .locator('li#' + id)
          .getByRole('button', { name: '用此模板' })
          .click();
      }
      await page.waitForURL('**/resume/*');
      if (mobile) await preview();
      const paper = page.locator('article.resume-paper');
      const savedDraft = () =>
        storedDrafts(page).then((raw) => JSON.parse(raw)[0]);
      const original = await savedDraft();
      assert.equal(original.content.basics.full_name, '');
      assert.equal(original.content.basics.avatar_url, '');
      assert.ok(
        original.content.sections.every(
          (s) => !s.items.length && !s.rich_text_html
        )
      );
      assert.deepEqual(
        original.content.sections.filter((s) => s.visible).map((s) => s.type),
        ['education', 'projects', 'work', 'campus', 'skills']
      );
      const sample = page.getByRole('region', { name: '版式示例纸面' });
      await sample.getByText('陈知行', { exact: true }).waitFor();
      await checkPaperSurface(page, paper, mobile);
      const review = button(mobile ? '导出' : '校对并导出');
      await review.click();
      await page.getByText('还没有可导出的内容', { exact: true }).waitFor();
      assert.equal(await page.getByText('陈知行', { exact: true }).count(), 0);
      assert.equal(await button('下载 PDF 文档').count(), 0);
      assert.ok(await button('填写教育经历').isVisible());
      await button('填写基本信息').click();
      await page.locator('#basics-name:focus').waitFor();
      assert.deepEqual(await savedDraft(), original);
      if (mobile) await preview();
      await button('查看空白稿').click();
      await page
        .getByRole('region', { name: '简历纸面', exact: true })
        .waitFor();
      await paper.waitFor({ state: 'attached' });
      assert.equal((await paper.innerText()).trim(), '');
      assert.equal(
        await paper.locator('section, img, [role=button]').count(),
        0
      );
      assert.equal(
        await page.getByRole('switch', { name: '显示占位' }).count(),
        0
      );
      await button('查看版式示例').click();
      await sample
        .locator('[data-resume-section=sec-education] [data-field=start_month]')
        .click();
      await page.locator('#entry-start_month:focus').waitFor();
      assert.equal(await page.locator('#entry-title').inputValue(), '');
      assert.equal(await button('开始月份 选择月份').textContent(), '选择月份');
      await button('取消').click();
      assert.deepEqual(await savedDraft(), original);
      if (!mobile) {
        const form = await page
          .getByRole('region', { name: '简历填写区' })
          .boundingBox();
        const previewBox = await paper.boundingBox();
        assert.ok(form.x + form.width <= previewBox.x);
        const education = page.getByRole('switch', {
          name: '教育经历',
          exact: true,
        });
        assert.equal(await education.count(), 0);
        await button('管理').click();
        await education.click();
        assert.ok(!(await education.isChecked()));
        await button('完成').click();
        assert.equal(await button('教育经历').count(), 0);
        await button('管理').click();
        await education.click();
        await button('完成').click();
        await button('教育经历').waitFor();
      }
      const nameField = page.locator('#basics-name');
      if (mobile) {
        assert.equal(
          await button('实时预览').getAttribute('aria-pressed'),
          'false'
        );
        await button('实时预览').click();
      }
      await nameField.fill('林杉');
      assert.equal(await nameField.inputValue(), '林杉');
      assert.equal(await sample.count(), 0);
      assert.equal((await paper.innerText()).trim(), '林杉');
      if (!mobile) {
        await button('补充联系方式').click();
        await page.locator('#basics-phone:focus').waitFor();
      }
      await page
        .locator('article h2[data-field="full_name"]')
        .filter({ hasText: /^林杉$/ })
        .first()
        .waitFor();
      if (mobile) await preview();
      await paper.locator('[data-field=full_name]').click();
      await page.locator('#basics-name:focus').waitFor();
      await page.locator('#basics-role').fill('产品设计师');
      await page
        .locator('article [data-field="target_role"]')
        .getByText('产品设计师')
        .waitFor();
      assert.equal(
        await paper.locator('section, img, [data-paper-placeholder]').count(),
        0
      );
      await button('填写教育经历').click();
      await button('跳过本章').click();
      await page.getByLabel('项目名称').waitFor();
      await button('取消').click();
      await button('填写教育经历').click();
      await page.getByText('试填未保存', { exact: true }).waitFor();
      await page.getByLabel('学校名称').fill('仅试填');
      assert.equal(await button('跳过本章').count(), 0);
      await button('取消').click();
      await button('填写教育经历').waitFor();
      if (!mobile) {
        await button('收起章节栏').click();
        await button('展开章节栏').click();
        await button('管理').click();
        await button('上移项目经历').click();
        await button('下移项目经历').click();
        await button('完成').click();
      }
      const addGitHub = async () => {
        await button('添加字段').click();
        await page
          .getByRole('menuitem', { name: 'GitHub', exact: true })
          .click();
        await page.locator('#basics-github:focus').waitFor();
      };
      await addGitHub();
      await page.locator('#basics-github').fill('https://example.org/profile');
      await button('隐藏GitHub').click();
      await addGitHub();
      assert.equal(
        await page.locator('#basics-github').inputValue(),
        'https://example.org/profile'
      );
      if (mobile) await tab('章节').click();
      await page
        .getByRole('navigation', { name: '章节导航' })
        .getByRole('button', { name: '教育经历', exact: true })
        .click();
      const start = page.getByRole('button', { name: /^开始月份 / });
      const end = page.getByRole('button', { name: /^结束月份 / });
      // Move exactly one row in the four-column menu, then clear without typing a date.
      await start.press('Enter');
      await page.locator('[role=radio]:focus').waitFor();
      await page.keyboard.press('ArrowDown');
      await page
        .getByRole('radio', { name: '5 月', exact: true })
        .and(page.locator(':focus'))
        .waitFor();
      await page.keyboard.press('Enter');
      await page.locator('#entry-start_month:focus').waitFor();
      assert.match(await start.textContent(), /年 05 月/);
      await start.click();
      await button('清空').click();
      await page.locator('#entry-start_month:focus').waitFor();
      assert.equal(await start.textContent(), '选择月份');
      await pickMonth(page, '开始月份', '2024-03');
      await paper
        .locator('[data-field=start_month]')
        .filter({ hasText: '2024-03' })
        .waitFor();
      assert.ok(await button('确认添加').isDisabled());
      await page.getByLabel('学校名称').fill('虚构设计学院');
      await end.click();
      assert.ok(
        await page
          .getByRole('radio', { name: '2 月', exact: true })
          .isDisabled()
      );
      await page.keyboard.press('Escape');
      await page.locator('#entry-end_month:focus').waitFor();
      await pickMonth(page, '结束月份', '2024-09');
      await pickMonth(page, '开始月份', '2024-11');
      assert.ok(await button('确认添加').isDisabled());
      await page.locator('#entry-is_current').click();
      assert.ok(await end.isDisabled());
      assert.equal(await end.textContent(), '至今');
      await page.locator('#entry-is_current').click();
      assert.equal(await end.textContent(), '2024 年 09 月');
      await page.locator('#entry-is_current').click();
      if (mobile) await preview();
      await page.locator('article').getByText('虚构设计学院').waitFor();
      await button('确认添加').click();
      await page.getByText('已添加到「教育经历」。', { exact: true }).waitFor();
      // Choose the month as soon as the new entry mounts, before scheduled autofocus.
      await start.evaluate((oldMonth) => {
        const fields = document.getElementById('editor-fields');
        const observer = new MutationObserver(() => {
          const month = document.getElementById(oldMonth.id);
          if (!month || month === oldMonth) return;
          observer.disconnect();
          month.focus();
        });
        observer.observe(fields, { childList: true, subtree: true });
      });
      await button('填写项目经历').click();
      await page.getByText('试填未保存', { exact: true }).waitFor();
      assert.ok(
        await start.evaluate(
          (month) =>
            new Promise((resolve) => {
              requestAnimationFrame(() =>
                resolve(document.activeElement === month)
              );
            })
        )
      );
      assert.equal(await page.getByText('已添加到「教育经历」。').count(), 0);
      await page.getByLabel('项目名称').fill('虚构项目');
      await start.evaluate((month) => {
        const clipboardData = new DataTransfer();
        clipboardData.setData('text/plain', '2023.7');
        month.dispatchEvent(
          new ClipboardEvent('paste', {
            clipboardData,
            bubbles: true,
            cancelable: true,
          })
        );
      });
      assert.equal(await start.textContent(), '2023 年 07 月');
      assert.equal(await page.getByLabel('项目名称').inputValue(), '虚构项目');
      await button('确认添加').click();
      await button('填写实习经历').waitFor();
      await page.reload();
      if (mobile) await preview();
      await page
        .locator('article')
        .getByText('虚构设计学院', { exact: false })
        .first()
        .waitFor();
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth
        )
      );
      if (mobile) {
        await tab('排版').click();
        const style = page.getByRole('region', { name: '排版预览' });
        await style.locator('[data-page-count="1"]').waitFor();
        await select('字号').click();
        await option('12 pt').click();
        await style.getByText('虚构项目', { exact: true }).waitFor();
        await button('打开整页预览').tap();
        await button('按屏阅读').waitFor();
        await tab('排版').tap();
        await button('放大预览').tap();
        await button('按屏阅读').waitFor();
        await tab('排版').tap();
        await button('恢复默认排版').click();
      }
      const cache = () => storedDrafts(page);
      const before = await cache();
      const draft = JSON.parse(before)[0];
      assert.equal(draft.content.basics.full_name, '林杉');
      assert.ok(!JSON.stringify(draft.content).includes('陈知行'));
      assert.equal(draft.content.basics.avatar_url, '');
      assert.equal(draft.content.basics.target_role, '产品设计师');
      const projects = draft.content.sections.find(
        (s) => s.type === 'projects'
      );
      assert.equal(projects.items[0].start_month, '2023-07');
      assert.equal(
        draft.content.sections.find((s) => s.type === 'education').items.length,
        1
      );
      await review.click();
      const filename = page.getByRole('textbox', { name: '文件名' });
      assert.equal(await filename.inputValue(), '林杉-产品设计师');
      assert.equal(await page.locator('[data-paper-placeholder]').count(), 0);
      await filename.fill('投递稿.pdf');
      await page.getByRole('radio', { name: 'Word' }).click();
      await page.getByText('.docx', { exact: true }).waitFor();
      const release = Promise.withResolvers();
      const endpoint = '**/api/export/docx';
      await page.route(
        endpoint,
        async (route) => {
          await release.promise;
          await route.abort();
        },
        { times: 1 }
      );
      try {
        const started = page.waitForRequest(endpoint);
        await button('下载 Word 文档').click();
        await started;
        await page.getByText('正在生成文件，离开校对页会取消下载').waitFor();
        assert.ok(await filename.isDisabled());
        await button('取消下载并返回').click();
        await review.waitFor();
      } finally {
        release.resolve();
      }
      await review.click();
      assert.equal(await filename.inputValue(), '投递稿');
      assert.ok(await filename.isEnabled());
      await button('下载 Word 文档').waitFor();
      assert.equal(await cache(), before);
      await button('返回修改').click();
      await button('试换模板').click();
      const trial = page.getByRole('region', { name: '试排纸面' });
      await trial.getByText('虚构设计学院').waitFor();
      assert.equal(await trial.getByText('陈知行').count(), 0);
      await button('下一款模板').click();
      await trial.locator('[data-paper-style="billryan-zh"]').waitFor();
      await button('上一款模板').click();
      assert.equal(await cache(), before);
      await select('选择试排模板').click();
      await page.getByRole('option').first().click();
      if (mobile) await button('排版').click();
      await select('间距').click();
      await option('紧凑').click();
      if (mobile) await button('继续对比').click();
      await button('应用版式').click();
      await page.getByRole('button', { name: '返回我的简历' }).waitFor();
      await page.reload();
      await page.locator('#basics-name').waitFor();
      const saved = await page.evaluate(
        () => JSON.parse(localStorage.getItem('cvory:v1:drafts'))[0]
      );
      assert.equal(saved.template_id, 'classic-single');
      assert.equal(saved.content.style_overrides.spacing, 'compact');
      assert.equal(saved.content.basics.full_name, '林杉');
      const editName = page.getByRole('button', { name: /^修改稿名，/ });
      await editName.click();
      const rename = page.getByRole('dialog', { name: '重命名简历' });
      const title = rename.getByRole('textbox', { name: '简历名称' });
      await title.fill('  ');
      assert.ok(
        await rename.getByRole('button', { name: '保存名称' }).isDisabled()
      );
      await title.fill('产品设计实习');
      await title.press('Enter');
      await page
        .getByRole('button', { name: '修改稿名，产品设计实习' })
        .waitFor();
      await page.getByLabel('返回我的简历').click();
      await page
        .getByRole('list', { name: '我的简历' })
        .getByRole('listitem')
        .filter({ hasText: '经典单栏' })
        .waitFor();
      const more = page.getByRole('button', { name: /的更多操作$/ }).first();
      const search = page.getByRole('searchbox', { name: '搜索我的简历' });
      await search.fill('没有对应稿件的筛选词');
      await page.getByText('没有匹配的简历').waitFor();
      await button('清除筛选').click();
      assert.equal(await search.inputValue(), '');
      await more.click();
      await page.getByRole('menuitem', { name: '重命名' }).click();
      assert.equal(await title.inputValue(), '产品设计实习');
      await title.press('Escape');
      await more.and(page.locator(':focus')).waitFor();
      await more.click();
      await page.getByRole('menuitem', { name: '重命名' }).click();
      const name = '设计实习' + 'A'.repeat(111);
      await title.fill(name);
      await button('保存名称').click();
      await page.getByRole('link', { name, exact: true }).waitFor();
      await page.getByLabel('卡片视图').click();
      await page.getByRole('link', { name: '继续编辑' }).waitFor();
      await page.getByLabel('列表视图').click();
      await page.getByLabel('搜索我的简历').fill('经典单栏');
      await more.click();
      await page.getByRole('menuitem', { name: '删除草稿' }).click();
      const cancel = button('取消');
      await cancel.click();
      await page.waitForFunction(() =>
        document.activeElement
          ?.getAttribute('aria-label')
          ?.endsWith('的更多操作')
      );
      assert.deepEqual(errors, []);
    });
  }
});
