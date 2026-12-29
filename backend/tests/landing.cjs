const assert = require('node:assert/strict');
const {
  Document,
  ExternalHyperlink,
  ImageRun,
  Packer,
  Paragraph,
  TextRun,
  Table,
  TableCell,
  TableRow,
} = require('docx');

const sharp = require('sharp');

const markdown = [
  '# 陆云禾 · 交互设计师',
  '电话：138 0000 0023 | 邮箱：yunhe@example.org',
  '## 实习经历',
  '### **示例工坊** | 设计助理 | 2024.09 - 至今',
  '- **访谈**了 6 位店主。',
  '## 专业技能',
  '- 交互原型',
].join('\n');

async function word() {
  const table = (...values) =>
    new Table({
      rows: [
        new TableRow({
          children: values.map(
            (text) => new TableCell({ children: [new Paragraph(text)] })
          ),
        }),
      ],
    });
  const data = await sharp({
    create: { width: 128, height: 164, channels: 3, background: '#7495a2' },
  })
    .png()
    .toBuffer();
  const document = new Document({
    sections: [
      {
        children: [
          new Paragraph({
            children: [
              new ImageRun({
                type: 'png',
                data,
                transformation: { width: 81, height: 105 },
              }),
            ],
          }),
          new Paragraph({
            children: [
              new ExternalHyperlink({
                link: 'https://example.org/jobs',
                children: [new TextRun('个人网站')],
              }),
            ],
          }),
          table('姓名', '乔星辰', '电话', '138 0000 0024'),
          table('邮箱', 'xingchen@example.org', '求职岗位', '开发工程师'),
          new Paragraph('工作经历'),
          table('示例数据', '开发工程师', '2022-03 — 2024-06'),
          new Paragraph({
            children: [
              new TextRun({ text: '交付', bold: true }),
              new TextRun('首版工作台。'),
            ],
            bullet: { level: 0 },
          }),
          new Paragraph('教育背景'),
          table('示例大学', '软件工程 · 本科', '2018/09 - 2022/02'),
        ],
      },
    ],
  });
  return Packer.toBuffer(document);
}

async function drop(page, files) {
  return page.locator('[data-import-zone]').evaluate(
    (target, entries) => {
      const transfer = new DataTransfer();
      for (const { name, body } of entries) {
        transfer.items.add(
          new File([Uint8Array.from(atob(body), (c) => c.charCodeAt(0))], name)
        );
      }
      let handled = false;
      for (const type of ['dragenter', 'dragover', 'drop']) {
        const event = new DragEvent(type, {
          dataTransfer: transfer,
          bubbles: true,
          cancelable: true,
        });
        target.dispatchEvent(event);
        if (type === 'drop') handled = event.defaultPrevented;
      }
      return handled;
    },
    files.map(([name, data]) => ({
      name,
      body: Buffer.from(data).toString('base64'),
    }))
  );
}

