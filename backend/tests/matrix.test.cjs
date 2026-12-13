const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createApp } = require("../dist/main");
const { Renderer } = require("../dist/files/render");
const { pdfText } = require("../dist/files/pdf");
const { PDFiumLibrary } = require("@hyzyla/pdfium");
const JSZip = require("jszip");
const { extract } = require("../dist/files/import");
test("three templates, same short and long draft across all formats", async (t) => {
  assert.equal(process.env.APP_ENV, "test");
  assert.ok(process.env.FRONTEND_INTERNAL_URL);
  const app = await createApp();
  t.after(() => app.close());
  const renderer = app.get(Renderer);
  const lib = await PDFiumLibrary.init();
  t.after(() => lib.destroy());
  for (const template_id of ["classic-single", "compact-single", "chinese-letter"])
    for (const count of [1, 28]) {
      await t.test(template_id + " " + count, async () => {
        const draft = {
          title: "中文稿",
          contract_version: 1,
          template_id,
          content: {
            basics: { full_name: "林杉" },
            sections: [
              {
                id: "work",
                type: "work",
                title: "工作经历",
                items: Array.from({ length: count }, (_, i) => ({
                  id: "i" + i,
                  title: "同名经历",
                  content_html:
                    "<p>交付成果 " + (i + 1) + " " + "负责简历编辑与中文排版".repeat(5) + "</p>",
                })),
              },
            ],
          },
        };
        const pdf = await renderer.render(draft, "pdf");
        const file = await lib.loadDocument(pdf.data);
        const pages = file.getPageCount();
        file.destroy();
        assert.equal(pages === 1, count === 1);
        assert.ok((await pdfText(pdf.data)).includes("林杉"));
        const png = await renderer.render(draft, "png");
        assert.equal(png.ext, count === 1 ? "png" : "zip");
        if (pages > 1)
          assert.equal(Object.keys((await JSZip.loadAsync(png.data)).files).length, pages);
        const doc = await renderer.render(draft, "docx");
        const { text } = await extract("cv.docx", doc.data);
        assert.equal(text.match(/同名经历/g)?.length, count);
      });
    }
});
