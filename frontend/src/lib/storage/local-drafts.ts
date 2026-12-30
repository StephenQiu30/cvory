import { DraftError } from "@/lib/storage/draft-error";
import {
  CVORY_CONTRACT_VERSION,
  createEmptyResumeContent,
  getBasicHeader,
  isRichTextOnlySection,
  stripHtmlToText,
  type LocalResumeDocument,
  type ResumeContent,
  type ResumeSection,
  type ResumeSectionItem,
  type SupportedTemplateId,
} from "@/lib/contract/contract";

import { getStoredAuthSession, subscribeAuthSession } from "@/lib/auth-session";
import {
  draftStorageIssue,
  readAllDrafts,
  mutateDrafts,
  STORAGE_KEY,
  subscribeDraftCache,
} from "./draft-cache";

const EMPTY_DRAFTS: readonly LocalResumeDocument[] = [];
let cachedRaw: string | null | undefined;
let cachedOwner: string | undefined;
let cachedList: readonly LocalResumeDocument[] = EMPTY_DRAFTS;

export function generateStableId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function subscribeLocalDrafts(callback: () => void) {
  const unsubscribeDrafts = subscribeDraftCache(callback);
  const unsubscribeAuth = subscribeAuthSession(callback);
  return () => {
    unsubscribeDrafts();
    unsubscribeAuth();
  };
}

export function getLocalDraftsSnapshot(): readonly LocalResumeDocument[] {
  if (typeof window === "undefined") {
    return EMPTY_DRAFTS;
  }
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return EMPTY_DRAFTS;
  }
  const owner = getStoredAuthSession()?.user.id;
  if (cachedRaw === raw && cachedOwner === owner) {
    return cachedList;
  }
  cachedRaw = raw;
  cachedOwner = owner;
  cachedList = readAllDrafts().filter((draft) =>
    draft.remote_id || draft.owner_id ? Boolean(owner && draft.owner_id === owner) : true
  );
  return cachedList;
}

export function getLocalDraftsServerSnapshot(): readonly LocalResumeDocument[] {
  return EMPTY_DRAFTS;
}

export function getLocalDraftById(id: string): LocalResumeDocument | null {
  return getLocalDraftsSnapshot().find((item) => item.id === id || item.remote_id === id) ?? null;
}

export function createLocalDraft(
  templateId: SupportedTemplateId,
  title: string = "未命名简历",
  content: ResumeContent = createEmptyResumeContent()
): LocalResumeDocument {
  const now = new Date().toISOString();
  const created: LocalResumeDocument = {
    id: generateStableId("draft"),
    contract_version: CVORY_CONTRACT_VERSION,
    title: title.trim() || "未命名简历",
    template_id: templateId,
    version: 1,
    content,
    updated_at: now,
  };
  if (!saveLocalDraft(created, undefined))
    throw new DraftError(draftStorageIssue() ?? "请检查存储权限和剩余空间。");
  return created;
}

export function saveLocalDraft(
  doc: LocalResumeDocument,
  base: LocalResumeDocument | undefined
): boolean {
  if (
    (doc.remote_id || doc.owner_id) &&
    (!doc.owner_id || doc.owner_id !== getStoredAuthSession()?.user.id)
  )
    return false;
  // An absent base is insert-only. Compare this draft, not other tabs’ unrelated edits.
  return mutateDrafts((drafts) => {
    const current = drafts.find((item) => item.id === doc.id);
    if (!sameStoredDraft(current, base)) return null;
    return [doc, ...drafts.filter((item) => item.id !== doc.id)];
  });
}

export function sameStoredDraft(
  a: LocalResumeDocument | undefined,
  b: LocalResumeDocument | undefined
) {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}

export function renameLocalDraft(target: LocalResumeDocument, title: string): LocalResumeDocument {
  const updated: LocalResumeDocument = {
    ...target,
    title: title.trim() || target.title,
    updated_at: new Date().toISOString(),
  };
  if (!saveLocalDraft(updated, target)) throw new DraftError("请检查存储权限和剩余空间。");
  return updated;
}

export function copyDraftTitle(title: string, suffix = "（副本）") {
  return title.slice(0, 120 - suffix.length).replace(/[\uD800-\uDBFF]$/, "") + suffix;
}