module.exports = async function landing(browser, origin, width) {
  const mobile = width <= 820;
  const p = await browser.newPage({
    viewport: { width, height: 844 },
    isMobile: mobile,
    hasTouch: mobile,
    reducedMotion: 'reduce',
  });
  try {
    p.setDefaultTimeout(15000);
    const button = (name) => p.getByRole('button', { name, exact: true });
    const drafts = () =>
      p.evaluate(() =>
        JSON.parse(localStorage.getItem('cvory:v1:drafts') || '[]')
      );
    const outside = [];
    await p.route('https://example.org/**', async (route) => {
      outside.push(route.request().url());
      await route.abort();
    });
    const uploads = [];
    p.on('request', (req) => {
      if (req.method() === 'POST' && req.url().endsWith('/resumes/import'))
        uploads.push(req.url());
    });
    await p.goto(origin);
    const field = p.getByRole('textbox', { name: '粘贴简历正文' });
    await button('导入简历').click();
    await field.fill(markdown);
    await p
      .locator('#import-form .resume-paper')
      .getByText('陆云禾', { exact: true })
      .waitFor();
    assert.equal((await drafts()).length, 0);
    await button('查看排版').click();
    await p
      .getByRole('dialog')
      .getByText('示例工坊', { exact: true })
      .waitFor();
    if (mobile) {
      await p.getByRole('radio', { name: '整页预览' }).click();
      await p.locator('[role=dialog] [data-page-count="1"]').waitFor();
      await p.getByRole('radio', { name: '按屏阅读' }).click();
    }
    assert.equal(
      await p
        .getByRole('dialog')
        .getByRole('region')
        .evaluate((el) => el.scrollWidth - el.clientWidth),
      0
    );
    await p.keyboard.press('Escape');
    await p.getByRole('dialog').waitFor({ state: 'detached' });
    assert.equal(await field.inputValue(), markdown);
    if (!mobile) {
      await button('简历模板').click();
      await p.getByRole('menuitem', { name: /试排中文书简/ }).click();
      await p
        .locator('#import-form [data-paper-style="chinese-letter"]')
        .waitFor();
      assert.equal(await field.inputValue(), markdown);
      assert.equal(new URL(p.url()).pathname, '/');
    }
    await p.getByRole('link', { name: '用紧凑单栏预览我的内容' }).click();
    await p
      .locator('#import-form [data-paper-style="compact-single"]')
      .waitFor();
    assert.equal(await field.inputValue(), markdown);
    assert.equal((await drafts()).length, 0);

    const files = [['example.md', markdown]];
    assert.equal(await drop(p, [...files, ...files]), true);
    await p.getByText('请一次导入一份简历', { exact: true }).first().waitFor();
    await drop(p, [['notes.txt', '一段需要归类的材料。']]);
    const review = p.getByRole('dialog', { name: '核对导入内容' });
    await review.locator('#resume-unassigned').fill('核对后保留的经历');
    await review.getByRole('tab', { name: '提取原文' }).click();
    await review
      .getByRole('region', { name: '提取原文' })
      .getByText('一段需要归类的材料。')
      .waitFor();
    await review.getByRole('tab', { name: '排版预览' }).click();
    if (mobile) {
      await review.getByRole('radio', { name: '整页预览' }).click();
      await review.getByRole('radio', { name: '按屏阅读' }).click();
    }
    await review
      .locator('.resume-paper')
      .getByText('核对后保留的经历', { exact: true })
      .waitFor();
    if (mobile) {
      await review.getByRole('tab', { name: '核对内容' }).click();
      assert.equal(
        await review.locator('#resume-unassigned').inputValue(),
        '核对后保留的经历'
      );
    }
    await p.keyboard.press('Escape');
    await review.waitFor({ state: 'detached' });
    assert.equal(await field.inputValue(), markdown);
    assert.equal((await drafts()).length, 0);

    await button('清空正文').click();
    assert.equal(await drop(p, files), true);
    await p.waitForURL('**/resume/*');
    await p.locator('#basics-name').waitFor();
    const [first] = await drafts();
    assert.equal(first.content.basics.full_name, '陆云禾');
    assert.equal(first.template_id, 'compact-single');
    assert.equal(first.content.basics.target_role, '交互设计师');
    const job = first.content.sections[0].items[0];
    assert.equal(job.title, '示例工坊');
    assert.equal(job.start_month, '2024-09');
    assert.equal(job.is_current, true);
    assert.match(job.content_html, /<strong>访谈<\/strong>/);
    assert.deepEqual(uploads, []);

    await p.goto(origin);
    await button('导入简历').waitFor();
    const buffer = await word();
    if (mobile) {
      await button('导入简历').click();
      const selection = p.waitForEvent('filechooser');
      await button('选择文件').click();
      await (
        await selection
      ).setFiles({
        name: 'word.DOCX',
        mimeType:
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        buffer,
      });
    } else {
      await drop(p, [['word.docx', buffer]]);
    }
    await p.waitForURL('**/resume/*');
    assert.equal(await p.locator('#basics-name').inputValue(), '乔星辰');
    const all = await drafts();
    assert.equal(uploads.length, 1);
    assert.equal(all.length, 2);
    assert.deepEqual(all[1], first);
    const { basics, sections } = all[0].content;
    assert.equal(basics.target_role, '开发工程师');
    assert.equal(basics.email, 'xingchen@example.org');
    assert.match(basics.avatar_url, /^data:image\/jpeg;base64,/);
    assert.equal(basics.website, 'https://example.org/jobs');
    assert.deepEqual(outside, []);
    assert.equal(sections[0].items[0].title, '示例数据');
    assert.equal(sections[0].items[0].end_month, '2024-06');
    assert.match(
      sections[0].items[0].content_html,
      /<li><p><strong>交付<\/strong>首版工作台。/
    );
    assert.equal(sections[1].items[0].subtitle, '软件工程 · 本科');
    assert.equal(sections[1].items[0].start_month, '2018-09');
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth),
      width
    );
  } finally {
    await p.close();
  }
};
