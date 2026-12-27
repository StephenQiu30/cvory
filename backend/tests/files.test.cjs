const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const {
  Document,
  Paragraph,
  TextRun,
  Header,
  Footer,
  Table,
  TableRow,
  TableCell,
  Packer,
} = require('docx');
const iconv = require('iconv-lite');
const JSZip = require('jszip');
const sharp = require('sharp');
const { extractResumeText: extract } = require('../dist/modules/imports');
const {
  MAX_UPLOAD_BYTES: limit,
  rasterizePdfToPng: pngPages,
  validateResumeContent: content,
  filterVisibleSnapshot: visible,
} = require('../dist/common');
const { chromium } = require('playwright');
const { buildDocxFromPaper: word } = require('../dist/modules/exports');
test('Word header, table and footer in reading order', async () => {
  const doc = new Document({
    sections: [
      {
        headers: { default: new Header({ children: [new Paragraph('林杉')] }) },
        footers: {
          default: new Footer({ children: [new Paragraph('作品集地址')] }),
        },
        children: [
          new Paragraph('工作经历'),
          new Table({
            rows: [
              new TableRow({
                children: ['前端工程师', '2020—2024'].map(
                  (text) => new TableCell({ children: [new Paragraph(text)] })
                ),
              }),
            ],
          }),
          new Paragraph('教育经历'),
        ],
      },
    ],
  });
  const { text } = await extract('cv.DOCX', await Packer.toBuffer(doc));
  assert.match(text, /前端工程师\t2020—2024/);
  assert.equal(
    text.split(/\s+/).join(' '),
    '林杉 工作经历 前端工程师 2020—2024 教育经历 作品集地址'
  );
});
test('Word list paragraphs keep their list marker', async () => {
  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph('专业技能'),
          new Paragraph({ text: '用户调研', bullet: { level: 0 } }),
          new Paragraph({ text: '交互设计', bullet: { level: 0 } }),
        ],
      },
    ],
  });
  const { text } = await extract('skills.docx', await Packer.toBuffer(doc));
  assert.equal(text, '专业技能\n• 用户调研\n• 交互设计');
});
test('Word emphasis preserves a separately verifiable plain text result', async () => {
  const word = new Document({
    sections: [
      {
        children: [
          new Paragraph({
            children: [
              new TextRun({ text: '提', bold: true }),
              new TextRun({ text: '升', bold: true }),
              new TextRun({ text: '研发 & 设计', bold: false }),
            ],
            bullet: { level: 0 },
          }),
          new Paragraph('第二段'),
        ],
      },
    ],
  });
  const { text, markdown } = await extract(
    'cv.docx',
    await Packer.toBuffer(word)
  );
  assert.equal(text, '• 提升研发 & 设计\n第二段');
  assert.equal(markdown, '• **提升**研发 & 设计\n第二段');
});
test('Word keeps embedded portrait and HTTP hyperlinks without loading other resources', async () => {
  const photo = await sharp({
    create: { width: 240, height: 320, channels: 3, background: '#333' },
  })
    .png()
    .toBuffer();
  async function read(mode) {
    const zip = new JSZip();
    const internal = mode !== 'external';
    const rel = (id, type, target, external) =>
      '<Relationship Id="' +
      id +
      '" Type="word/' +
      type +
      '" Target="' +
      target +
      '" TargetMode="' +
      (external ? 'External' : 'Internal') +
      '"/>';
    zip.file(
      'word/_rels/document.xml.rels',
      '<Relationships>' +
        rel(
          'photo',
          'image',
          internal ? 'media/head.png' : 'https://example.org/photo.png',
          !internal
        ) +
        rel('second', 'image', 'media/other.png', false) +
        rel('site', 'hyperlink', 'https://example.org/work', true) +
        rel('unsupported', 'hyperlink', 'file:///not-a-link', true) +
        '</Relationships>'
    );
    const draw = (id) =>
      '<w:drawing><wp:extent cx="771525" cy="1000125"/><a:blip r:embed="' +
      id +
      '"/></w:drawing>';
    zip.file(
      'word/document.xml',
      '<w:document><w:p>' +
        draw('photo') +
        (mode === 'multiple' ? draw('second') : '') +
        '<w:r><w:t>示例作品</w:t></w:r><w:hyperlink r:id="site"><w:r><w:t>查看</w:t></w:r><w:r><w:t>原文</w:t></w:r></w:hyperlink>' +
        '<w:hyperlink r:id="unsupported"><w:r><w:t>附件</w:t></w:r></w:hyperlink></w:p></w:document>'
    );
    zip.file('word/media/head.png', mode === 'broken' ? 'not an image' : photo);
    zip.file('word/media/other.png', photo);
    return extract(
      'test.docx',
      await zip.generateAsync({ type: 'nodebuffer' })
    );
  }
  for (const mode of ['single', 'external', 'multiple', 'broken']) {
    const result = await read(mode);
    assert.equal(result.text, '示例作品查看原文附件');
    assert.equal(
      result.markdown,
      '示例作品[查看原文](https://example.org/work)附件'
    );
    if (mode === 'single') {
      assert.match(result.avatar_url, /^data:image\/jpeg;base64,/);
      const image = await sharp(
        Buffer.from(result.avatar_url.split(',')[1], 'base64')
      ).metadata();
      assert.equal(image.format, 'jpeg');
      assert.equal(image.height, 320);
      assert.ok(result.avatar_url.length <= 131072);
    } else assert.equal(result.avatar_url, undefined);
  }
});
test('binary DOC', async () => {
  const { text } = await extract(
    'legacy.doc',
    readFileSync('tests/fixtures/legacy-resume.doc')
  );
  assert.match(text, /软件开发与交互设计/);
  assert.match(text, /lin@example.org/);
});
test('multi-page PDF', async () =>
  assert.equal(
    (
      await extract('cv.pdf', readFileSync('tests/fixtures/text-resume.pdf'))
    ).text
      .split(/\s+/)
      .join(' '),
    'Lin Shan Software Engineer'
  ));
