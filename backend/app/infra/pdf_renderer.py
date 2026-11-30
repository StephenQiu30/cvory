"""Shared Chromium print view for resume exports."""

import asyncio
import json
from typing import Any, Literal, Protocol

from fastapi import HTTPException
from playwright.async_api import Browser, Playwright, async_playwright

from app.core.config import Settings
from app.infra.docx_renderer import render_paper_docx


class PdfRenderer(Protocol):
    """Render a structured resume snapshot using the public print paper."""

    async def render_resume_pdf(self, *, payload: dict[str, Any]) -> bytes: ...
    async def render_resume_docx(self, *, payload: dict[str, Any]) -> bytes: ...
    async def close(self) -> None: ...


class PlaywrightPdfRenderer:
    """Reuses a single Chromium instance with bounded concurrency to render A4 PDFs."""

    def __init__(self, settings: Settings) -> None:
        self._frontend_internal_url = settings.frontend_internal_url.rstrip("/")
        self._semaphore = asyncio.Semaphore(settings.pdf_max_concurrency)
        self._lock = asyncio.Lock()
        self._playwright: Playwright | None = None
        self._browser: Browser | None = None

    async def _ensure_browser(self) -> Browser:
        if self._browser is not None and self._browser.is_connected():
            return self._browser
        async with self._lock:
            if self._browser is not None and self._browser.is_connected():
                return self._browser
            self._playwright = await async_playwright().start()
            self._browser = await self._playwright.chromium.launch(
                headless=True,
                args=["--no-sandbox", "--disable-dev-shm-usage"],
            )
            return self._browser

    async def render_resume_pdf(self, *, payload: dict[str, Any]) -> bytes:
        return await self._render(payload, "pdf")

    async def render_resume_docx(self, *, payload: dict[str, Any]) -> bytes:
        return await self._render(payload, "docx")

    async def _render(self, payload: dict[str, Any], file_format: Literal["pdf", "docx"]) -> bytes:
        async with self._semaphore:
            browser = await self._ensure_browser()
            context = await browser.new_context(
                viewport={"width": 794, "height": 1123},
                device_scale_factor=2,
            )
            try:
                page = await context.new_page()
                serialized = json.dumps(payload, ensure_ascii=False)
                await page.add_init_script(f"window.__CVORY_PRINT_PAYLOAD__ = {serialized};")
                async with asyncio.timeout(25):
                    await page.emulate_media(media="print")
                    response = await page.goto(
                        f"{self._frontend_internal_url}/print/render", wait_until="domcontentloaded"
                    )
                    if not response or not response.ok:
                        raise HTTPException(status_code=503, detail="打印页面暂时不可用")
                    paper = page.locator("[data-print-paper]")
                    await paper.locator("article").wait_for(state="visible")
                    readiness = await paper.evaluate("""async (paper) => {
                        await document.fonts.ready;
                        if (paper.dataset.expectsAvatar !== 'true') {
                            return paper.querySelector('article').innerText.trim()
                                ? 'ready' : 'empty';
                        }
                        const portrait = paper.querySelector('img[data-resume-portrait]');
                        if (!portrait) return 'missing-avatar';
                        try {
                            await portrait.decode();
                            return portrait.naturalWidth ? 'ready' : 'missing-avatar';
                        } catch {
                            return 'missing-avatar';
                        }
                    }""")
                    if readiness == "empty":
                        raise HTTPException(status_code=422, detail="请填写可见内容后再导出")
                    if readiness == "missing-avatar":
                        raise HTTPException(status_code=424, detail="头像加载失败，暂时无法导出")
                    if file_format == "docx":
                        return await render_paper_docx(paper, str(payload.get("title") or "简历"))
                    return await page.pdf(
                        format="A4",
                        print_background=True,
                        prefer_css_page_size=True,
                    )
            except TimeoutError as exc:
                raise HTTPException(status_code=503, detail="导出准备超时，请重试") from exc
            finally:
                await context.close()

    async def close(self) -> None:
        """Closes the shared Chromium browser and Playwright driver."""
        if self._browser is not None:
            await self._browser.close()
            self._browser = None
        if self._playwright is not None:
            await self._playwright.stop()
            self._playwright = None
