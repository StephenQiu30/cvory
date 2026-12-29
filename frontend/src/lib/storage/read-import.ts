import { isAxiosError } from "axios";
import { importResumeContentApiResumesImportPost } from "@/api/resumes";
import { DraftError, draftErrorMessage } from "./draft-error";
import { resumeImportExtensions, resumeImportMaxMb } from "./import-formats";
import { reviewImportedResume } from "./resume-import";

export interface ImportCandidate {
  readonly raw: string;
  readonly markdown?: string;
  readonly notice?: string;
  readonly format: string;
  readonly review: ReturnType<typeof reviewImportedResume>;
  readonly suggestedTitle: string;
}

export function validateFile(file: File) {
  if (!resumeImportExtensions.some((extension) => file.name.toLowerCase().endsWith(extension)))
    return "请选择 Word、TXT、Markdown 或 PDF 文件。";
  if (!file.size) return "这个文件是空的，请选择有简历正文的文件。";
  if (file.size > resumeImportMaxMb * 1024 * 1024)
    return `文件超过 ${resumeImportMaxMb} MB，请缩小文件后再导入。`;
  return "";
}

export function importError(cause: unknown) {
  if (isAxiosError(cause)) {
    switch (cause.response?.status) {
      case 413:
        return "文件或正文过大，请精简内容后再试。";
      case 415:
        return "请选择 Word、TXT、Markdown 或 PDF 文件。";
      case 422:
        return "请检查文件是否完整或有密码保护，也可以直接粘贴正文。";
      case 503:
        return "文件读取服务暂不可用，请稍后重试或直接粘贴正文。";
    }
    return "暂时无法读取简历，请检查网络后重试。";
  }
  return draftErrorMessage(cause, "请检查文件内容，或直接粘贴正文。");
}

export function readPastedResume(raw: string): ImportCandidate {
  const format =
    /^[ \t]*#{1,6}\s|\*\*[^*\n]+\*\*|__[^_\n]+__|\]\((?:https?:|mailto:|tel:)|^ *\|.*\|/im.test(raw)
      ? "md"
      : "txt";
  const review = reviewImportedResume(raw, format);
  const name = review.content.basics.full_name.trim();
  return { raw, format, review, suggestedTitle: name ? name + "的简历" : "导入的简历" };
}

// Ambiguous documents stay in review, with the extracted source available for comparison.
export function canOpenDirectly({ review, notice, format }: ImportCandidate) {
  if (notice || review.pending) return false;
  if (format === "pdf") return true;
  const { basics, sections } = review.content;
  return Boolean(
    basics.full_name &&
    (basics.email || basics.phone) &&
    sections.some((s) => s.type !== "custom" && (s.items.length || s.rich_text_html))
  );
}

async function readText(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const [a, b, c, d] = bytes;
  const little = a === 255 && b === 254 && c === 0 && d === 0;
  if (little || (a === 0 && b === 0 && c === 254 && d === 255)) {
    // Native TextDecoder supports UTF-16 but not the UTF-32 BOM accepted by the import API.
    const view = new DataView(bytes.buffer);
    let text = "";
    for (let i = 4; i < bytes.length; i += 4) {
      const code = i + 4 <= bytes.length ? view.getUint32(i, little) : -1;
      if (code < 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff))
        throw new DraftError("无法读取文字编码，请另存为 UTF-8 或直接粘贴正文。");
      if (i > 400000) throw new DraftError("简历文字超过 10 万字，请精简后重新导入。");
      text += String.fromCodePoint(code);
    }
    return text;
  }
  const utf16 = a === 255 && b === 254 ? "utf-16le" : a === 254 && b === 255 ? "utf-16be" : "";
  for (const name of utf16 ? [utf16] : ["utf-8", "gb18030"]) {
    try {
      return new TextDecoder(name, { fatal: true }).decode(bytes);
    } catch {
      // A legacy Chinese text file may not be UTF-8. Never send a decoding failure to the server.
    }
  }
  throw new DraftError("无法读取文字编码，请另存为 UTF-8 或直接粘贴正文。");
}

export async function readResumeFile(file: File, signal: AbortSignal): Promise<ImportCandidate> {
  const issue = validateFile(file);
  if (issue) throw new DraftError(issue);
  const suggestedTitle =
    file.name
      .replace(/\.[^.]+$/, "")
      .trim()
      .slice(0, 120) || "导入的简历";
  const extension = file.name.toLowerCase().split(".").pop();
  if (extension === "pdf") {
    const { readResumePdf } = await import("./pdf-reader");
    signal.throwIfAborted();
    const { text, content, unreadable } = await readResumePdf(file, signal);
    return {
      raw: text,
      format: "pdf",
      suggestedTitle,
      review: content
        ? { content, pending: "", destinations: [] }
        : reviewImportedResume(text, "pdf"),
      notice: unreadable.length
        ? `第 ${unreadable.slice(0, 5).join("、")}${unreadable.length > 5 ? " 等" : ""} 页没有可提取的文字，请核对后补充。`
        : content
          ? undefined
          : "部分格式无法确定，请核对章节和原文。",
    };
  }

  const { text, format, markdown, avatar_url }: API.ResumeImportResponse =
    extension === "doc" || extension === "docx"
      ? await importResumeContentApiResumesImportPost({ file }, { signal })
      : { text: await readText(file), format: extension === "txt" ? "txt" : "md" };
  signal.throwIfAborted();
  const sourceFormat = markdown ? "docx-markdown" : format;
  const review = reviewImportedResume(markdown ?? text, sourceFormat);
  const { content } = review;
  const withPhoto =
    avatar_url?.startsWith("data:image/jpeg;base64,") && avatar_url.length <= 131072
      ? { ...content, basics: { ...content.basics, avatar_url } }
      : content;
  return {
    raw: text,
    markdown,
    format: sourceFormat,
    suggestedTitle,
    review: { ...review, content: withPhoto },
  };
}
