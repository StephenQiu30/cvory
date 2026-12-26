import type { LocalResumeDocument } from "@/lib/contract/contract";

/** The editable part of a download name never includes the format selected in the UI. */
export function downloadStem(value: string) {
  const clean = value
    .replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069\\/:*?"<>|]/gu, "_")
    .trim()
    .replace(/[. ]+$/, "")
    .replace(/(?:\.(?:pdf|docx|png|zip))+$/i, "")
    .replace(/^[. ]+|[. ]+$/g, "");
  // Leave room for the extension and browser-added counters on byte-limited file systems.
  const encoder = new TextEncoder();
  let stem = "";
  let bytes = 0;
  for (const character of clean) {
    bytes += encoder.encode(character).length;
    if (bytes > 230) break;
    stem += character;
  }
  return stem.replace(/[. ]+$/, "");
}

export function suggestedDownloadName(doc: Pick<LocalResumeDocument, "title" | "content">) {
  const title = downloadStem(doc.title);
  if (title && title !== "未命名简历") return title;
  const { full_name, target_role } = doc.content.basics;
  const parts = [full_name.trim(), target_role.trim()].filter(Boolean);
  if (parts.length === 1) parts.push("简历");
  return downloadStem(parts.join("-")) || "个人简历";
}
