import { DraftError } from "@/lib/storage/draft-error";
import {
  AnnotationMode,
  AnnotationType,
  getDocument,
  GlobalWorkerOptions,
  OPS,
  Util,
  type PDFPageProxy,
} from "pdfjs-dist";
import type { PDFOperatorList, StructTreeNode } from "pdfjs-dist/types/src/display/api";
import { draftPhoto } from "./avatar";
import { pdfLines, skiaBoldSubsets, structuredPdf, type PdfLine, type PdfRun } from "./pdf-layout";
import { entryUrl } from "./resume-import";

GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url
).toString();

// A list marker is frequently a vector path and has no corresponding character.
function markedBlocks(tree: StructTreeNode | null, page: number) {
  const index = new Map<string, string>();
  let sequence = 0;
  function visit(node: StructTreeNode, parent?: string) {
    const block =
      node.role === "LI" || (!parent && node.role === "P")
        ? `${node.role}-${page}-${sequence++}`
        : parent;
    for (const child of node.children) {
      if ("role" in child) visit(child, block);
      else if (block && child.type === "content") index.set(child.id, block);
    }
  }
  if (tree) visit(tree);
  return index;
}

async function readPage(page: PDFPageProxy, boldSubsets: ReadonlySet<string>) {
  const [text, tree, operators, annotations] = await Promise.all([
    page.getTextContent({ includeMarkedContent: true }),
    page.getStructTree().catch(() => null),
    page.getOperatorList({ annotationMode: AnnotationMode.DISABLE }),
    page.getAnnotations().catch(() => []),
  ]);
  const viewport = page.getViewport({ scale: 1 });
  // Match the visible text, never execute a PDF action or fetch a link target.
  const links = annotations.flatMap(({ annotationType, url, rect }) => {
    if (
      annotationType !== AnnotationType.LINK ||
      typeof url !== "string" ||
      !entryUrl.test(url) ||
      !Array.isArray(rect) ||
      rect.length !== 4 ||
      !rect.every(Number.isFinite)
    )
      return [];
    const [x1, y1] = viewport.convertToViewportPoint(rect[0], rect[1]);
    const [x2, y2] = viewport.convertToViewportPoint(rect[2], rect[3]);
    return [
      {
        url,
        left: Math.min(x1, x2),
        right: Math.max(x1, x2),
        top: Math.min(y1, y2),
        bottom: Math.max(y1, y2),
      },
    ];
  });
  const blocks = markedBlocks(tree, page.pageNumber);
  const markers: (string | undefined)[] = [];
  const runs: PdfRun[] = [];
  for (const item of text.items) {
    if (!("str" in item)) {
      if (item.type === "endMarkedContent") markers.pop();
      else markers.push(blocks.get(item.id) ?? markers.at(-1));
      continue;
    }
    if (!item.str.trim()) continue;
    const [x, top] = viewport.convertToViewportPoint(item.transform[4], item.transform[5]);
    const size = item.height || 12;
    const cx = x + item.width / 2;
    const cy = top - size * 0.35;
    const link = links.find(
      (l) =>
        cx >= l.left &&
        cx <= l.right &&
        cy >= l.top &&
        cy <= l.bottom &&
        l.bottom - l.top <= 3 * size
    );
    const font = page.commonObjs.has(item.fontName) ? page.commonObjs.get(item.fontName) : null;
    runs.push({
      text: item.str,
      x,
      top,
      width: item.width,
      size,
      href: link?.url,
      bold:
        /bold|black|[6-9]00wght/i.test(font?.name ?? "") ||
        (font?.isType3Font === true && boldSubsets.has(font.name)),
      block: markers.at(-1),
    });
  }
  const { dots, boxes } = pageGraphics(page, operators);
  return { lines: pdfLines(runs, page.pageNumber, dots), boxes };
}

