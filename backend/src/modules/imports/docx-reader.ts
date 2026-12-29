import JSZip, { type JSZipObject } from 'jszip';
import { Readable } from 'node:stream';
import { SaxesParser } from 'saxes';
import sharp from 'sharp';
import {
  type ApiSchemas,
  MAX_UPLOAD_BYTES,
  throwHttpError,
} from '../../common';

const MAX_DOCX_ENTRIES = 1024;
const MAX_DOCX_UNCOMPRESSED_BYTES = 32 * 1024 * 1024;
const EMU_PER_PIXEL = 9525;

function getUncompressedSize(entry: JSZipObject): number {
  if (entry.dir) {
    return 0;
  }
  const internal = entry as unknown as {
    _data?: { uncompressedSize?: number };
  };
  return internal._data?.uncompressedSize ?? 0;
}

// Resolve relationships only inside their owning Word part. No URLs are fetched.
function relationshipIndex() {
  const parser = new SaxesParser();
  const links = new Map<string, string>();
  const images = new Map<string, string>();
  parser.on('opentag', ({ name, attributes }) => {
    if (name !== 'Relationship') return;
    const {
      Id: id,
      Target: target,
      Type: type,
      TargetMode: targetMode,
    } = attributes;
    if (!id || !target || !type) return;
    if (
      type.endsWith('/hyperlink') &&
      targetMode === 'External' &&
      /^(?:https?:\/\/|mailto:|tel:)[^\s"<>()[\]]{1,290}$/i.test(target)
    )
      links.set(id, target);
    if (
      type.endsWith('/image') &&
      targetMode !== 'External' &&
      /^media\/[^/\\]+\.(png|jpe?g|webp)$/i.test(target)
    )
      images.set(id, `word/${target}`);
  });
  return { parser, links, images };
}

async function portraitDataUrl(bytes: Buffer) {
  try {
    const source = sharp(bytes, { limitInputPixels: 40_000_000 });
    const { format, width, height } = await source.metadata();
    if (
      !['jpeg', 'png', 'webp'].includes(format) ||
      width < 48 ||
      height < 60 ||
      height < width ||
      height > width * 2
    )
      return;
    const image = await source
      .rotate()
      .resize(320, 320, { fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#fff' })
      .jpeg({ quality: 78 })
      .toBuffer();
    const url = `data:image/jpeg;base64,${image.toString('base64')}`;
    return url.length <= 131072 ? url : undefined;
  } catch {
    // A damaged optional photo must not discard otherwise readable experience.
    return undefined;
  }
}

export async function extractDocx(
  data: Buffer,
  maxChars: number
): Promise<Omit<ApiSchemas['ResumeImportResponse'], 'format'>> {
  const zip = await JSZip.loadAsync(data);
  const entries = Object.values(zip.files);
  const declaredSize = entries.reduce(
    (sum, entry) => sum + getUncompressedSize(entry),
    0
  );
  if (
    entries.length > MAX_DOCX_ENTRIES ||
    declaredSize > MAX_DOCX_UNCOMPRESSED_BYTES
  ) {
    throwHttpError(413, 'Word 文件解压后过大');
  }

  let remainingBytes = MAX_DOCX_UNCOMPRESSED_BYTES;

  async function* read(file: JSZipObject) {
    for await (const piece of new Readable().wrap(file.nodeStream())) {
      const chunk = Buffer.from(piece as Uint8Array);
      remainingBytes -= chunk.length;
      if (remainingBytes < 0) throwHttpError(413, 'Word 文件解压后过大');
      yield chunk;
    }
  }

  async function parseXml(path: string, parser: SaxesParser) {
    const file = zip.file(path);
    if (!file) throwHttpError(422, '无法读取 Word 文件');
    const decoder = new TextDecoder('utf-8', { fatal: true });
    for await (const chunk of read(file))
      parser.write(decoder.decode(chunk, { stream: true }));
    parser.write(decoder.decode()).close();
  }

  const portraits = new Set<string>();
  async function readXmlPart(entryPath: string) {
    const rel = relationshipIndex();
    const path = `${entryPath.replace('word/', 'word/_rels/')}.rels`;
    if (zip.file(path)) await parseXml(path, rel.parser);
    const parser = new SaxesParser();
    let portraitSize = false;
    let link: { url: string; start: number } | undefined;
    let text = '';
    let insideTextTag = false;
    let nextCell = false;
    let headingCell = false;
    let insideRun = false;
    let bold = false;
    let boldStart = -1;
    let cursor = 0;
    let marked = '';

    // Record consecutive bold runs once, even when XML entities split the text event.
    function closeBold() {
      if (boldStart < 0) return;
      const value = text.slice(boldStart);
      if (value.trim() && !/[*\r\n]/.test(value)) {
        marked += `${text.slice(cursor, boldStart)}**${value}**`;
        cursor = text.length;
      }
      boldStart = -1;
    }

    parser.on('opentag', (tag) => {
      if (tag.name === 'w:hyperlink') {
        const url = rel.links.get(tag.attributes['r:id']);
        if (url) {
          closeBold();
          link = { url, start: text.length };
        }
      }
      // Only consider portrait-sized drawings near the top of the document or a header.
      if (
        tag.name === 'wp:extent' &&
        text.length < 220 &&
        !entryPath.includes('/footer')
      ) {
        const width = Number(tag.attributes.cx) / EMU_PER_PIXEL;
        const height = Number(tag.attributes.cy) / EMU_PER_PIXEL;
        portraitSize =
          width >= 44 &&
          width <= 220 &&
          height >= width * 1.05 &&
          height <= width * 1.85;
      }
      if (tag.name === 'a:blip' && portraitSize) {
        const path = rel.images.get(tag.attributes['r:embed']);
        if (path) portraits.add(path);
      }
      if (tag.name === 'w:r') insideRun = true;
      if (insideRun && tag.name === 'w:b') {
        bold = !['0', 'false', 'off'].includes(String(tag.attributes['w:val']));
      }
      if (['w:p', 'w:tab', 'w:br', 'w:cr'].includes(tag.name)) closeBold();
      if (tag.name === 'w:t') {
        insideTextTag = true;
      }
      if (tag.name === 'w:tr') nextCell = false;
      if (tag.name === 'w:tc') headingCell = false;
      if (tag.name === 'w:pStyle' && tag.attributes['w:val'] === 'Heading1')
        headingCell = true;
      if (tag.name === 'w:p') {
        // Keep adjacent table cells together so a job and its dates stay on one line.
        text += nextCell ? '\t' : '\n';
        nextCell = false;
      }
      if (tag.name === 'w:br' || tag.name === 'w:cr') {
        text += '\n';
      }
      if (tag.name === 'w:numId' && tag.attributes['w:val'] !== '0') {
        text += '• ';
      }
      if (tag.name === 'w:tab') {
        text += '\t';
      }
    });
    parser.on('text', (value) => {
      if (insideTextTag) {
        if (bold && !link && boldStart < 0) boldStart = text.length;
        if (!bold || link) closeBold();
        text += value;
      }
    });
    parser.on('closetag', (tag) => {
      if (tag.name === 'w:drawing') portraitSize = false;
      if (tag.name === 'w:hyperlink' && link) {
        const label = text.slice(link.start);
        if (
          label.trim() &&
          !/[\r\n[\]]/.test(label) &&
          label.trim() !== link.url &&
          marked.length < maxChars
        ) {
          marked += `${text.slice(cursor, link.start)}[${label}](${link.url})`;
          cursor = text.length;
        }
        link = undefined;
      }
      if (tag.name === 'w:r') {
        insideRun = false;
        bold = false;
      }
      // A side heading starts a section. Its first entry belongs on a new line.
      if (tag.name === 'w:tc') nextCell = !headingCell;
      if (tag.name === 'w:tr') nextCell = false;
      if (tag.name === 'w:t') {
        insideTextTag = false;
      }
    });

    await parseXml(entryPath, parser);
    closeBold();
    return {
      text: text.trim(),
      markdown: (marked + text.slice(cursor)).trim(),
    };
  }

  async function readPortrait() {
    if (portraits.size !== 1) return;
    const file = zip.file([...portraits][0]);
    if (!file || getUncompressedSize(file) > MAX_UPLOAD_BYTES) return;
    const buffers: Buffer[] = [];
    let size = 0;
    for await (const chunk of read(file)) {
      size += chunk.length;
      if (size > MAX_UPLOAD_BYTES) return;
      buffers.push(chunk);
    }
    return portraitDataUrl(Buffer.concat(buffers));
  }

  const listPartPaths = (prefix: string): string[] =>
    zip
      .file(new RegExp(`^word/${prefix}[0-9]*\\.xml$`))
      .map((entry) => entry.name);

  const orderedPaths = [
    ...listPartPaths('header'),
    'word/document.xml',
    ...listPartPaths('footer'),
  ];
  const segments: Array<{ text: string; markdown: string }> = [];
  for (const partPath of orderedPaths) {
    segments.push(await readXmlPart(partPath));
  }
  const combine = (key: 'text' | 'markdown') =>
    segments
      .map((part) => part[key])
      .filter(Boolean)
      .join('\n\n');
  const text = combine('text');
  const markdown = combine('markdown');
  const avatar = await readPortrait();
  return {
    text,
    ...(markdown !== text && markdown.length <= maxChars && { markdown }),
    ...(avatar && { avatar_url: avatar }),
  };
}
