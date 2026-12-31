import { parseFragment, type DefaultTreeAdapterTypes } from "parse5";

export interface Cursor {
  from: number;
  to: number;
  atStart: boolean;
  text: string;
}

interface Fragment {
  raw: string;
  start: number;
  end: number;
  first: number;
  last: number;
  offset: number;
}

const readable = new Set([
  "p",
  "div",
  "ul",
  "ol",
  "li",
  "span",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "strike",
  "del",
  "mark",
  "blockquote",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "code",
  "pre",
]);

// Match the server's segment ordinals. Count all text in DOM offsets, including
// skipped links, so that repeated words never select a sibling by accident.
export function writingFragments(html: string) {
  const fragments: Fragment[] = [];
  let text = "";
  function visit(node: DefaultTreeAdapterTypes.Node, allowed: boolean) {
    if ("value" in node) {
      const raw = node.value;
      const offset = text.length;
      text += raw;
      const loc = node.sourceCodeLocation;
      const trimmed = raw.trim();
      if (!allowed || !loc || !trimmed || trimmed.length > 4000) return;
      const first = raw.length - raw.trimStart().length;
      fragments.push({
        raw,
        first,
        last: first + trimmed.length,
        offset,
        start: loc.startOffset,
        end: loc.endOffset,
      });
      return;
    }
    if ("tagName" in node) {
      allowed &&=
        readable.has(node.tagName) &&
        !node.attrs.some(
          ({ name, value }) =>
            name === "hidden" ||
            (name === "aria-hidden" && value === "true") ||
            (name === "style" && /display\s*:\s*none|visibility\s*:\s*hidden/i.test(value))
        );
    }
    if ("childNodes" in node) for (const child of node.childNodes) visit(child, allowed);
  }
  visit(parseFragment(html, { sourceCodeLocationInfo: true }), true);
  return { html, fragments, text };
}

export function writingSelection(
  body: ReturnType<typeof writingFragments>,
  cursor: Cursor | number
) {
  const { fragments, text, html } = body;
  let index: number;
  if (typeof cursor === "number") {
    index = cursor;
  } else {
    const { from, to, atStart } = cursor;
    if (cursor.text !== text || from > to) return;
    index = fragments.findIndex(({ offset, raw }) => {
      if (from === to && atStart) return from === offset;
      return from >= offset && to <= offset + raw.length;
    });
  }
  const node = fragments[index];
  if (!node) return;
  let { first, last } = node;
  const selected = typeof cursor !== "number" && cursor.from < cursor.to;
  if (selected) {
    const part = node.raw.slice(cursor.from - node.offset, cursor.to - node.offset);
    first = cursor.from - node.offset + part.length - part.trimStart().length;
    last = first + part.trim().length;
  }
  const source = node.raw.slice(first, last);
  if (!source || /[\uD800-\uDFFF]/u.test(source)) return;
  return {
    source,
    index,
    selected,
    range_start: first - node.first,
    range_end: last - node.first,
    cursorAfter(replacement: string): Cursor {
      const from = node.offset + first;
      return {
        from,
        to: from + replacement.length,
        atStart: first === 0,
        text: text.slice(0, from) + replacement + text.slice(node.offset + last),
      };
    },
    replace(replacement: string) {
      const raw = node.raw.slice(0, first) + replacement + node.raw.slice(last);
      const safe = raw.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
      return html.slice(0, node.start) + safe + html.slice(node.end);
    },
  };
}

// backend/src/modules/career/segments.ts binds the same path to the account's
// stored document version. Do not send the rest of the document to obtain it.
export async function writingTarget(
  sectionId: string,
  sectionIndex: number,
  itemId: string | null,
  itemIndex: number,
  index: number
) {
  const path = JSON.stringify([sectionId, sectionIndex, itemId, itemIndex, index]);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(path));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}
