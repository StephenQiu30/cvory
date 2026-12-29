import {
  createEmptyBasics,
  workFields,
  getVisibleOptionalFields,
  isRichTextOnlySection,
  type ResumeContent,
  type ResumeSection,
  type ResumeSectionItem,
} from "@/lib/contract/contract";
import { LINE_HEIGHTS } from "@/lib/templates/smart-one-page";
import { blankItem } from "./authoring";
import {
  degree,
  entryUrl,
  escapeImportText,
  matchesContactUrl,
  readIntention,
  monthRange,
  profileLimits,
  profilePart,
  roleEnding,
  sectionTypeFor,
  shortCity,
} from "./resume-import";

export interface PdfRun {
  text: string;
  x: number;
  top: number;
  width: number;
  size: number;
  bold: boolean;
  block?: string;
  href?: string;
}

export interface PdfLine {
  page: number;
  top: number;
  text: string;
  html: string;
  block?: string;
  x: number;
  right: number;
  size: number;
  bold: boolean;
  href?: string;
}

// Chromium on Linux can print every weight as a Type 3 subset named “Thin”.
// PDF.js gives us the subset name but omits its weight. Only accept Skia's
// explicit, adjacent descriptor fields for an exact subset used on the page.
export function skiaBoldSubsets(data: Uint8Array) {
  const names = new Set<string>();
  const decoder = new TextDecoder("latin1");
  if (!decoder.decode(data.subarray(0, 4096)).includes("/Producer (Skia/PDF")) return names;
  const descriptor = /\/FontWeight [6-9]00\r?\n\/FontName \/([A-Z]{6}\+[\w.-]{1,128})\r?\n/g;
  for (const match of decoder.decode(data).matchAll(descriptor)) names.add(match[1]);
  return names;
}

// PDF files often put a different font subset on every few characters.
// Rebuild rows from baselines, then separate columns by the actual gap in ems.
export function pdfLines(
  runs: PdfRun[],
  page: number,
  dots: { x: number; y: number }[] = []
): PdfLine[] {
  const rows: PdfRun[][] = [];
  for (const run of runs.sort((a, b) => a.top - b.top)) {
    if (!run.text.trim()) continue;
    const last = rows.at(-1);
    if (last && Math.abs(last[0].top - run.top) < Math.max(2, run.size * 0.36)) last.push(run);
    else rows.push([run]);
  }
  // A side heading can share its baseline with the first line of its section.
  // Split only a recognized heading separated from the body by a column gap.
  const columns = rows.flatMap((row) => {
    row.sort((a, b) => a.x - b.x);
    if (row[0].bold) {
      const boundary = row.findIndex(
        (run, i) => i > 0 && run.x - row[i - 1].x - row[i - 1].width > run.size
      );
      if (boundary > 0) {
        const left = row.slice(0, boundary);
        if (
          sectionTypeFor(
            left
              .map((run) => run.text)
              .join("")
              .trim()
          )
        )
          return [left, row.slice(boundary)];
      }
    }
    return [row];
  });
  const lines = columns.map((row) => {
    const first = row[0];
    let text = "",
      html = "",
      href = "",
      bold = false,
      end = first.x;
    for (const run of row) {
      const space = (run.x - end) / run.size;
      const gap = text
        ? space > 0.8
          ? "\t"
          : space > 0.15 || /^\s/.test(run.text) || /\s$/.test(text)
            ? " "
            : ""
        : "";
      const value = run.text.trimStart();
      text = text.trimEnd() + gap + value;
      const nextHref = run.href && entryUrl.test(run.href) ? run.href : "";
      const changedLink = href !== nextHref;
      if (bold && (!run.bold || changedLink)) html += "</strong>";
      if (href && changedLink) html += "</a>";
      html += gap;
      if (nextHref && changedLink) html += '<a href="' + escapeImportText(nextHref) + '">';
      if (run.bold && (!bold || changedLink)) html += "<strong>";
      html += escapeImportText(value.trimEnd());
      href = nextHref;
      bold = run.bold;
      end = run.x + run.width;
    }
    // Letter-spaced Chinese headings may arrive as several runs.
    const compact = text.replace(/(?<=\p{Script=Han}) +(?=\p{Script=Han})/gu, "");
    return {
      text:
        first.bold && compact !== text && sectionTypeFor(compact) ? compact.trim() : text.trim(),
      html: html + (bold ? "</strong>" : "") + (href ? "</a>" : ""),
      block: first.block,
      x: first.x,
      top: first.top,
      right: end,
      page,
      size: first.size,
      bold: first.bold,
      ...(first.href && { href: first.href }),
    };
  });
  // Untagged PDF generators often draw each bullet. Match it to the text baseline
  // and keep indented wraps in that item, without overriding tagged paragraphs.
  dots.sort((a, b) => a.y - b.y);
  let next = 0;
  let previous: PdfLine | undefined;
  for (const line of lines) {
    const { x, top, size } = line;
    while (next < dots.length && dots[next].y < top - size * 0.65) next++;
    if (!line.block) {
      for (; next < dots.length && dots[next].y < top - size * 0.1; next++) {
        const gap = (x - dots[next].x) / size;
        if (gap > 0.3 && gap < 1.7) line.block = `LI-dot-${page}-${next}`;
      }
      if (
        !line.block &&
        previous?.block?.startsWith("LI-dot-") &&
        Math.abs(x - previous.x) < 2 &&
        top - previous.top < size * 2.1
      )
        line.block = previous.block;
    }
    previous = line;
  }
  return lines;
}