for (const encoding of ['utf8', 'utf16', 'utf32', 'gb18030'])
  test(encoding, async () => {
    const { text } = await extract(
      '岗位.MD',
      iconv.encode('# 林杉\r\n\r\n- 研发工程师', encoding, {
        addBOM: encoding !== 'gb18030',
      })
    );
    assert.equal(text, '# 林杉\n\n- 研发工程师');
  });
for (const [name, data, status] of [
  ['a.json', '{}', 415],
  ['a.png', 'image', 415],
  ['a.txt', '', 422],
  ['a.md', '  \n ', 422],
  ['bad.doc', 'text', 422],
  ['bad.docx', 'text', 422],
  ['bad.pdf', 'text', 422],
  ['binary.txt', 't\0b', 422],
  ['long.txt', 'a'.repeat(100001), 413],
  ['big.pdf', Buffer.alloc(limit + 1), 413],
])
  test('reject ' + name, async () =>
    assert.rejects(extract(name, Buffer.from(data)), (e) => e.status === status)
  );
test('invalid PDF rasterization', async () =>
  assert.rejects(pngPages(Buffer.from('invalid')), (e) => e.status === 500));
test('embedded photo validation and private snapshot isolation', () => {
  assert.throws(() =>
    content({ basics: { avatar_url: 'data:image/jpeg;base64,invalid' } })
  );
  const contentBefore = {
    basics: {
      wechat: 'private',
      visible_optional_fields: [],
      avatar_alignment: 'hidden',
      avatar_url: 'secret',
    },
    sections: [{ id: 'i', title: '项目', type: 'projects', visible: false }],
  };
  const output = visible({ content: contentBefore });
  assert.equal(output.content.basics.wechat, '');
  assert.equal(output.content.basics.avatar_url, '');
  assert.equal(output.content.sections.length, 0);
  assert.equal(contentBefore.basics.avatar_url, 'secret');
});
test('image-only PDF, ordered ZIP pages and color channels', async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(
    '<style>@page{size:1in 1in;margin:0}body{margin:0}div{height:1in}</style><div style="background:red"></div><div style="background:blue"></div>'
  );
  const data = await page.pdf({
    preferCSSPageSize: true,
    printBackground: true,
  });
  await assert.rejects(
    extract('scan.pdf', data),
    (e) => e.status === 422 && e.response.detail.includes('OCR')
  );
  const result = await pngPages(data);
  const zip = await JSZip.loadAsync(result.data);
  assert.deepEqual(Object.keys(zip.files), ['page-01.png', 'page-02.png']);
  for (const [i, name] of Object.keys(zip.files).entries()) {
    const image = sharp(await zip.file(name).async('nodebuffer'));
    assert.equal((await image.metadata()).width, 144);
    assert.ok((await image.raw().toBuffer())[i * 2] > 245);
  }
});
for (const portrait of [true, false])
  test(
    'editable DOCX and Chinese typography, portrait ' + portrait,
    async (t) => {
      const browser = await chromium.launch();
      t.after(() => browser.close());
      const page = await browser.newPage({ deviceScaleFactor: 2 });
      const img =
        "<img data-resume-portrait width=\"32\" height=\"32\" style=\"border-radius:100%\" src=\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='64' height='48'%3E%3Crect width='64' height='48' fill='red'/%3E%3C/svg%3E\">";
      await page.setContent(
        readFileSync('tests/fixtures/paper.html', 'utf8').replace(
          '<!--portrait-->',
          portrait ? img : ''
        )
      );
      const data = await word(page.locator('main'), '中文简历');
      const zip = await JSZip.loadAsync(data);
      const xml = await zip.file('word/document.xml').async('string');
      for (const value of [
        'w:tab',
        '工作经历',
        '交付',
        '体验',
        '复盘',
        '1f4d3a',
        'acffed',
        '123456',
        'Heading1',
        'w:numPr',
        'w:hyperlink',
        'w:eastAsia',
        'w:i',
        'w:u',
        'w:pgSz',
      ])
        assert.ok(xml.includes(value), value);
      assert.equal(xml.includes('<w:tbl>'), portrait);
      assert.equal(xml.match(/<w:drawing>/g).length, portrait ? 2 : 1);
      for (const name of [
        'word/styles.xml',
        'word/settings.xml',
        'docProps/core.xml',
      ])
        assert.match(await zip.file(name).async('string'), /zh-CN/);
      assert.match(
        await zip.file('word/numbering.xml').async('string'),
        /startOverride w:val="4"/
      );
      assert.match(
        await zip.file('word/_rels/document.xml.rels').async('string'),
        /https:\/\/example.org\/cv/
      );
      if (portrait) {
        const images = await Promise.all(
          zip.file(/^word\/media\/.+png$/).map(async (f) =>
            sharp(await f.async('nodebuffer'))
              .removeAlpha()
              .raw()
              .toBuffer({ resolveWithObject: true })
          )
        );
        const photo = images.find((i) => i.info.width === 64);
        assert.deepEqual([...photo.data.subarray(0, 3)], [255, 255, 255]);
        assert.deepEqual([...photo.data.subarray(6240, 6243)], [255, 0, 0]);
      }
    }
  );

test('database URL accepts only PostgreSQL protocols', (t) => {
  const { resolveDatabaseUrl: databaseUrl } = require('../dist/config');
  const initial = process.env.DATABASE_URL;
  t.after(() => {
    if (initial === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = initial;
  });
  for (const url of [
    'postgresql://localhost/cvory',
    'postgres://localhost/cvory',
  ]) {
    process.env.DATABASE_URL = url;
    assert.equal(databaseUrl(), url);
  }
  process.env.DATABASE_URL = 'postgresql+driver://localhost/cvory';
  assert.throws(databaseUrl, /DATABASE_URL/);
});
