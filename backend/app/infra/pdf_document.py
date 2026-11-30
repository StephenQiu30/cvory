"""Shared access to PDFium, which permits one active caller per process."""

from collections.abc import Iterator
from contextlib import contextmanager
from threading import Lock

import pypdfium2 as pdfium

_PDFIUM_LOCK = Lock()


@contextmanager
def open_pdf(data: bytes) -> Iterator[pdfium.PdfDocument]:
    with _PDFIUM_LOCK, pdfium.PdfDocument(data) as document:
        yield document