function readHeader(lines: PdfLine[]) {
  const basics = { ...createEmptyBasics() };
  for (const { text, href } of lines) {
    const cells = text.split(/\s+[•·]\s+|\s*[\t|｜]\s*/).filter(Boolean);
    // Keep a link only when its printed label and target agree.
    if (href && matchesContactUrl(cells[0] ?? "", href)) {
      cells[0] = href;
      if (cells.length === 2 && shortCity.test(cells[1]) && !roleEnding.test(cells[1]))
        cells[1] = "所在地：" + cells[1];
    }
    const intention = readIntention(basics, cells);
    if (intention) {
      Object.assign(basics, intention);
      continue;
    }
    for (const cell of cells) {
      const part = profilePart(cell, !basics.full_name);
      if (part && part[1].length <= profileLimits[part[0]] && !basics[part[0]])
        basics[part[0]] = part[1];
      else if (/^(男|女)$/.test(cell) && !basics.gender) basics.gender = cell;
      else if (/^\d{2}岁?$/.test(cell) && !basics.age) basics.age = cell;
      else if (/^(本科|大专|专科|硕士|博士|研究生)$/.test(cell) && !basics.degree)
        basics.degree = cell;
      else if (/^(?:微信|wechat)[:：]\s*\S{1,80}$/i.test(cell) && !basics.wechat)
        basics.wechat = cell.replace(/^(微信|wechat)[:：]\s*/i, "");
      else if (
        cells.length === 2 &&
        cells[0] === basics.github &&
        !basics.wechat &&
        /^[a-z][\w-]{5,19}$/i.test(cell)
      )
        basics.wechat = cell;
      else return;
    }
  }
  if (!basics.full_name || !(basics.phone || basics.email)) return;
  basics.visible_optional_fields = getVisibleOptionalFields(basics).filter((key) => !!basics[key]);
  return basics;
}