// A single traversal gives the visible coordinates of image boxes and vector list markers.
function pageGraphics(page: PDFPageProxy, ops: PDFOperatorList) {
  const viewport = page.getViewport({ scale: 1 });
  const stack: number[][] = [];
  let matrix = viewport.transform;
  const boxes = [];
  const dots = [];
  for (const [i, fn] of ops.fnArray.entries()) {
    if (fn === OPS.save) stack.push(matrix);
    if (fn === OPS.restore) matrix = stack.pop() ?? matrix;
    if (fn === OPS.transform) matrix = Util.transform(matrix, ops.argsArray[i]);
    if (fn === OPS.constructPath) {
      const [paint, , bounds] = ops.argsArray[i];
      if (!bounds || paint !== OPS.fill) continue;
      const [a, , , d, tx, ty] = matrix;
      const [x0, y0, x1, y1] = bounds;
      const w = Math.abs((x1 - x0) * a);
      const h = Math.abs((y1 - y0) * d);
      if (w >= 1.5 && w <= 7 && Math.abs(w - h) <= 0.5)
        dots.push({ x: tx + ((x0 + x1) * a) / 2, y: ty + ((y0 + y1) * d) / 2 });
    }
    if (page.pageNumber !== 1 || fn !== OPS.paintImageXObject) continue;
    const [w, b, c, d, x, base] = matrix,
      h = -d,
      y = base - h;
    const left = x + w < viewport.width * 0.32;
    if (
      !b &&
      !c &&
      w >= viewport.width * 0.07 &&
      w <= viewport.width * 0.24 &&
      h / w > 1.04 &&
      h / w < 1.7 &&
      x >= 0 &&
      x + w <= viewport.width &&
      y >= 0 &&
      y < viewport.height * 0.16 &&
      (left || x > viewport.width * 0.68)
    ) {
      boxes.push({ x, y, w, h, left });
    }
  }
  return { boxes, dots };
}

// Render just the visible crop of a single portrait near the edge of the page header.
async function readPortrait(page: PDFPageProxy, boxes: ReturnType<typeof pageGraphics>["boxes"]) {
  if (boxes.length !== 1) return;
  const { x, y, w, h, left } = boxes[0],
    scale = 320 / h;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale);
  canvas.height = 320;
  await page.render({
    canvas,
    viewport: page.getViewport({ scale }),
    transform: [1, 0, 0, 1, -x * scale, -y * scale],
    annotationMode: AnnotationMode.DISABLE,
  }).promise;
  return {
    avatar_url: draftPhoto(canvas),
    avatar_alignment: left ? ("left" as const) : ("right" as const),
  };
}

class ImportIssue extends DraftError {}

export async function readResumePdf(file: File, signal: AbortSignal) {
  const data = new Uint8Array(await file.arrayBuffer());
  signal.throwIfAborted();
  // Passing the buffer to the PDF.js worker transfers its ownership.
  const boldSubsets = skiaBoldSubsets(data);
  const task = getDocument({
    data,
    verbosity: 0,
    fontExtraProperties: true,
    useWorkerFetch: false,
    useWasm: false,
    maxImageSize: 8000000,
  });
  const abort = () => {
    void task.destroy();
  };
  signal.addEventListener("abort", abort, { once: true });
  try {
    const pdf = await task.promise;
    if (pdf.numPages > 200) throw new ImportIssue("PDF 超过 200 页，请只保留简历页后导入。");
    const lines: PdfLine[] = [];
    const unreadable: number[] = [];
    let length = 0;
    let portrait;
    for (let n = 1; n <= pdf.numPages; n++) {
      signal.throwIfAborted();
      const page = await pdf.getPage(n);
      const result = await readPage(page, boldSubsets);
      if (!result.lines.length) unreadable.push(n);
      for (const line of result.lines) {
        length += line.text.length;
        if (length > 100000) throw new ImportIssue("简历文字超过 10 万字，请精简后重新导入。");
        lines.push(line);
      }
      if (n === 1 && length)
        portrait = await readPortrait(page, result.boxes).catch(() => undefined);
      page.cleanup();
    }
    if (!length)
      throw new ImportIssue("这份 PDF 没有可提取的文字，请选择文字版 PDF 或粘贴简历正文。");
    const parsed = structuredPdf(lines);
    const content =
      parsed && portrait ? { ...parsed, basics: { ...parsed.basics, ...portrait } } : parsed;
    return { text: lines.map((l) => l.text).join("\n"), content, unreadable };
  } catch (cause) {
    if (cause instanceof ImportIssue) throw cause;
    if (cause instanceof Error && cause.name === "PasswordException")
      throw new ImportIssue("PDF 已加密，请移除密码后重新选择。");
    throw new ImportIssue("无法读取这个 PDF，请重新选择文字版 PDF 或粘贴简历正文。");
  } finally {
    signal.removeEventListener("abort", abort);
    if (!signal.aborted) await task.destroy();
  }
}
