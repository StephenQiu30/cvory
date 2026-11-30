"""Exercise real Word/PDF content and text decoding at the file importer boundary."""

import io
import shutil
import sys
from pathlib import Path

import pytest
from docx import Document
from fastapi import HTTPException
from PIL import Image

from app.infra.resume_import import MAX_FILE_BYTES, extract_resume_text

FIXTURES = Path(__file__).parent / "fixtures"


def test_extract_word_tables_and_header_in_order() -> None:
    document = Document()
    document.sections[0].header.paragraphs[0].text = "林杉"
    document.add_paragraph("工作经历")
    table = document.add_table(rows=1, cols=2)
    table.cell(0, 0).text = "前端工程师"
    table.cell(0, 1).text = "2020—2024"
    document.add_paragraph("教育经历")
    document.sections[0].footer.paragraphs[0].text = "作品集地址"
    stream = io.BytesIO()
    document.save(stream)
    text = extract_resume_text("求职简历.DOCX", stream.getvalue()).text
    assert text.split() == ["林杉", "工作经历", "前端工程师", "2020—2024", "教育经历", "作品集地址"]


@pytest.mark.skipif(
    sys.platform != "darwin" and not shutil.which("antiword"), reason="needs antiword"
)
def test_extract_legacy_word_chinese() -> None:
    doc = extract_resume_text("legacy.doc", (FIXTURES / "legacy-resume.doc").read_bytes())
    assert (
        doc.format == "doc" and "lin@example.org" in doc.text and "软件开发与交互设计" in doc.text
    )


def test_extract_pdf_multiple_pages() -> None:
    result = extract_resume_text("cv.PDF", (FIXTURES / "text-resume.pdf").read_bytes())
    assert result.format == "pdf" and result.text.split() == ["Lin", "Shan", "Software", "Engineer"]


@pytest.mark.parametrize("encoding", ["utf-8-sig", "utf-16", "gb18030"])
def test_decode_text_and_keep_markdown(encoding: str) -> None:
    result = extract_resume_text("岗位.MD", "# 林杉\r\n\r\n- 研发工程师".encode(encoding))
    assert result.format == "md" and result.text == "# 林杉\n\n- 研发工程师"


@pytest.mark.parametrize(
    ("filename", "data", "status"),
    [
        ("备份.json", b"{}", 415),
        ("扫描件.png", b"image", 415),
        ("空稿.txt", b"", 422),
        ("空稿.md", b"  \n  ", 422),
        ("损坏.doc", b"plain text", 422),
        ("损坏.docx", b"plain text", 422),
        ("损坏.pdf", b"plain text", 422),
        ("二进制.txt", b"text\0binary", 422),
        ("长稿.txt", b"a" * 100_001, 413),
        ("大文件.pdf", b"a" * (MAX_FILE_BYTES + 1), 413),
    ],
)
def test_reject_unsupported_or_unreadable_files(filename: str, data: bytes, status: int) -> None:
    with pytest.raises(HTTPException) as exc:
        extract_resume_text(filename, data)
    assert exc.value.status_code == status


def test_scanned_pdf_prompts_for_a_text_layer() -> None:
    stream = io.BytesIO()
    with Image.new("RGB", (8, 8), color="white") as image:
        image.save(stream, format="PDF")
    with pytest.raises(HTTPException, match="OCR") as exc:
        extract_resume_text("扫描版.pdf", stream.getvalue())
    assert exc.value.status_code == 422
