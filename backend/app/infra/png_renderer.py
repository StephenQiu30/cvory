"""Rasterize the same paginated A4 PDF that a user downloads."""

from contextlib import closing
from io import BytesIO
from threading import Lock
from typing import Literal
from zipfile import ZipFile

import pypdfium2 as pdfium

_SCALE = 2
_DPI = _SCALE * 72
# PDFium forbids concurrent calls, even when the workers open separate documents.
_PDFIUM_LOCK = Lock()


def _page_png(document: pdfium.PdfDocument, index: int) -> bytes:
    with (
        closing(document[index]) as page,
        closing(page.render(scale=_SCALE)) as bitmap,
        bitmap.to_pil() as image,
        BytesIO() as buffer,
    ):
        image.save(buffer, format="PNG", dpi=(_DPI, _DPI))
        return buffer.getvalue()


def render_png_pages(pdf_bytes: bytes) -> tuple[bytes, Literal["png", "zip"]]:
    with _PDFIUM_LOCK, pdfium.PdfDocument(pdf_bytes) as document:
        count = len(document)
        if count < 1:
            raise ValueError("导出文件没有可显示的页面")
        if count == 1:
            return _page_png(document, 0), "png"

        digits = max(2, len(str(count)))
        with BytesIO() as buffer:
            with ZipFile(buffer, "w") as archive:
                for index in range(count):
                    name = f"page-{index + 1:0{digits}d}.png"
                    archive.writestr(name, _page_png(document, index))
            return buffer.getvalue(), "zip"
