import { Readable } from "node:stream";
import { HttpException } from "@nestjs/common";
import { execFile } from "node:child_process";
import { extname } from "node:path";
import iconv from "iconv-lite";
import { SaxesParser } from "saxes";
import JSZip from "jszip";
import { fail } from "../core";
import { pdfText } from "./pdf";

export const limit = 5 * 1024 * 1024;
function plain(data: Buffer) {
  const prefix = data.subarray(0, 4).toString("hex");
  if (/^(fffe0000|0000feff)/.test(prefix)) return iconv.decode(data, "utf32");
  if (/^(fffe|feff)/.test(prefix)) return iconv.decode(data, "utf16");
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(data);
  } catch {
    return new TextDecoder("gb18030", { fatal: true }).decode(data);
  }
}
function legacy(data: Buffer) {
  if (data.subarray(0, 8).toString("hex") !== "d0cf11e0a1b11ae1") fail(422, "无法读取 Word");
  const mac = process.platform === "darwin";
  return new Promise<string>((resolve, reject) => {
    const child = execFile(
      mac ? "/usr/bin/textutil" : "antiword",
      mac
        ? ["-convert", "txt", "-format", "doc", "-encoding", "UTF-8", "-stdin", "-stdout"]
        : ["-m", "UTF-8.txt", "-w", "0", "-"],
      { timeout: 10000 },
      (err, out) => (err ? reject(err) : resolve(out))
    );
    child.stdin!.on("error", reject).end(data);
  });
}
async function word(data: Buffer) {
  const zip = await JSZip.loadAsync(data);
  const entries = Object.values(zip.files);
  const max = 32 * 1024 * 1024;
  if (
    entries.length > 1024 ||
    entries.reduce(
      (n, e) =>
        n +
        (e.dir
          ? 0
          : (e as unknown as { _data: { uncompressedSize: number } })._data.uncompressedSize),
      0
    ) > max
  )
    fail(413, "Word 文件解压后过大");
  let remaining = max;
  async function read(name: string) {
    const file = zip.file(name);
    if (!file) fail(422, "无法读取 Word 文件");
    const parser = new SaxesParser();
    let text = "",
      inText = false;
    parser.on("opentag", (tag) => {
      if (tag.name === "w:t") inText = true;
      if (["w:p", "w:br", "w:cr"].includes(tag.name)) text += "\n";
      if (tag.name === "w:tab") text += "\t";
    });
    parser.on("text", (v) => {
      if (inText) text += v;
    });
    parser.on("closetag", (tag) => {
      if (tag.name === "w:t") inText = false;
    });
    const decoder = new TextDecoder("utf-8", { fatal: true });
    for await (const chunk of new Readable().wrap(file.nodeStream())) {
      remaining -= chunk.length;
      if (remaining < 0) fail(413, "Word 文件解压后过大");
      parser.write(typeof chunk === "string" ? chunk : decoder.decode(chunk, { stream: true }));
    }
    parser.write(decoder.decode()).close();
    return text.trim();
  }
  const parts = (name: string) =>
    zip.file(new RegExp("^word/" + name + "[0-9]*\\.xml$")).map((e) => e.name);
  const texts = [];
  for (const path of [...parts("header"), "word/document.xml", ...parts("footer")])
    texts.push(await read(path));
  return texts.filter(Boolean).join("\n\n");
}
export async function extract(filename: string, data: Buffer) {
  const format = extname(filename).toLowerCase().slice(1);
  if (data.length > limit) fail(413, "文件超过 5 MiB");
  if (!["doc", "docx", "md", "txt", "pdf"].includes(format))
    fail(415, "请选择 Word、TXT、Markdown 或 PDF 格式的简历。");
  if (!data.length) fail(422, "文件为空");
  try {
    const raw =
      format === "pdf"
        ? await pdfText(data)
        : format === "doc"
          ? await legacy(data)
          : format === "docx"
            ? await word(data)
            : plain(data);
    const text = raw.replace(/\r\n?|\f/g, "\n").replace(/^\n+|\n+$/g, "");
    if (/[\x00-\x08\x0b\x0e-\x1f]/.test(text)) fail(422, "无法读取文本编码");
    if (!text.trim())
      fail(
        422,
        format === "pdf" ? "PDF 没有可提取的文字，请先进行 OCR 识别。" : "未找到可导入的文字"
      );
    if (Array.from(text).length > 100000) fail(413, "正文超过 10 万字");
    return { format, text };
  } catch (err) {
    if (err instanceof HttpException) throw err;
    if ((err as NodeJS.ErrnoException).code === "ENOENT") fail(503, "此服务暂时无法读取旧版 Word");
    fail(422, "无法读取简历，请检查文件格式、完整性或密码保护。");
  }
}
