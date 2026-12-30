import { createHash } from 'node:crypto';
import { parseFragment, type DefaultTreeAdapterMap } from 'parse5';
import type { ApiSchemas, ResumeContent } from '../../common';

type Fragment = DefaultTreeAdapterMap['node'];
type TextNode = DefaultTreeAdapterMap['textNode'];
export type Segment = ApiSchemas['CareerSegment'] & {
  replace: (replacement: string) => void;
};

function* textNodes(node: Fragment): Generator<TextNode> {
  if ('value' in node) {
    yield node;
    return;
  }
  if (
    'tagName' in node &&
    (![
      'p',
      'div',
      'ul',
      'ol',
      'li',
      'span',
      'strong',
      'b',
      'em',
      'i',
      'u',
      's',
      'strike',
      'del',
      'mark',
      'blockquote',
      'h1',
      'h2',
      'h3',
      'h4',
      'h5',
      'h6',
      'code',
      'pre',
    ].includes(node.tagName) ||
      node.attrs.some(
        ({ name, value }) =>
          name === 'hidden' ||
          (name === 'aria-hidden' && value === 'true') ||
          (name === 'style' &&
            /display\s*:\s*none|visibility\s*:\s*hidden/i.test(value))
      ))
  ) {
    return;
  }
  if ('childNodes' in node) {
    for (const child of node.childNodes) {
      yield* textNodes(child);
    }
  }
}

/** Keep source offsets so an edit never reserializes a sibling, link or formatting tag. */
export function segments(content: ResumeContent): Segment[] {
  const result: Segment[] = [];
  for (const [sectionIndex, section] of (content.sections ?? []).entries()) {
    if (!section.visible) {
      continue;
    }
    function add(
      html: string,
      itemId: string | null,
      itemIndex: number,
      title: string,
      write: (html: string) => void
    ): void {
      let index = 0;
      for (const node of textNodes(
        parseFragment(html, { sourceCodeLocationInfo: true })
      )) {
        const loc = node.sourceCodeLocation;
        const text = node.value.trim();
        if (!text || text.length > 4000 || !loc) {
          continue;
        }
        const target = createHash('sha256')
          .update(
            JSON.stringify([section.id, sectionIndex, itemId, itemIndex, index])
          )
          .digest('hex');
        index++;
        const label = [section.title, title, `片段 ${index}`]
          .filter(Boolean)
          .join(' · ');
        result.push({
          target,
          label,
          text,
          replace(replacement) {
            const escaped = node.value
              .replace(text, () => replacement)
              .replaceAll('&', '&amp;')
              .replaceAll('<', '&lt;')
              .replaceAll('>', '&gt;');
            write(
              html.slice(0, loc.startOffset) +
                escaped +
                html.slice(loc.endOffset)
            );
          },
        });
      }
    }
    add(section.rich_text_html, null, -1, '', (html) => {
      section.rich_text_html = html;
    });
    for (const [index, item] of (section.items ?? []).entries()) {
      add(
        item.content_html,
        item.id,
        index,
        `${index + 1}. ${item.title}`,
        (html) => {
          item.content_html = html;
        }
      );
    }
  }
  return result;
}
