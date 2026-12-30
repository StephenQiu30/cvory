import { RenderMetrics } from './render-metrics.service';
import {
  HttpException,
  Injectable,
  type OnModuleDestroy,
} from '@nestjs/common';
import pLimit from 'p-limit';
import { chromium, type Browser } from 'playwright';
import {
  filterVisibleSnapshot,
  rasterizePdfToPng,
  type ResumeSnapshot,
  throwHttpError,
} from '../../common';
import { parsePositiveIntEnv, readEnv } from '../../config';
import { AvatarsService } from '../uploads';
import { PrismaService, requireFeature } from '../../core';
import type { ExportFormat, RenderedArtifact } from './exports.constants';
import { buildDocxFromPaper } from './utils/word-export.util';

const DEFAULT_FRONTEND_INTERNAL_URL = 'http://127.0.0.1:3000';
const DEFAULT_PDF_MAX_CONCURRENCY = 2;
const MAX_PDF_CONCURRENCY = 8;
const MAX_PENDING_RENDER_JOBS = 8;
const BROWSER_LAUNCH_TIMEOUT_MS = 10000;
const RENDER_TIMEOUT_MS = 25000;
const A4_VIEWPORT_WIDTH = 794;
const A4_VIEWPORT_HEIGHT = 1123;

/**
 * Manages a shared Chromium instance with bounded concurrency to export
 * resume snapshots as PDF, PNG (or ZIP of PNGs), or editable DOCX files.
 */
@Injectable()
export class RenderService implements OnModuleDestroy {
  private browserPromise?: Promise<Browser>;
  private readonly concurrency = parsePositiveIntEnv(
    'PDF_MAX_CONCURRENCY',
    DEFAULT_PDF_MAX_CONCURRENCY,
    MAX_PDF_CONCURRENCY
  );
  private readonly concurrencyLimit = pLimit(this.concurrency);
  private readonly printPageUrl = new URL(
    '/print/render',
    readEnv('FRONTEND_INTERNAL_URL', DEFAULT_FRONTEND_INTERNAL_URL)
  );

  constructor(
    private readonly metrics: RenderMetrics,
    private readonly avatarsService: AvatarsService,
    private readonly prisma: PrismaService
  ) {}

  get queue(): { running: number; queued: number } {
    // p-limit starts jobs on a microtask. Reserve free slots before counting waiters.
    const total =
      this.concurrencyLimit.activeCount + this.concurrencyLimit.pendingCount;
    const running = Math.min(total, this.concurrency);
    return { running, queued: total - running };
  }

  async checkBrowser(): Promise<void> {
    const browser = await this.launchBrowser();
    if (!browser.isConnected()) throw new Error('Browser unavailable');
  }

  async checkPrintPage(): Promise<void> {
    const response = await fetch(this.printPageUrl, {
      method: 'HEAD',
      signal: AbortSignal.timeout(3000),
      redirect: 'error',
    });
    if (!response.ok) {
      throw new Error('Print page unavailable');
    }
  }

  async onModuleDestroy(): Promise<void> {
    const browser = await this.browserPromise;
    await browser?.close();
  }

  async render(
    snapshot: ResumeSnapshot,
    format: ExportFormat
  ): Promise<RenderedArtifact> {
    const started = performance.now();
    await requireFeature(this.prisma, 'exports');
    const queue = this.queue;
    let status = 200;
    try {
      if (queue.queued >= MAX_PENDING_RENDER_JOBS) {
        throwHttpError(503, '导出繁忙，请稍后再试');
      }
      return await this.renderFile(snapshot, format);
    } catch (error) {
      status = error instanceof HttpException ? error.getStatus() : 500;
      throw error;
    } finally {
      this.metrics.record(format, status, performance.now() - started, queue);
    }
  }

  private async renderFile(
    snapshot: ResumeSnapshot,
    format: ExportFormat
  ): Promise<RenderedArtifact> {
    return this.concurrencyLimit(async () => {
      const payload = filterVisibleSnapshot(snapshot);
      const basics = payload.content.basics;
      if (basics) {
        basics.avatar_url = await this.avatarsService.resolveForPrint(
          basics.avatar_url
        );
      }

      const browser = await this.launchBrowser().catch(() =>
        throwHttpError(503, '打印服务暂不可用')
      );
      const context = await browser.newContext({
        viewport: { width: A4_VIEWPORT_WIDTH, height: A4_VIEWPORT_HEIGHT },
        deviceScaleFactor: 2,
        serviceWorkers: 'block',
      });
      const timer = setTimeout(() => {
        void context.close().catch(() => undefined);
      }, RENDER_TIMEOUT_MS);

      try {
        const page = await context.newPage();
        await page.route('**/*', (route) => {
          const isSameOrigin =
            new URL(route.request().url()).origin === this.printPageUrl.origin;
          if (isSameOrigin) {
            return route.continue();
          }
          return route.abort();
        });
        await page.addInitScript((value) => {
          Object.assign(window, { __CVORY_PRINT_PAYLOAD__: value });
        }, payload);
        await page.emulateMedia({ media: 'print' });

        const response = await page.goto(this.printPageUrl.href, {
          waitUntil: 'domcontentloaded',
        });
        if (!response?.ok()) {
          throwHttpError(503, '打印页面暂时不可用');
        }

        const paper = page.locator('[data-print-paper]');
        await paper.locator('article').waitFor({ state: 'visible' });

        const readyState = await paper.evaluate(async (element) => {
          await document.fonts.ready;
          if (
            element instanceof HTMLElement &&
            element.dataset.expectsAvatar === 'true'
          ) {
            const portrait = element.querySelector<HTMLImageElement>(
              'img[data-resume-portrait]'
            );
            try {
              await portrait?.decode();
            } catch {
              return 'missing';
            }
            return portrait?.naturalWidth ? 'ready' : 'missing';
          }
          const article = element.querySelector('article');
          return article?.innerText.trim() ? 'ready' : 'empty';
        });

        if (readyState === 'empty') {
          throwHttpError(422, '请填写可见内容后再导出');
        }
        if (readyState === 'missing') {
          throwHttpError(424, '头像加载失败，暂时无法导出');
        }

        if (format === 'docx') {
          const docxBuffer = await buildDocxFromPaper(paper, payload.title);
          return { ext: 'docx', data: docxBuffer };
        }

        const pdfBuffer = await page.pdf({
          format: 'A4',
          printBackground: true,
          preferCSSPageSize: true,
        });
        if (format === 'png') {
          return await rasterizePdfToPng(pdfBuffer);
        }
        return { ext: 'pdf', data: pdfBuffer };
      } catch (error) {
        if (error instanceof HttpException) {
          throw error;
        }
        throwHttpError(503, '打印失败或超时，请重试');
      } finally {
        clearTimeout(timer);
        await context.close();
      }
    });
  }

  private launchBrowser(): Promise<Browser> {
    this.browserPromise ??= chromium
      .launch({ timeout: BROWSER_LAUNCH_TIMEOUT_MS })
      .then((browser) => {
        browser.on('disconnected', () => {
          this.browserPromise = undefined;
        });
        return browser;
      })
      .catch((error: unknown) => {
        this.browserPromise = undefined;
        throw error;
      });
    return this.browserPromise;
  }
}
