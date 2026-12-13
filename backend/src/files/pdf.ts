import { PDFiumLibrary, type PDFiumDocument } from "@hyzyla/pdfium";
import sharp from "sharp";
import JSZip from "jszip";
import { fail } from "../core";

async function withPdf<T>(data: Buffer, run: (pdf: PDFiumDocument) => Promise<T>) {
  const lib = await PDFiumLibrary.init();
  try {
    const doc = await lib.loadDocument(data);
    try {
      return await run(doc);
    } finally {
      doc.destroy();
    }
  } finally {
    lib.destroy();
  }
}
export function pdfText(data: Buffer) {
  return withPdf(data, async (doc) => {
    if (doc.getPageCount() > 200) fail(413, "PDF 超过 200 页，请只保留简历页后导入。");
    const pages: string[] = [];
    let size = 0;
    for (const page of doc.pages()) {
      const text = page.getText();
      page.close();
      size += text.length;
      if (size > 100000) fail(413, "正文超过 10 万字");
      pages.push(text);
    }
    return pages.join("\n\n");
  });
}
export async function pngPages(data: Buffer) {
  try {
    return await withPdf(data, async (doc) => {
      const count = doc.getPageCount(),
        archive = new JSZip();
      if (!count) throw new Error("empty PDF");
      let pageNo = 0;
      for (const page of doc.pages()) {
        const image = await page.render({ scale: 2, colorSpace: "RGBA" });
        const png = await sharp(image.data, {
          raw: { width: image.width, height: image.height, channels: 4 },
        })
          .png()
          .withMetadata({ density: 144 })
          .toBuffer();
        page.close();
        if (count === 1) return { ext: "png" as const, data: png };
        archive.file(
          "page-" + String(++pageNo).padStart(Math.max(2, String(count).length), "0") + ".png",
          png
        );
      }
      return { ext: "zip" as const, data: await archive.generateAsync({ type: "nodebuffer" }) };
    });
  } catch {
    fail(500, "PNG 转换失败，请重试");
  }
}