// PDF tags split at page boundaries. Preserve inline emphasis and continue a
// list item across a page without converting every wrapped line to a new bullet.
function richBody(lines: PdfLine[]) {
  const chunks: { list: boolean; html: string }[] = [];
  let last: PdfLine | undefined;
  for (const line of lines) {
    const marker = /^[•▪●]\s*/;
    const list = !!line.block?.startsWith("LI") || marker.test(line.text);
    const prev = chunks.at(-1);
    const same = last && line.block && last.block === line.block;
    const splitPage =
      last &&
      last.page !== line.page &&
      Math.abs(last.x - line.x) < 3 &&
      !/[。！？.!?]$/.test(last.text);
    const wrapped =
      last &&
      !line.block &&
      !last.block &&
      Math.abs(last.x - line.x) < 3 &&
      last.right > line.right - line.size &&
      !/[。！？.!?]$/.test(last.text);
    // A single tagged paragraph can also contain a bold project heading
    // followed by a description and a separately labelled stack.
    const newParagraph =
      !list &&
      last &&
      ((last.bold && !line.bold && last.text.length < 60) ||
        (/[。！？.!?]$/.test(last.text) && /^[^：:，。]{2,12}[:：]/.test(line.text)));
    if (
      prev &&
      last &&
      prev.list === list &&
      (same || splitPage || wrapped) &&
      !marker.test(line.text) &&
      !newParagraph
    ) {
      const space = /[a-z0-9]$/i.test(last.text) && /^[a-z0-9]/i.test(line.text) ? " " : "";
      prev.html += space + line.html;
    } else chunks.push({ list, html: line.html.replace(/^(<strong>)?[•▪●]\s*/, "$1") });
    last = line;
  }
  return chunks
    .map(({ list, html }, i) => {
      const p = "<p>" + html + "</p>";
      if (!list) return p;
      return (
        (chunks[i - 1]?.list ? "" : "<ul>") +
        "<li>" +
        p +
        "</li>" +
        (chunks[i + 1]?.list ? "" : "</ul>")
      );
    })
    .join("");
}

function readEntries(source: PdfLine[], id: string, type: ResumeSection["type"]) {
  const education = type === "education";
  const role = education ? degree : roleEnding;
  const city = (value: string) =>
    shortCity.test(value) && !roleEnding.test(value) && !degree.test(value);
  // Some two-row headings align the date with the role, below the company.
  const lines: PdfLine[] = [];
  for (const line of source) {
    const above = lines.at(-1);
    const range = monthRange.exec(line.text);
    if (range && above?.bold && !above.block && !line.block && !monthRange.test(above.text)) {
      const [company, place, extra] = above.text.split("\t");
      const position = line.text.replace(range[0], "").trim();
      if (
        !extra &&
        (!place || city(place)) &&
        position.length <= 80 &&
        !/[。！？，：\t]/.test(company + position) &&
        role.test(position)
      ) {
        lines[lines.length - 1] = {
          ...above,
          text: [company, position, place, range[0]].filter(Boolean).join("\t"),
        };
        continue;
      }
    }
    lines.push(line);
  }
  const entries: ResumeSectionItem[] = [];
  const starts = lines.flatMap((line, i) =>
    monthRange.test(line.text) && !line.block?.startsWith("LI") ? [i] : []
  );
  if (starts[0] !== 0) return;
  for (const [index, start] of starts.entries()) {
    const first = lines[start],
      match = monthRange.exec(first.text)!;
    const cells = first.text
      .replace(match[0], "")
      .split(/\s*[\t|｜]\s*/)
      .map((s) => s.trim())
      .filter(Boolean);
    const title = cells.shift();
    if (!title || title.length > 160 || (!first.bold && !first.text.includes("\t"))) return;
    const body = lines.slice(start + 1, starts[index + 1]);
    const sub = body[0];
    let location = "";
    if (cells.length > 1 && role.test(cells.at(-2)!) && city(cells.at(-1)!))
      location = cells.pop()!;
    const roleBelow =
      !!sub &&
      role.test(sub.text.split("\t")[0]) &&
      !sub.block &&
      !/[，。；：]/.test(sub.text) &&
      sub.text.length <= 48;
    if (cells.length === 1 && roleBelow && city(cells[0])) location = cells.pop()!;
    if (
      sub &&
      !entryUrl.test(sub.text) &&
      (!sub.bold || roleBelow) &&
      !sub.block &&
      !cells.length &&
      (!education || /(?:博士|硕士|本科|学士|大专|专科|研究生)(?:\s|$)/.test(sub.text)) &&
      sub.text.length <= 48 &&
      !/[，。；：]/.test(sub.text)
    ) {
      const parts = sub.text.split(/\s+/);
      if (parts.length >= 2 && !location && city(parts.at(-1)!)) location = parts.pop()!;
      cells.push(parts.join(" "));
      body.shift();
    }
    if (cells.join(" ").length > 160) return;
    entries.push({
      ...blankItem(id + "-" + (index + 1)),
      title,
      ...(type === "work"
        ? workFields({ subtitle: cells.join(" ") })
        : { subtitle: cells.join(" ") }),
      link: entryUrl.test(body[0]?.text ?? "") ? body.shift()!.text : "",
      location,
      start_month: match[1] + "-" + match[2].padStart(2, "0"),
      end_month: match[3] ? match[3] + "-" + match[4].padStart(2, "0") : "",
      is_current: !match[3],
      content_html: richBody(body),
    });
  }
  return entries;
}

