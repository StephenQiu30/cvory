import type {
  WordBlock,
  WordListInfo,
  WordPaperDocument,
} from './word-paper.types';

/**
 * Self-contained browser evaluation function serialized by Playwright into the print page.
 * Must not reference any module-scoped runtime values outside its own body.
 */
export function readWordPaper(paper: Element): WordPaperDocument {
  const article = paper.querySelector('article');
  if (!article) {
    throw new Error('Missing article element in print paper');
  }
  const styles = new WeakMap<Element, CSSStyleDeclaration>();
  const getCss = (element: Element): CSSStyleDeclaration => {
    const cached = styles.get(element);
    if (cached) {
      return cached;
    }
    const computed = getComputedStyle(element);
    styles.set(element, computed);
    return computed;
  };

  const colorCache = new Map<string, string | null>();
  const canvasContext = document
    .createElement('canvas')
    .getContext('2d', { willReadFrequently: true });
  if (!canvasContext) {
    throw new Error('Unable to create 2D canvas context');
  }

  const toHexColor = (color: string): string | null => {
    if (!colorCache.has(color)) {
      canvasContext.clearRect(0, 0, 1, 1);
      canvasContext.fillStyle = color;
      canvasContext.fillRect(0, 0, 1, 1);
      const [red, green, blue, alpha] = canvasContext.getImageData(
        0,
        0,
        1,
        1
      ).data;
      const hexValue = alpha
        ? [red, green, blue]
            .map((channel) => channel.toString(16).padStart(2, '0'))
            .join('')
        : null;
      colorCache.set(color, hexValue);
    }
    return colorCache.get(color) ?? null;
  };

  // Computed fontFamily returns the CSS stack even when its first face is absent.
  // Two reference faces distinguish a real match from the browser's fallback.
  const measuredFonts = new Map<string, string>();
  const resolveFontName = (style: CSSStyleDeclaration): string => {
    const stack = style.fontFamily;
    const cached = measuredFonts.get(stack);
    if (cached !== undefined) {
      return cached;
    }
    const faces = stack
      .split(',')
      .map((face) => face.trim().replace(/^["']|["']$/g, ''));
    const measureWidth = (family: string): number => {
      canvasContext.font = `24px ${family}`;
      return canvasContext.measureText('MiWl123简历').width;
    };
    const selected = faces.find((face) =>
      ['monospace', 'serif'].some(
        (fallback) =>
          measureWidth(`${JSON.stringify(face)}, ${fallback}`) !==
          measureWidth(fallback)
      )
    );
    const resolved = selected ?? faces[0];
    measuredFonts.set(stack, resolved);
    return resolved;
  };

  const rootStyle = getCss(article);
  const section = article.querySelector('section');
  // Rich-text sections wrap the heading and body in one editing target.
  const heading = section?.querySelector('.paper-heading');
  const sectionColumn =
    section && heading && getCss(heading).cssFloat === 'left'
      ? {
          width: parseFloat(getCss(section).paddingLeft),
          rule: toHexColor(getCss(section).borderTopColor),
        }
      : null;
  const textStart =
    article.getBoundingClientRect().left +
    parseFloat(rootStyle.paddingLeft) +
    (sectionColumn?.width ?? 0);
  const headerElement = article.querySelector('header');
  const portraitElement = headerElement?.querySelector(
    'img[data-resume-portrait]'
  );
  const portraitRect = portraitElement?.getBoundingClientRect();
  const blocks: WordBlock[] = [];
  const listIds = new Map<Element, number>();
  const seenItems = new Set<Element>();
  let lastOwner: Element | undefined;
  let lastInlineParent: Element | undefined;
  let lastBottom: number | undefined;

  const walker = document.createTreeWalker(
    article,
    NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT
  );

  while (walker.nextNode()) {
    const node = walker.currentNode;
    const element =
      node.nodeType === Node.TEXT_NODE ? node.parentElement : (node as Element);
    if (!element) {
      continue;
    }
    let text: string;
    if (node.nodeType === Node.TEXT_NODE) {
      text = (node.textContent ?? '').replace(/[ \t\r\n]+/g, ' ');
    } else if (element.tagName === 'BR') {
      text = '\n';
    } else if (
      element.tagName === 'HR' ||
      (!element.childNodes.length && /^(P|LI)$/.test(element.tagName))
    ) {
      text = '';
    } else {
      continue;
    }

    if (text === ' ') {
      const range = document.createRange();
      range.selectNodeContents(node);
      if (!range.getBoundingClientRect().width) {
        continue;
      }
    }
    if (
      !element.getClientRects().length ||
      element.closest('[aria-hidden="true"]')
    ) {
      continue;
    }

    // Heading rows may put the date before or after the title.
    const headingRow = element.closest('[data-resume-item-heading]');
    const owner =
      headingRow ??
      element.closest('p,h1,h2,h3,h4,li,hr,blockquote,div,section,article');
    if (!owner) {
      continue;
    }
    const isHeader = Boolean(owner.closest('header'));
    const listItem = element.closest('li');

    if (lastOwner !== owner) {
      if (text === ' ') {
        continue;
      }
      const rect = owner.getBoundingClientRect();
      const previousBlock = blocks.at(-1);
      if (
        !isHeader &&
        portraitRect &&
        (previousBlock?.header || !blocks.length)
      ) {
        lastBottom = Math.max(lastBottom ?? 0, portraitRect.bottom);
      }
      const ownerStyle = getCss(owner);
      const parent = owner.parentElement;
      const isSectionHeading =
        owner.tagName === 'H3' &&
        parent !== null &&
        (parent.parentElement?.tagName === 'SECTION' ||
          parent.classList.contains('paper-heading'));
      const leaderRule = isSectionHeading
        ? parent.querySelector('[aria-hidden="true"]')
        : null;

      let listInfo: WordListInfo | null = null;
      if (listItem?.parentElement) {
        const container = listItem.parentElement;
        if (!listIds.has(container)) {
          listIds.set(container, listIds.size + 1);
        }
        const listId = listIds.get(container) ?? 1;
        listInfo = {
          id: listId,
          ordered: container.tagName === 'OL',
          circle: getCss(listItem).listStyleType === 'circle',
          square: getCss(listItem).listStyleType === 'square',
          start: container instanceof HTMLOListElement ? container.start : 1,
          marker: !seenItems.has(listItem),
          indent: Math.max(
            16,
            listItem.getBoundingClientRect().left - textStart
          ),
        };
        seenItems.add(listItem);
      }

      const parentStyle = parent ? getCss(parent) : null;
      const hasOwnerBottomBorder = parseFloat(ownerStyle.borderBottomWidth) > 0;
      const hasParentBottomBorder =
        parentStyle !== null && parseFloat(parentStyle.borderBottomWidth) > 0;
      const hasParentLeftBorder =
        parentStyle !== null && parseFloat(parentStyle.borderLeftWidth) > 0;

      let ruleColor: string | null = null;
      if (owner.tagName === 'HR') {
        ruleColor = toHexColor(ownerStyle.borderTopColor);
      } else if (isSectionHeading && hasOwnerBottomBorder) {
        ruleColor = toHexColor(ownerStyle.borderBottomColor);
      } else if (isSectionHeading && hasParentBottomBorder) {
        ruleColor = toHexColor(parentStyle.borderBottomColor);
      }

      blocks.push({
        header: isHeader,
        heading: isSectionHeading,
        centered: ownerStyle.textAlign === 'center',
        fill:
          isSectionHeading && parentStyle
            ? toHexColor(parentStyle.backgroundColor)
            : null,
        stripe:
          isSectionHeading && hasParentLeftBorder
            ? toHexColor(parentStyle.borderLeftColor)
            : null,
        firstLine: parseFloat(ownerStyle.textIndent) || 0,
        leftIndent: owner.closest('.paper-description, .paper-link')
          ? Math.max(0, rect.left - textStart)
          : 0,
        title: isHeader && owner.tagName === 'H2',
        list: listInfo,
        before: Math.max(0, rect.top - (lastBottom ?? rect.top)),
        lineHeight:
          parseFloat(ownerStyle.lineHeight) ||
          parseFloat(ownerStyle.fontSize) * 1.4,
        shortRule: isSectionHeading && hasOwnerBottomBorder,
        rule: ruleColor,
        leader: leaderRule
          ? toHexColor(getCss(leaderRule).backgroundColor)
          : null,
        runs: [],
      });
      lastBottom = rect.bottom;
      lastOwner = owner;
      lastInlineParent = undefined;
    }

    const currentBlock = blocks.at(-1);
    if (!currentBlock) {
      continue;
    }
    const ancestors: Element[] = [];
    for (
      let cursor: Element | null = element;
      cursor && cursor !== owner.parentElement;
      cursor = cursor.parentElement
    ) {
      ancestors.push(cursor);
    }
    const elementStyle = getCss(element);
    const spacedSpan = ancestors.find(
      (ancestor) =>
        ancestor.parentElement !== null &&
        (parseFloat(getCss(ancestor).marginLeft) > 0 ||
          parseFloat(getCss(ancestor.parentElement).columnGap) > 0)
    );
    if (headingRow?.children[1]?.contains(element) && !currentBlock.date) {
      text = `\t${text}`;
      currentBlock.date = true;
      if (headingRow.firstElementChild?.matches('.paper-date')) {
        currentBlock.titleOffset =
          headingRow.children[1].getBoundingClientRect().left -
          headingRow.getBoundingClientRect().left;
      }
    } else if (
      currentBlock.runs.length &&
      spacedSpan &&
      lastInlineParent !== spacedSpan
    ) {
      text = `  ${text}`;
    }
    lastInlineParent = spacedSpan;

    const fieldElement = element.closest('header [data-resume-field]');
    const fieldName =
      fieldElement instanceof HTMLElement
        ? fieldElement.dataset.resumeField
        : undefined;
    const background = ancestors
      .map((ancestor) => toHexColor(getCss(ancestor).backgroundColor))
      .find((value) => Boolean(value));

    currentBlock.runs.push({
      text,
      icon:
        fieldElement?.querySelector('svg') &&
        !element.matches('.paper-separator')
          ? fieldName
          : undefined,
      iconLabel: fieldElement?.getAttribute('title'),
      font: resolveFontName(elementStyle),
      size: parseFloat(elementStyle.fontSize),
      color: toHexColor(elementStyle.color),
      background,
      bold: parseInt(elementStyle.fontWeight, 10) >= 500,
      italic: elementStyle.fontStyle === 'italic',
      underline: ancestors.some((ancestor) =>
        getCss(ancestor).textDecorationLine.includes('underline')
      ),
      strike: ancestors.some((ancestor) =>
        getCss(ancestor).textDecorationLine.includes('line-through')
      ),
      vertical: element.closest('sup,sub')?.tagName,
      href: element.closest('a[href]')?.getAttribute('href'),
    });
  }

  return {
    sectionColumn,
    doubleHeaderRule:
      headerElement && getCss(headerElement).borderBottomStyle === 'double'
        ? toHexColor(getCss(headerElement).borderBottomColor)
        : null,
    font: resolveFontName(rootStyle),
    size: parseFloat(rootStyle.fontSize),
    margins: [
      parseFloat(rootStyle.paddingTop),
      parseFloat(rootStyle.paddingRight),
      parseFloat(rootStyle.paddingBottom),
      parseFloat(rootStyle.paddingLeft),
    ],
    portrait:
      portraitRect && headerElement
        ? {
            width: portraitRect.width,
            height: portraitRect.height,
            left: getCss(headerElement).flexDirection === 'row-reverse',
            gap: parseFloat(getCss(headerElement).columnGap) || 0,
          }
        : null,
    blocks,
  };
}
