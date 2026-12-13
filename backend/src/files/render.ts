import { Injectable, HttpException } from "@nestjs/common";
import { chromium, type Browser } from "playwright";
import limit from "p-limit";
import { fail, integer } from "../core";
import { visible, type Snapshot } from "../contract";
import { Avatars } from "./avatars";
import { word } from "./word";
import { pngPages } from "./pdf";

export const media = {
  pdf: "application/pdf",
  png: "image/png",
  zip: "application/zip",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};
export type Format = "pdf" | "png" | "docx";
@Injectable()
export class Renderer {
  private browser?: Promise<Browser>;
  private readonly run = limit(integer("PDF_MAX_CONCURRENCY", 2, 8));
  private readonly frontend = new URL(
    "/print/render",
    process.env.FRONTEND_INTERNAL_URL || "http://127.0.0.1:3000"
  );
  constructor(private avatars: Avatars) {}
  private launch() {
    if (!this.browser)
      this.browser = chromium
        .launch({ timeout: 10000 })
        .then((browser) => {
          browser.on("disconnected", () => (this.browser = undefined));
          return browser;
        })
        .catch((e) => {
          this.browser = undefined;
          throw e;
        });
    return this.browser;
  }
  async onModuleDestroy() {
    await (await this.browser)?.close();
  }
  async render(snapshot: Snapshot, format: Format) {
    if (this.run.pendingCount >= 8) fail(503, "导出繁忙，请稍后再试");
    return this.run(async () => {
      const payload = visible(snapshot);
      const b = payload.content.basics!;
      b.avatar_url = await this.avatars.forPrint(b.avatar_url);
      const browser = await this.launch().catch(() => fail(503, "打印服务暂不可用"));
      const context = await browser.newContext({
        viewport: { width: 794, height: 1123 },
        deviceScaleFactor: 2,
        serviceWorkers: "block",
      });
      const timer = setTimeout(() => void context.close().catch(() => {}), 25000);
      try {
        const page = await context.newPage();
        await page.route("**/*", (route) =>
          new URL(route.request().url()).origin === this.frontend.origin
            ? route.continue()
            : route.abort()
        );
        await page.addInitScript(
          (value) => Object.assign(window, { __CVORY_PRINT_PAYLOAD__: value }),
          payload
        );
        await page.emulateMedia({ media: "print" });
        const response = await page.goto(this.frontend.href, { waitUntil: "domcontentloaded" });
        if (!response?.ok()) fail(503, "打印页面暂时不可用");
        const paper = page.locator("[data-print-paper]");
        await paper.locator("article").waitFor({ state: "visible" });
        const ready = await paper.evaluate(async (el) => {
          await document.fonts.ready;
          if (el.dataset.expectsAvatar === "true") {
            const img = el.querySelector<HTMLImageElement>("img[data-resume-portrait]");
            try {
              await img?.decode();
            } catch {
              return "missing";
            }
            return img?.naturalWidth ? "ready" : "missing";
          }
          return el.querySelector("article")?.innerText.trim() ? "ready" : "empty";
        });
        if (ready === "empty") fail(422, "请填写可见内容后再导出");
        if (ready === "missing") fail(424, "头像加载失败，暂时无法导出");
        if (format === "docx") return { ext: format, data: await word(paper, payload.title) };
        const data = await page.pdf({
          format: "A4",
          printBackground: true,
          preferCSSPageSize: true,
        });
        return format === "png" ? await pngPages(data) : { ext: format, data };
      } catch (err) {
        if (err instanceof HttpException) throw err;
        fail(503, "打印失败或超时，请重试");
      } finally {
        clearTimeout(timer);
        await context.close();
      }
    });
  }
}
