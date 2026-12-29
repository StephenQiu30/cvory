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
                  start_month: '2022-01',
                  end_month: '2024-06',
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
        // Rich-text sections and list sections use different heading wrappers.
        const introFirst = count === 1;
        if (introFirst) {
          draft.content.sections.unshift({
            id: 'summary',
            type: 'summary',
            title: '个人简介',
            rich_text_html: '<p>负责设计与交付。</p>',
            items: [],
          });
        }
        const pdf = await renderer.render(draft, 'pdf');
        const file = await lib.loadDocument(pdf.data);
        const pages = file.getPageCount();
        file.destroy();
        assert.equal(pages === 1, count === 1);
        const printed = (await pdfText(pdf.data)).replace(/\s/g, '');
        assert.ok(printed.includes('林杉'));
        assert.equal(printed.match(/同名经历/g)?.length, count);
        assert.equal(printed.match(/2022-01/g)?.length, count);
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
        } else if (template_id === 'timeline') {
          assert.match(xml, /<w:tab w:val="left"/);
          assert.ok(xml.indexOf('2022-01') < xml.indexOf('同名经历'));
        } else if (template_id === 'project-brief') {
          assert.match(xml, /<w:shd [^>]*w:fill=/);
        } else if (template_id === 'campus-letter') {
          assert.match(xml, /<w:left [^>]*w:val="single"/);
          assert.match(xml, /<w:bottom [^>]*w:val="double"/);
        } else if (template_id === 'index-letter') {
          assert.match(xml, /w:val="84354a"/i);
          assert.match(xml, /<w:tblLayout w:type="fixed"/);
          assert.equal(xml.match(/<w:tc>/g)?.length, introFirst ? 4 : 2);
        }
        const { text } = await extract('cv.docx', doc.data);
        if (introFirst) assert.match(text, /个人简介\s*\n\s*负责设计与交付/);
        assert.match(text, /工作经历\s*\n\s*(同名经历|2022-01)/);
        assert.equal(text.match(/同名经历/g)?.length, count);
        assert.equal(text.match(/2022-01/g)?.length, count);
      });
    }
});
