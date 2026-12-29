import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  HeadingLevel,
  ImageRun,
  type IRunOptions,
  LeaderType,
  LevelFormat,
  LineRuleType,
  Packer,
  Paragraph,
  Tab,
  Table,
  TableBorders,
  TableCell,
  TableLayoutType,
  TableRow,
  TabStopType,
  TextRun,
  WidthType,
} from 'docx';
import JSZip from 'jszip';
import type { Locator } from 'playwright';
import { readWordPaper } from './read-word-paper.browser';
import type { WordBlock, WordListInfo, WordTextRun } from './word-paper.types';

const A4_WIDTH_TWIPS = 11906;
const A4_HEIGHT_TWIPS = 16838;
const TWIPS_PER_PIXEL = 15;
const HALF_POINTS_PER_PIXEL = 1.5;
const SHORT_RULE_INDENT_RATIO = 0.36;
// A CJK bullet can occupy a full em. Leave room before the continuation tab.
const LIST_HANGING_EM = 1.1;
// Strip XML-invalid ASCII control characters and non-characters before writing DOCX runs.
// eslint-disable-next-line no-control-regex
const CONTROL_CHAR_PATTERN = /[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g;
const SAFE_LINK_PATTERN = /^(https?:\/\/|mailto:|tel:)/i;

function pxToTwips(pixels: number): number {
  return Math.round(pixels * TWIPS_PER_PIXEL);
}

function buildFontSpec(name: string): {
  ascii: string;
  eastAsia: string;
  hAnsi: string;
  cs: string;
} {
  return { ascii: name, eastAsia: name, hAnsi: name, cs: name };
}

function buildTextRuns(
  run: WordTextRun,
  icons: Map<string, Buffer>
): Array<ImageRun | TextRun | ExternalHyperlink> {
  const parts: Array<ImageRun | TextRun> = [];
  const iconName = run.icon;
  const iconBuffer = iconName ? icons.get(iconName) : undefined;
  // The browser records the space between flex items on the next text run.
  // In Word it must precede that field's icon, outside its hyperlink.
  const font = {
    font: buildFontSpec(run.font),
    size: Math.round(run.size * HALF_POINTS_PER_PIXEL),
  };
  const gap = iconBuffer ? (/^ +/.exec(run.text)?.[0] ?? '') : '';
  const before = gap ? [new TextRun({ ...font, text: gap })] : [];
  if (iconName && iconBuffer) {
    parts.push(
      new ImageRun({
        type: 'png',
        data: iconBuffer,
        transformation: { width: run.size, height: run.size },
        altText: {
          name: iconName,
          title: iconName,
          description: run.iconLabel ?? iconName,
        },
      })
    );
  }
  const cleanText = `${iconBuffer ? ' ' : ''}${run.text.slice(gap.length).replace(CONTROL_CHAR_PATTERN, '')}`;
  for (const [index, line] of cleanText.split('\n').entries()) {
    const runOptions: IRunOptions = {
      children: line
        .split(/(\t)/)
        .map((part) => (part === '\t' ? new Tab() : part)),
      break: index ? 1 : undefined,
      ...font,
      bold: run.bold,
      italics: run.italic,
      underline: run.underline ? {} : undefined,
      strike: run.strike,
      superScript: run.vertical === 'SUP',
      subScript: run.vertical === 'SUB',
      color: run.color ?? undefined,
      shading: run.background ? { fill: run.background } : undefined,
    };
    parts.push(new TextRun(runOptions));
  }
  if (run.href && SAFE_LINK_PATTERN.test(run.href)) {
    return [
      ...before,
      new ExternalHyperlink({ children: parts, link: run.href }),
    ];
  }
  return [...before, ...parts];
}

/**
 * Converts a rendered A4 print paper into an editable Word (.docx) document.
 */
export async function buildDocxFromPaper(
  paper: Locator,
  title: string
): Promise<Buffer> {
  const doc = await paper.evaluate(readWordPaper);
  const [top = 0, right = 0, bottom = 0, left = 0] = doc.margins.map(pxToTwips);
  const contentWidth = A4_WIDTH_TWIPS - left - right;
  const sectionWidth = pxToTwips(doc.sectionColumn?.width ?? 0);
  const bodyWidth = contentWidth - sectionWidth;
  const headerRule = doc.doubleHeaderRule
    ? { style: BorderStyle.DOUBLE, size: 5, color: doc.doubleHeaderRule }
    : null;
  const lastHeader = doc.blocks.findLast((block) => block.header);
  const icons = new Map<string, Buffer>();
  const lists = new Map<number, WordListInfo>();

  for (const block of doc.blocks) {
    if (block.list) {
      lists.set(block.list.id, block.list);
    }
    for (const run of block.runs) {
      if (run.icon && !icons.has(run.icon)) {
        const iconScreenshot = await paper
          .locator(`article header [data-resume-field="${run.icon}"] > svg`)
          .first()
          .screenshot();
        icons.set(run.icon, iconScreenshot);
      }
    }
  }

  const createParagraph = (block: WordBlock): Paragraph => {
    const children = block.runs.flatMap<TextRun | ImageRun | ExternalHyperlink>(
      (run) => buildTextRuns(run, icons)
    );
    if (block.leader) {
      children.push(
        new TextRun({ children: [new Tab()], color: block.leader })
      );
    }

    let border;
    if (block === lastHeader && !doc.portrait && headerRule) {
      border = { bottom: { ...headerRule, space: 5 } };
    } else if (block.rule) {
      border = {
        bottom: {
          style: BorderStyle.SINGLE,
          size: 7,
          color: block.rule,
          space: 2,
        },
      };
    } else if (block.stripe) {
      border = {
        left: {
          style: BorderStyle.SINGLE,
          size: 24,
          color: block.stripe,
          space: 5,
        },
      };
    }

    let indent;
    if (block.shortRule) {
      const sideIndent = Math.round(contentWidth * SHORT_RULE_INDENT_RATIO);
      indent = { left: sideIndent, right: sideIndent };
    } else if (block.list) {
      indent = {
        left: pxToTwips(block.list.indent),
        hanging: block.list.marker
          ? pxToTwips(Math.min(block.list.indent, doc.size * LIST_HANGING_EM))
          : 0,
      };
    } else if (block.firstLine > 0 || block.leftIndent) {
      indent = {
        left: block.leftIndent ? pxToTwips(block.leftIndent) : undefined,
        firstLine: block.firstLine ? pxToTwips(block.firstLine) : undefined,
      };
    }

    return new Paragraph({
      children,
      alignment: block.centered ? AlignmentType.CENTER : undefined,
      shading: block.fill ? { fill: block.fill } : undefined,
      heading: block.heading ? HeadingLevel.HEADING_1 : undefined,
      keepNext: block.title || (block.heading && !sectionWidth),
      spacing: {
        before: pxToTwips(block.before),
        after: 0,
        line: pxToTwips(block.lineHeight),
        lineRule: LineRuleType.EXACT,
      },
      border,
      numbering: block.list?.marker
        ? { reference: String(block.list.id), level: 0 }
        : undefined,
      indent,
      tabStops:
        block.date || block.leader
          ? [
              {
                type: block.titleOffset ? TabStopType.LEFT : TabStopType.RIGHT,
                position: block.titleOffset
                  ? pxToTwips(block.titleOffset)
                  : bodyWidth,
                leader: block.leader ? LeaderType.UNDERSCORE : LeaderType.NONE,
              },
            ]
          : undefined,
    });
  };

  const children: Array<Table | Paragraph> = [];
  const portrait = doc.portrait;
  if (portrait) {
    const portraitBuffer = await paper
      .locator('img[data-resume-portrait]')
      .screenshot();
    const imageParagraph = new Paragraph({
      alignment: portrait.left ? AlignmentType.LEFT : AlignmentType.RIGHT,
      children: [
        new ImageRun({
          type: 'png',
          data: portraitBuffer,
          transformation: { width: portrait.width, height: portrait.height },
        }),
      ],
    });
    const portraitColumnWidth = pxToTwips(portrait.width + portrait.gap);
    const makeCell = (width: number, cellChildren: Paragraph[]): TableCell =>
      new TableCell({
        width: { size: width, type: WidthType.DXA },
        children: cellChildren,
      });
    const cells = [
      makeCell(portraitColumnWidth, [imageParagraph]),
      makeCell(
        contentWidth - portraitColumnWidth,
        doc.blocks.filter((block) => block.header).map(createParagraph)
      ),
    ];
    children.push(
      new Table({
        borders: headerRule
          ? { ...TableBorders.NONE, bottom: headerRule }
          : TableBorders.NONE,
        width: { size: contentWidth, type: WidthType.DXA },
        columnWidths: portrait.left
          ? [portraitColumnWidth, contentWidth - portraitColumnWidth]
          : [contentWidth - portraitColumnWidth, portraitColumnWidth],
        margins: { left: 0, right: 0, top: 0, bottom: 0 },
        rows: [
          new TableRow({
            children: portrait.left ? cells : [...cells].reverse(),
          }),
        ],
      })
    );
  }

  // Keep side headings editable. Each row can flow across pages, including
  // long sections with lists. Column widths come from the actual A4 layout.
  const sections: Array<{ heading: WordBlock; body: Paragraph[] }> = [];
  for (const block of doc.blocks) {
    if (portrait && block.header) continue;
    if (sectionWidth && block.heading) {
      sections.push({ heading: block, body: [] });
    } else {
      (sections.at(-1)?.body ?? children).push(createParagraph(block));
    }
  }
  if (sections.length && doc.sectionColumn) {
    const rule = doc.sectionColumn.rule;
    const borders = { ...TableBorders.NONE };
    if (rule) {
      borders.top = borders.insideHorizontal = {
        style: BorderStyle.SINGLE,
        size: 5,
        color: rule,
      };
    }
    const gap = pxToTwips(doc.size * 0.7);
    children.push(
      new Table({
        layout: TableLayoutType.FIXED,
        width: { size: contentWidth, type: WidthType.DXA },
        columnWidths: [sectionWidth, bodyWidth],
        borders,
        margins: { top: gap, bottom: gap, left: 0, right: 0 },
        rows: sections.map(
          ({ heading, body }) =>
            new TableRow({
              children: [
                new TableCell({
                  width: { size: sectionWidth, type: WidthType.DXA },
                  margins: { right: gap },
                  children: [createParagraph({ ...heading, before: 0 })],
                }),
                new TableCell({
                  width: { size: bodyWidth, type: WidthType.DXA },
                  children: body,
                }),
              ],
            })
        ),
      })
    );
  }

  const headingRun = doc.blocks.find((block) => block.heading)?.runs[0];
  const docxBuffer = await Packer.toBuffer(
    new Document({
      title,
      creator: 'CVory',
      lastModifiedBy: 'CVory',
      styles: {
        default: {
          document: {
            run: {
              language: { value: 'zh-CN', eastAsia: 'zh-CN' },
              font: buildFontSpec(doc.font),
              size: Math.round(doc.size * HALF_POINTS_PER_PIXEL),
            },
          },
          heading1: {
            run: {
              font: buildFontSpec(headingRun?.font ?? doc.font),
              size: Math.round(
                (headingRun?.size ?? doc.size) * HALF_POINTS_PER_PIXEL
              ),
              bold: headingRun?.bold,
              color: headingRun?.color ?? undefined,
            },
          },
        },
      },
      numbering: {
        config: [...lists.values()].map((list) => ({
          reference: String(list.id),
          levels: [
            {
              level: 0,
              start: list.start,
              format: list.ordered ? LevelFormat.DECIMAL : LevelFormat.BULLET,
              text: list.ordered
                ? '%1.'
                : list.circle
                  ? '◦'
                  : list.square
                    ? '▪'
                    : '•',
              alignment: AlignmentType.LEFT,
            },
          ],
        })),
      },
      sections: [
        {
          properties: {
            page: {
              size: { width: A4_WIDTH_TWIPS, height: A4_HEIGHT_TWIPS },
              margin: { top, right, bottom, left },
            },
          },
          children,
        },
      ],
    })
  );

  // docx exposes run language but omits core and theme language options.
  const archive = await JSZip.loadAsync(docxBuffer);
  const languagePatches: ReadonlyArray<[string, string, string]> = [
    [
      'docProps/core.xml',
      '</cp:coreProperties>',
      '<dc:language>zh-CN</dc:language>',
    ],
    [
      'word/settings.xml',
      '</w:settings>',
      '<w:themeFontLang w:val="zh-CN" w:eastAsia="zh-CN"/>',
    ],
  ];
  for (const [entryPath, closingTag, insertion] of languagePatches) {
    const entry = archive.file(entryPath);
    if (entry) {
      const xml = await entry.async('string');
      archive.file(
        entryPath,
        xml.replace(closingTag, `${insertion}${closingTag}`)
      );
    }
  }
  return archive.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
