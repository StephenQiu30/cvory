import { HttpException, Injectable } from '@nestjs/common';
import iconv from 'iconv-lite';
import { execFile } from 'node:child_process';
import { extname } from 'node:path';
import { extractPdfText, MAX_UPLOAD_BYTES, throwHttpError } from '../../common';
import { extractDocx } from './docx-reader';

const SUPPORTED_IMPORT_FORMATS = new Set(['doc', 'docx', 'md', 'txt', 'pdf']);
const LEGACY_DOC_MAGIC_HEX = 'd0cf11e0a1b11ae1';
const LEGACY_DOC_TIMEOUT_MS = 10000;
const MAX_EXTRACTED_CHARS = 100000;
// Reject unexpected ASCII control bytes in imported plain-text documents.
// eslint-disable-next-line no-control-regex
const BINARY_CONTROL_CHAR_PATTERN = /[\x00-\x08\x0b\x0e-\x1f]/;

export interface ExtractedResumeText {
  format: string;
  text: string;
  markdown?: string;
  avatar_url?: string;
}

function decodePlainText(data: Buffer): string {
  const prefix = data.subarray(0, 4).toString('hex');
  if (/^(fffe0000|0000feff)/.test(prefix)) {
    return iconv.decode(data, 'utf32');
  }
  if (/^(fffe|feff)/.test(prefix)) {
    return iconv.decode(data, 'utf16');
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(data);
  } catch {
    return new TextDecoder('gb18030', { fatal: true }).decode(data);
  }
}

function extractLegacyDoc(data: Buffer): Promise<string> {
  if (data.subarray(0, 8).toString('hex') !== LEGACY_DOC_MAGIC_HEX) {
    throwHttpError(422, '无法读取 Word');
  }
  const isMacOs = process.platform === 'darwin';
  const binary = isMacOs ? '/usr/bin/textutil' : 'antiword';
  const args = isMacOs
    ? [
        '-convert',
        'txt',
        '-format',
        'doc',
        '-encoding',
        'UTF-8',
        '-stdin',
        '-stdout',
      ]
    : ['-m', 'UTF-8.txt', '-w', '0', '-'];

  return new Promise<string>((resolve, reject) => {
    const child = execFile(
      binary,
      args,
      { timeout: LEGACY_DOC_TIMEOUT_MS },
      (error, stdout) => {
        if (error) {
          reject(error instanceof Error ? error : new Error(error.message));
          return;
        }
        resolve(stdout);
      }
    );
    if (!child.stdin) {
      reject(new Error('Missing child process stdin'));
      return;
    }
    child.stdin.on('error', (error: Error) => {
      reject(error);
    });
    child.stdin.end(data);
  });
}

/**
 * Extracts normalized plain text from uploaded DOC, DOCX, PDF, TXT, or Markdown resumes.
 */
export async function extractResumeText(
  filename: string,
  data: Buffer
): Promise<ExtractedResumeText> {
  const format = extname(filename).toLowerCase().slice(1);
  if (data.length > MAX_UPLOAD_BYTES) {
    throwHttpError(413, '文件超过 5 MiB');
  }
  if (!SUPPORTED_IMPORT_FORMATS.has(format)) {
    throwHttpError(415, '请选择 Word、TXT、Markdown 或 PDF 格式的简历。');
  }
  if (!data.length) {
    throwHttpError(422, '文件为空');
  }

  try {
    let rawText: string;
    let word: Pick<ExtractedResumeText, 'markdown' | 'avatar_url'> = {};
    if (format === 'pdf') {
      rawText = await extractPdfText(data);
    } else if (format === 'doc') {
      rawText = await extractLegacyDoc(data);
    } else if (format === 'docx') {
      ({ text: rawText, ...word } = await extractDocx(
        data,
        MAX_EXTRACTED_CHARS
      ));
    } else {
      rawText = decodePlainText(data);
    }

    const normalized = rawText
      .replace(/\r\n?|\f/g, '\n')
      .replace(/^\n+|\n+$/g, '');
    if (BINARY_CONTROL_CHAR_PATTERN.test(normalized)) {
      throwHttpError(422, '无法读取文本编码');
    }
    if (!normalized.trim()) {
      throwHttpError(
        422,
        format === 'pdf'
          ? 'PDF 没有可提取的文字，请先进行 OCR 识别。'
          : '未找到可导入的文字'
      );
    }
    if (Array.from(normalized).length > MAX_EXTRACTED_CHARS) {
      throwHttpError(413, '正文超过 10 万字');
    }
    return { format, text: normalized, ...word };
  } catch (error) {
    if (error instanceof HttpException) {
      throw error;
    }
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      throwHttpError(503, '此服务暂时无法读取旧版 Word');
    }
    throwHttpError(422, '无法读取简历，请检查文件格式、完整性或密码保护。');
  }
}

/**
 * NestJS service exposing resume text extraction for HTTP controllers.
 */
@Injectable()
export class ImportService {
  extract(filename: string, data: Buffer): Promise<ExtractedResumeText> {
    return extractResumeText(filename, data);
  }
}
