// Read the printed page after fonts and the visible portrait are ready. Word receives
// the resolved presentation, including template defaults and per-resume overrides.
module.exports = (paper) => {
  const article = paper.querySelector("article");
  const styles = new WeakMap();
  function css(element) {
    if (!styles.has(element)) styles.set(element, getComputedStyle(element));
    return styles.get(element);
  }
  const colorCache = new Map();
  const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  function hex(color) {
    if (!colorCache.has(color)) {
      canvas.clearRect(0, 0, 1, 1);
      canvas.fillStyle = color;
      canvas.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data;
      colorCache.set(
        color,
        a ? [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("") : null
      );
    }
    return colorCache.get(color);
  }
  // Computed fontFamily returns the CSS stack even when its first face is absent.
  // Two reference faces distinguish a real match from the browser's fallback.
  const measuredFonts = new Map();
  function fontName(style) {
    const stack = style.fontFamily;
    if (!measuredFonts.has(stack)) {
      const faces = stack.split(",").map((face) => face.trim().replace(/^["']|["']$/g, ""));
      const width = (family) => {
        canvas.font = "24px " + family;
        return canvas.measureText("MiWl123简历").width;
      };
      const selected = faces.find((face) =>
        ["monospace", "serif"].some(
          (fallback) => width(JSON.stringify(face) + ", " + fallback) !== width(fallback)
        )
      );
      measuredFonts.set(stack, selected ?? faces[0]);
    }
    return measuredFonts.get(stack);
  }
  const rootStyle = css(article);
  const headerElement = article.querySelector("header");
  const image = headerElement?.querySelector("img[data-resume-portrait]");
  const portrait = image?.getBoundingClientRect();
  const blocks = [];
  const listIds = new Map();
  const seenItems = new Set();
  let lastOwner, lastInlineParent, lastBottom;
  const nodes = document.createTreeWalker(article, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  while (nodes.nextNode()) {
    const node = nodes.currentNode;
    const element = node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
    let text;
    if (node.nodeType === Node.TEXT_NODE) {
      text = node.textContent.replace(/[ \t\r\n]+/g, " ");
    } else if (element.tagName === "BR") {
      text = "\n";
    } else if (
      element.tagName === "HR" ||
      (!element.childNodes.length && /^(P|LI)$/.test(element.tagName))
    ) {
      text = "";
    } else continue;
    if (text === " ") {
      const range = document.createRange();
      range.selectNodeContents(node);
      if (!range.getBoundingClientRect().width) continue;
    }
    if (!element.getClientRects().length || element.closest('[aria-hidden="true"]')) continue;
    // The item summary row places its date at the right-hand margin.
    const row = element.closest("[data-resume-item-heading]");
    const owner = row || element.closest("p,h1,h2,h3,h4,li,hr,blockquote,div,section,article");
    if (!owner) continue;
    const header = !!owner.closest("header");
    const li = element.closest("li");
    if (lastOwner !== owner) {
      if (text === " ") continue;
      const rect = owner.getBoundingClientRect();
      if (!header && portrait && (blocks.at(-1)?.header || !blocks.length)) {
        lastBottom = Math.max(lastBottom ?? 0, portrait.bottom);
      }
      const style = css(owner);
      const parent = owner.parentElement;
      const sectionHeading = owner.tagName === "H3" && parent.parentElement?.tagName === "SECTION";
      const rule = sectionHeading && parent.querySelector('[aria-hidden="true"]');
      let list = null;
      if (li) {
        const container = li.parentElement;
        if (!listIds.has(container)) listIds.set(container, listIds.size + 1);
        list = {
          id: listIds.get(container),
          ordered: container.tagName === "OL",
          circle: css(li).listStyleType === "circle",
          start: container.start ?? 1,
          marker: !seenItems.has(li),
          indent: Math.max(
            16,
            li.getBoundingClientRect().left -
              article.getBoundingClientRect().left -
              parseFloat(rootStyle.paddingLeft)
          ),
        };
        seenItems.add(li);
      }
      blocks.push({
        header,
        heading: sectionHeading,
        centered: style.textAlign === "center",
        fill: sectionHeading ? hex(css(parent).backgroundColor) : null,
        stripe:
          sectionHeading && parseFloat(css(parent).borderLeftWidth)
            ? hex(css(parent).borderLeftColor)
            : null,
        firstLine: parseFloat(style.textIndent) || 0,
        title: header && owner.tagName === "H2",
        list,
        before: Math.max(0, rect.top - (lastBottom ?? rect.top)),
        lineHeight: parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.4,
        shortRule: sectionHeading && parseFloat(style.borderBottomWidth) > 0,
        rule:
          owner.tagName === "HR"
            ? hex(style.borderTopColor)
            : sectionHeading && parseFloat(style.borderBottomWidth)
              ? hex(style.borderBottomColor)
              : sectionHeading && parseFloat(css(parent).borderBottomWidth)
                ? hex(css(parent).borderBottomColor)
                : null,
        leader: rule ? hex(css(rule).backgroundColor) : null,
        runs: [],
      });
      lastBottom = rect.bottom;
      lastOwner = owner;
      lastInlineParent = null;
    }
    const block = blocks.at(-1);
    const ancestors = [];
    for (let el = element; el && el !== owner.parentElement; el = el.parentElement)
      ancestors.push(el);
    const style = css(element);
    const span = ancestors.find(
      (el) =>
        el.parentElement &&
        (parseFloat(css(el).marginLeft) > 0 || parseFloat(css(el.parentElement).columnGap) > 0)
    );
    if (row?.children[1]?.contains(element) && !block.date) {
      text = "\t" + text;
      block.date = true;
    } else if (block.runs.length && span && lastInlineParent !== span) {
      text = "  " + text;
    }
    lastInlineParent = span;
    const field = element.closest("header [data-resume-field]");
    const background = ancestors.map((el) => hex(css(el).backgroundColor)).find(Boolean);
    block.runs.push({
      text,
      icon:
        field?.querySelector("svg") && !element.matches(".paper-separator")
          ? field.dataset.resumeField
          : undefined,
      iconLabel: field?.getAttribute("title"),
      font: fontName(style),
      size: parseFloat(style.fontSize),
      color: hex(style.color),
      background,
      bold: parseInt(style.fontWeight, 10) >= 500,
      italic: style.fontStyle === "italic",
      underline: ancestors.some((el) => css(el).textDecorationLine.includes("underline")),
      strike: ancestors.some((el) => css(el).textDecorationLine.includes("line-through")),
      vertical: element.closest("sup,sub")?.tagName,
      href: element.closest("a[href]")?.getAttribute("href"),
    });
  }
  return {
    font: fontName(rootStyle),
    size: parseFloat(rootStyle.fontSize),
    margins: ["Top", "Right", "Bottom", "Left"].map((side) =>
      parseFloat(rootStyle["padding" + side])
    ),
    portrait: portrait
      ? {
          width: portrait.width,
          height: portrait.height,
          left: css(headerElement).flexDirection === "row-reverse",
          gap: parseFloat(css(headerElement).columnGap) || 0,
        }
      : null,
    blocks,
  };
};
