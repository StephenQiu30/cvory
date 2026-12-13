const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../dist/main');
const { RenderService } = require('../dist/modules/exports');
const { extractPdfText: pdfText } = require('../dist/common');
const { PDFiumLibrary } = require('@hyzyla/pdfium');
const JSZip = require('jszip');
const { extractResumeText: extract } = require('../dist/modules/imports');
const schemas = require('../openapi.json').components.schemas;
const templateIds = schemas.ExportSnapshotRequest.properties.template_id.enum;
test('all templates, same short and long draft across all formats', async (t) => {
  assert.equal(process.env.APP_ENV, 'test');
  assert.ok(process.env.FRONTEND_INTERNAL_URL);
  for (const schema of Object.values(schemas)) {
    if (schema.properties?.template_id)
      assert.deepEqual(schema.properties.template_id.enum, templateIds);
  }
  const app = await createApp();
  t.after(() => app.close());
  const renderer = app.get(RenderService);
  const lib = await PDFiumLibrary.init();
  t.after(() => lib.destroy());
  for (const template_id of templateIds)
    for (const count of [1, 28]) {
      await t.test(template_id + ' ' + count, async () => {
        const draft = {
          title: '中文稿',
          contract_version: 1,
          template_id,
          content: {
            basics: { full_name: '林杉' },
            sections: [
              {
                id: 'work',
                type: 'work',
                title: '工作经历',
                items: Array.from({ length: count }, (_, i) => ({
                  id: 'i' + i,
                  title: '同名经历',
                  content_html:
                    '<p>交付成果 ' +
                    (i + 1) +
                    ' ' +
                    '负责简历编辑与中文排版'.repeat(5) +
                    '</p>',
                })),
              },
            ],
          },
        };
        const pdf = await renderer.render(draft, 'pdf');
        const file = await lib.loadDocument(pdf.data);
        const pages = file.getPageCount();
        file.destroy();
        assert.equal(pages === 1, count === 1);
        const printed = (await pdfText(pdf.data)).replace(/\s/g, '');
        assert.ok(printed.includes('林杉'));
        assert.equal(printed.match(/同名经历/g)?.length, count);
        assert.ok(printed.includes('交付成果' + count));
        const png = await renderer.render(draft, 'png');
        assert.equal(png.ext, count === 1 ? 'png' : 'zip');
        if (pages > 1)
          assert.equal(
            Object.keys((await JSZip.loadAsync(png.data)).files).length,
            pages
          );
        const doc = await renderer.render(draft, 'docx');
        const archive = await JSZip.loadAsync(doc.data);
        const xml = await archive.file('word/document.xml').async('string');
        if (template_id === 'classic-single') {
          assert.match(xml, /<w:bottom [^>]*w:val="single"/);
        } else if (template_id === 'compact-single') {
          assert.match(xml, /<w:left [^>]*w:val="single"/);
          assert.match(xml, /<w:shd [^>]*w:fill=/);
        } else if (
          template_id === 'billryan-zh' ||
          template_id === 'rendercv-harvard'
        ) {
          assert.match(xml, /<w:bottom [^>]*w:val="single"/);
          assert.match(xml, /<w:jc w:val="center"/);
        } else if (template_id === 'modern-cv') {
          assert.match(xml, /w:leader="underscore"/);
        } else if (template_id === 'rendercv-ink') {
          assert.match(xml, /w:val="2a1852"/i);
        } else if (template_id === 'rendercv-opal') {
          assert.match(xml, /w:val="00645a"/i);
        } else if (template_id === 'chinese-letter') {
          assert.match(xml, /<w:jc w:val="center"/);
          assert.match(xml, /w:firstLine="[1-9]/);
        }
        const { text } = await extract('cv.docx', doc.data);
        assert.equal(text.match(/同名经历/g)?.length, count);
      });
    }
});