export function duplicateLocalDraft(sourceId: string): LocalResumeDocument | null {
  const source = getLocalDraftById(sourceId);
  if (!source) {
    return null;
  }
  return createLocalDraft(
    source.template_id,
    copyDraftTitle(source.title),
    structuredClone(source.content)
  );
}

export function deleteLocalDraft(target: LocalResumeDocument): void {
  if (target.owner_id && target.owner_id !== getStoredAuthSession()?.user.id)
    throw new DraftError("登录账号已变更。");
  if (
    !mutateDrafts((drafts) => {
      const current = drafts.find((item) => item.id === target.id);
      if (!current) return drafts;
      if (!sameStoredDraft(current, target))
        throw new DraftError("稿件已变化，已保留本机修改，请重新核对。");
      return drafts.filter((item) => item.id !== target.id);
    })
  )
    throw new DraftError("无法更新本机稿件，请检查存储权限。");
}

/**
 * Converts structured resume sections into clean Markdown for Markdown editing mode.
 */
export function resumeToMarkdown(doc: LocalResumeDocument): string {
  const lines: string[] = [];
  const header = getBasicHeader(doc.content.basics);
  lines.push(`# ${header.name}`);
  for (const row of header.rows) {
    if (row.length) lines.push(row.map((field) => field.text).join(" | "));
  }
  lines.push("");

  for (const sec of doc.content.sections) {
    if (!sec.visible) {
      continue;
    }
    const row = markdownSection(sec);
    lines.push(`## ${row.heading}`, ...row.lines);
    for (const item of row.items) {
      lines.push(`### ${item.heading}`, ...item.lines, "");
    }
    if (!row.items.length) lines.push("");
  }
  return lines.join("\n").trim() + "\n";
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function linesToHtml(lines: readonly string[]): string {
  const bulletLines = lines.filter((line) => line.startsWith("- ") || line.startsWith("* "));
  if (bulletLines.length === lines.length && bulletLines.length > 0) {
    const items = bulletLines
      .map((line) => `<li>${escapeHtml(line.slice(2).trim())}</li>`)
      .join("");
    return `<ul>${items}</ul>`;
  }
  return lines.map((line) => `<p>${escapeHtml(line)}</p>`).join("");
}

function itemHeading(item: ResumeSectionItem): string {
  const end = item.is_current ? "至今" : item.end_month;
  const dateRange = end ? `${item.start_month} - ${end}` : item.start_month;
  // Keep empty columns so an end-only date or missing role survives editing.
  const columns = [
    item.title,
    item.subtitle,
    dateRange,
    item.department ? "部门：" + item.department : "",
  ];
  while (columns.length > 1 && !columns[columns.length - 1]) columns.pop();
  return columns.join(" | ").trim();
}

interface MarkdownEntry {
  heading: string;
  lines: string[];
}

interface MarkdownSection extends MarkdownEntry {
  items: MarkdownEntry[];
}

function markdownItem(item: ResumeSectionItem): MarkdownEntry {
  const body = stripHtmlToText(item.content_html);
  return { heading: itemHeading(item), lines: body ? [`- ${body}`] : [] };
}

function markdownSection(section: ResumeSection): MarkdownSection {
  const richOnly = isRichTextOnlySection(section.type);
  const body = richOnly ? stripHtmlToText(section.rich_text_html) : "";
  return {
    heading: section.title,
    items: richOnly ? [] : section.items.map(markdownItem),
    lines: body ? [body] : [],
  };
}

/** Reserve exact matches before matching edited headings, including repeated names. */
function matchHeadings<T>(
  rows: readonly MarkdownEntry[],
  existing: readonly T[],
  project: (row: T) => MarkdownEntry
): (T | undefined)[] {
  const available = existing.map((item) => {
    const row = project(item);
    return { item, title: row.heading, markdown: JSON.stringify(row) };
  });
  const matches = rows.map((row) => {
    const markdown = JSON.stringify(row);
    const index = available.findIndex((entry) => entry.markdown === markdown);
    return index < 0 ? undefined : available.splice(index, 1)[0].item;
  });
  const named = matches.map((item, index) => {
    if (item) return item;
    const match = available.findIndex((entry) => entry.title === rows[index].heading);
    return match < 0 ? undefined : available.splice(match, 1)[0].item;
  });
  // With the same row count, unmatched headings can be renamed in place.
  return rows.length === existing.length
    ? named.map((match) => match ?? available.shift()?.item)
    : named;
}

function matchSessionRows<T extends { readonly id: string }>(
  rows: readonly MarkdownEntry[],
  baseline: readonly T[],
  current: readonly T[],
  project: (row: T) => MarkdownEntry
): (T | undefined)[] {
  const matches = matchHeadings(rows, baseline, project);
  const baselineIds = new Set(baseline.map((row) => row.id));
  // Rows created in this editing session already have IDs after the first keystroke.
  const additions = matchHeadings(
    rows.filter((_, index) => !matches[index]),
    current.filter((row) => !baselineIds.has(row.id)),
    project
  );
  let index = 0;
  return matches.map((match) => match ?? additions[index++]);
}

function parseItem(entry: MarkdownEntry, original?: ResumeSectionItem): ResumeSectionItem {
  const originalBody = original && markdownItem(original).lines.join("\n");
  const contentHtml =
    original && originalBody === entry.lines.join("\n")
      ? original.content_html
      : linesToHtml(entry.lines);
  if (original && entry.heading === itemHeading(original)) {
    return { ...original, content_html: contentHtml };
  }
  const [title = "", subtitle = "", date = "", extra] = entry.heading
    .split("|")
    .map((part) => part.trim());
  const department = extra?.startsWith("部门：") ? extra.slice(3).trim() : undefined;
  const range = /^(\d{4}-\d{2})?(?:\s*[-–~]\s*(\d{4}-\d{2}|至今)?)?$/.exec(date);
  return {
    id: original?.id ?? generateStableId("item"),
    title,
    subtitle,
    ...(department !== undefined || original?.department !== undefined
      ? { department: department ?? "" }
      : {}),
    start_month: range?.[1] ?? "",
    end_month: range?.[2] === "至今" ? "" : (range?.[2] ?? ""),
    is_current: range?.[2] === "至今" || date === "至今",
    location: original?.location ?? "",
    link: original?.link ?? "",
    content_html: contentHtml,
  };
}

/** Keep hidden chapters in their original slots while respecting Markdown's visible order. */
export function applyMarkdownToResume(
  current: LocalResumeDocument,
  markdown: string,
  baseline: readonly ResumeSection[] = current.content.sections
): LocalResumeDocument {
  let fullName = current.content.basics.full_name;
  const rows: MarkdownSection[] = [];
  let section: MarkdownSection | undefined;
  let item: MarkdownEntry | undefined;
  for (const raw of markdown.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === "#" || line.startsWith("# ")) {
      fullName = line.slice(1).trim();
    } else if (line.startsWith("## ")) {
      section = { heading: line.slice(3).trim(), items: [], lines: [] };
      rows.push(section);
      item = undefined;
    } else if (section && (line === "###" || line.startsWith("### "))) {
      item = { heading: line.slice(3).trim(), lines: [] };
      section.items.push(item);
    } else if (line && section) {
      (item ?? section).lines.push(line);
    }
  }

  const sources = matchSessionRows(
    rows,
    baseline.filter((sec) => sec.visible),
    current.content.sections.filter((sec) => sec.visible),
    markdownSection
  );
  const matchedIds = new Set<string>();
  const parsed = rows.map((row, index): ResumeSection => {
    const previous = sources[index];
    if (previous) matchedIds.add(previous.id);
    const type = previous?.type ?? "custom";
    const previousItems = previous?.items ?? [];
    const recentItems =
      current.content.sections.find((sec) => sec.id === previous?.id)?.items ?? [];
    const items = matchSessionRows(row.items, previousItems, recentItems, markdownItem);
    const previousHtml = previous?.rich_text_html ?? "";
    const richText =
      isRichTextOnlySection(type) && row.lines.join("\n") !== stripHtmlToText(previousHtml)
        ? linesToHtml(row.lines)
        : previousHtml;
    return {
      id: previous?.id ?? generateStableId("sec"),
      type,
      title: row.heading,
      visible: true,
      rich_text_html: richText,
      items: row.items.map((entry, index) => parseItem(entry, items[index])),
    };
  });

  let visibleIndex = 0;
  const sections = baseline.map((original) => {
    if (matchedIds.has(original.id)) return parsed[visibleIndex++];
    return original.visible ? { ...original, visible: false } : original;
  });
  return {
    ...current,
    content: {
      ...current.content,
      basics: { ...current.content.basics, full_name: fullName },
      sections: [...sections, ...parsed.slice(visibleIndex)],
    },
    updated_at: new Date().toISOString(),
  };
}
