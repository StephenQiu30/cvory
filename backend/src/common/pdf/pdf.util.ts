import { PDFiumLibrary, type PDFiumDocument } from '@hyzyla/pdfium';
import JSZip from 'jszip';
import sharp from 'sharp';
import { throwHttpError } from '../errors/http-error.util';

const MAX_PDF_PAGES = 200;
const MAX_EXTRACTED_CHARS = 100000;
const PNG_RENDER_SCALE = 2;
const PNG_RENDER_DPI = 144;

export interface RasterizedPdfResult {
  ext: 'png' | 'zip';
  data: Buffer;
}

async function withPdfDocument<T>(
  data: Buffer,
  runner: (document: PDFiumDocument) => Promise<T>
): Promise<T> {
  const library = await PDFiumLibrary.init();
  try {
    const document = await library.loadDocument(data);
    try {
      return await runner(document);
    } finally {
      document.destroy();
    }
  } finally {
    library.destroy();
  }
}

/**
 * Extracts plain text from a PDF document across up to 200 pages.
 */
export function extractPdfText(data: Buffer): Promise<string> {
  return withPdfDocument(data, async (document) => {
    if (document.getPageCount() > MAX_PDF_PAGES) {
      throwHttpError(413, 'PDF 超过 200 页，请只保留简历页后导入。');
    }
    const pages: string[] = [];
    let totalLength = 0;
    for (const page of document.pages()) {
      const text = page.getText();
      page.close();
      totalLength += text.length;
      if (totalLength > MAX_EXTRACTED_CHARS) {
        throwHttpError(413, '正文超过 10 万字');
      }
      pages.push(text);
    }
    return Promise.resolve(pages.join('\n\n'));
  });
}

/**
 * Rasterizes every page of a PDF into PNG images.
 * Single-page documents return a PNG buffer; multi-page documents return a ZIP archive.
 */
export async function rasterizePdfToPng(
  data: Buffer
): Promise<RasterizedPdfResult> {
  try {
    return await withPdfDocument(data, async (document) => {
      const pageCount = document.getPageCount();
      if (!pageCount) {
        throw new Error('empty PDF');
      }
      const archive = new JSZip();
      let pageNumber = 0;
      const padWidth = Math.max(2, String(pageCount).length);
      for (const page of document.pages()) {
        const rendered = await page.render({
          scale: PNG_RENDER_SCALE,
          colorSpace: 'RGBA',
        });
        const pngBuffer = await sharp(rendered.data, {
          raw: {
            width: rendered.width,
            height: rendered.height,
            channels: 4,
          },
        })
          .png()
          .withMetadata({ density: PNG_RENDER_DPI })
          .toBuffer();
        page.close();
        if (pageCount === 1) {
          return { ext: 'png', data: pngBuffer };
        }
        pageNumber += 1;
        const filename = `page-${String(pageNumber).padStart(padWidth, '0')}.png`;
        archive.file(filename, pngBuffer);
      }
      const zipBuffer = await archive.generateAsync({ type: 'nodebuffer' });
      return { ext: 'zip', data: zipBuffer };
    });
  } catch {
    throwHttpError(500, 'PNG 转换失败，请重试');
  }
}