/** Only bypass the review form when the complete document has a usable structure. */
export function structuredPdf(lines: PdfLine[]): ResumeContent | undefined {
  const headings = lines.flatMap((line, i) => {
    const type = sectionTypeFor(line.text);
    return type ? [{ i, type, title: line.text.replace(/[:：]$/, "") }] : [];
  });
  if (!headings.length) return;
  const basics = readHeader(lines.slice(0, headings[0].i));
  if (!basics) return;
  const sections: ResumeSection[] = [];
  for (const [index, { i, type, title }] of headings.entries()) {
    const id = "sec-import-" + (index + 1);
    const body = lines.slice(i + 1, headings[index + 1]?.i);
    const rich = isRichTextOnlySection(type);
    const items = rich ? [] : readEntries(body, id, type);
    const rich_text_html = rich ? richBody(body) : "";
    if (!items || items.some((t) => t.content_html.length > 20000) || rich_text_html.length > 20000)
      return;
    sections.push({ id, title, type, visible: true, items, rich_text_html });
  }
  if (!sections.some((s) => s.items.length)) return;
  return { basics, sections, style_overrides: readStyle(lines, lines[headings[0].i].x) };
}

// Infer the closest available controls from body text, ignoring heading gaps and page breaks.
function readStyle(lines: PdfLine[], margin: number): ResumeContent["style_overrides"] {
  const bodySizes = lines
    .filter((l) => l.text.length >= 16)
    .map((l) => l.size)
    .sort((a, b) => a - b);
  const size = Math.round(bodySizes[Math.floor(bodySizes.length / 2)] ?? 11);
  const baselines = lines
    .flatMap((line, index) => {
      const before = lines[index - 1];
      if (
        !before ||
        before.page !== line.page ||
        Math.abs(before.size - size) > 0.5 ||
        Math.abs(line.size - size) > 0.5
      )
        return [];
      const step = (line.top - before.top) / line.size;
      return step >= 1.05 && step <= 2 ? [step] : [];
    })
    .sort((a, b) => a - b);
  const ratio = baselines.length >= 3 ? baselines[Math.floor(baselines.length / 2)] : 1.5;
  const line_height = LINE_HEIGHTS.reduce((best, h) =>
    Math.abs(ratio - h) < Math.abs(ratio - best) ? h : best
  );
  return {
    font_size_pt: size >= 12 ? 12 : size <= 9 ? 9 : size === 10 ? 10 : 11,
    line_height,
    spacing: margin < 24 ? "compact" : margin > 31 ? "relaxed" : "standard",
  };
}
