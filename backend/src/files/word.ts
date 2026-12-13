import JSZip from "jszip";
import type { Locator } from "playwright";
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  ImageRun,
  ExternalHyperlink,
  TableBorders,
  Table,
  TableCell,
  TableRow,
  WidthType,
  BorderStyle,
  HeadingLevel,
  LevelFormat,
  TabStopType,
  LeaderType,
  AlignmentType,
  LineRuleType,
  Tab,
} from "docx";
const reader = require("./read_word_paper.js") as (element: Element) => Paper;
type Run = {
  text: string;
  icon?: string;
  iconLabel?: string;
  font: string;
  size: number;
  color?: string;
  background?: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  vertical?: string;
  href?: string;
};
type List = {
  id: number;
  ordered: boolean;
  circle: boolean;
  start: number;
  marker: boolean;
  indent: number;
};
type Block = {
  runs: Run[];
  header: boolean;
  title: boolean;
  heading: boolean;
  before: number;
  lineHeight: number;
  rule?: string;
  shortRule?: boolean;
  centered: boolean;
  fill?: string;
  stripe?: string;
  firstLine: number;
  leader?: string;
  date?: boolean;
  list?: List;
};
type Paper = {
  blocks: Block[];
  font: string;
  size: number;
  margins: number[];
  portrait?: { left: boolean; width: number; height: number; gap: number };
};
const twips = (px: number) => Math.round(px * 15);
const font = (name: string) => ({ ascii: name, eastAsia: name, hAnsi: name, cs: name });
function runs(r: Run, icons: Map<string, Buffer>) {
  const parts: (ImageRun | TextRun)[] = [];
  const image = r.icon && icons.get(r.icon);
  if (image)
    parts.push(
      new ImageRun({
        type: "png",
        data: image,
        transformation: { width: r.size, height: r.size },
        altText: { name: r.icon!, title: r.icon!, description: r.iconLabel || r.icon! },
      })
    );
  const text = (image ? " " : "") + r.text.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, "");
  for (const [i, line] of text.split("\n").entries()) {
    parts.push(
      new TextRun({
        children: line.split(/(\t)/).map((v) => (v === "\t" ? new Tab() : v)),
        break: i ? 1 : undefined,
        font: font(r.font),
        size: Math.round(r.size * 1.5),
        bold: r.bold,
        italics: r.italic,
        underline: r.underline ? {} : undefined,
        strike: r.strike,
        superScript: r.vertical === "SUP",
        subScript: r.vertical === "SUB",
        color: r.color || undefined,
        shading: r.background ? { fill: r.background } : undefined,
      })
    );
  }
  return r.href && /^(https?:\/\/|mailto:|tel:)/i.test(r.href)
    ? [new ExternalHyperlink({ children: parts, link: r.href })]
    : parts;
}
export async function word(paper: Locator, title: string) {
  const doc = (await paper.evaluate(reader)) as Paper;
  const [top, right, bottom, left] = doc.margins.map(twips);
  const width = 11906 - left - right;
  const icons = new Map<string, Buffer>(),
    lists = new Map<number, List>();
  for (const block of doc.blocks) {
    if (block.list) lists.set(block.list.id, block.list);
    for (const { icon } of block.runs)
      if (icon && !icons.has(icon))
        icons.set(
          icon,
          await paper
            .locator('article header [data-resume-field="' + icon + '"] > svg')
            .first()
            .screenshot()
        );
  }
  function paragraph(b: Block) {
    const children = b.runs.flatMap<TextRun | ImageRun | ExternalHyperlink>((r) => runs(r, icons));
    if (b.leader) children.push(new TextRun({ children: [new Tab()], color: b.leader }));
    return new Paragraph({
      children,
      alignment: b.centered ? AlignmentType.CENTER : undefined,
      shading: b.fill ? { fill: b.fill } : undefined,
      heading: b.heading ? HeadingLevel.HEADING_1 : undefined,
      keepNext: b.title || b.heading,
      spacing: {
        before: twips(b.before),
        after: 0,
        line: twips(b.lineHeight),
        lineRule: LineRuleType.EXACT,
      },
      border: b.rule
        ? { bottom: { style: BorderStyle.SINGLE, size: 7, color: b.rule, space: 2 } }
        : b.stripe
          ? { left: { style: BorderStyle.SINGLE, size: 24, color: b.stripe, space: 5 } }
          : undefined,
      numbering: b.list?.marker ? { reference: String(b.list.id), level: 0 } : undefined,
      indent: b.shortRule
        ? { left: Math.round(width * 0.36), right: Math.round(width * 0.36) }
        : b.list
          ? { left: twips(b.list.indent), hanging: b.list.marker ? 210 : 0 }
          : b.firstLine > 0
            ? { firstLine: twips(b.firstLine) }
            : undefined,
      tabStops:
        b.date || b.leader
          ? [
              {
                type: TabStopType.RIGHT,
                position: width,
                leader: b.leader ? LeaderType.UNDERSCORE : LeaderType.NONE,
              },
            ]
          : undefined,
    });
  }
  const children: (Table | Paragraph)[] = [],
    photo = doc.portrait;
  if (photo) {
    const data = await paper.locator("img[data-resume-portrait]").screenshot();
    const image = new Paragraph({
      alignment: photo.left ? AlignmentType.LEFT : AlignmentType.RIGHT,
      children: [
        new ImageRun({
          type: "png",
          data,
          transformation: { width: photo.width, height: photo.height },
        }),
      ],
    });
    const size = twips(photo.width + photo.gap);
    const cell = (w: number, children: Paragraph[]) =>
      new TableCell({ width: { size: w, type: WidthType.DXA }, children });
    const cells = [
      cell(size, [image]),
      cell(width - size, doc.blocks.filter((b) => b.header).map(paragraph)),
    ];
    children.push(
      new Table({
        borders: TableBorders.NONE,
        width: { size: width, type: WidthType.DXA },
        columnWidths: photo.left ? [size, width - size] : [width - size, size],
        margins: { left: 0, right: 0, top: 0, bottom: 0 },
        rows: [new TableRow({ children: photo.left ? cells : cells.reverse() })],
      })
    );
  }
  children.push(...doc.blocks.filter((b) => !photo || !b.header).map(paragraph));
  const face = doc.blocks.find((b) => b.heading)?.runs[0];
  const result = await Packer.toBuffer(
    new Document({
      title,
      creator: "CVory",
      lastModifiedBy: "CVory",
      styles: {
        default: {
          document: {
            run: {
              language: { value: "zh-CN", eastAsia: "zh-CN" },
              font: font(doc.font),
              size: Math.round(doc.size * 1.5),
            },
          },
          heading1: {
            run: {
              font: font(face?.font || doc.font),
              size: Math.round((face?.size || doc.size) * 1.5),
              bold: face?.bold,
              color: face?.color || undefined,
            },
          },
        },
      },
      numbering: {
        config: [...lists.values()].map((l) => ({
          reference: String(l.id),
          levels: [
            {
              level: 0,
              start: l.start,
              format: l.ordered ? LevelFormat.DECIMAL : LevelFormat.BULLET,
              text: l.ordered ? "%1." : l.circle ? "◦" : "•",
              alignment: AlignmentType.LEFT,
            },
          ],
        })),
      },
      sections: [
        {
          properties: {
            page: { size: { width: 11906, height: 16838 }, margin: { top, right, bottom, left } },
          },
          children,
        },
      ],
    })
  );

  // docx exposes run language but omits core and theme language options.
  const archive = await JSZip.loadAsync(result);
  for (const [file, end, tag] of [
    ["docProps/core.xml", "</cp:coreProperties>", "<dc:language>zh-CN</dc:language>"],
    ["word/settings.xml", "</w:settings>", '<w:themeFontLang w:val="zh-CN" w:eastAsia="zh-CN"/>'],
  ]) {
    const xml = await archive.file(file)!.async("string");
    archive.file(file, xml.replace(end, tag + end));
  }
  return archive.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
