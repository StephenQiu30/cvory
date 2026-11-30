"""Extract editable text from the resume formats accepted by the importer."""

import codecs
import shutil
import subprocess
import sys
from contextlib import closing
from io import BytesIO
from pathlib import Path
from typing import cast, get_args
from zipfile import ZipFile

import pypdfium2 as pdfium
import pypdfium2.raw as pdfium_raw
from docx import Document
from docx.opc.part import XmlPart
from docx.oxml.ns import qn
from docx.oxml.xmlchemy import BaseOxmlElement
from fastapi import HTTPException

from app.infra.pdf_document import open_pdf
from app.schemas.api_schemas import ResumeImportFormat, ResumeImportResponse

MAX_FILE_BYTES = 5 * 1024 * 1024
MAX_TEXT_LENGTH = 100_000
_OLE_SIGNATURE = bytes.fromhex("D0CF11E0A1B11AE1")


def _too_much_text() -> HTTPException:
    return HTTPException(413, "正文超过 10 万字，请缩短简历后重试。")


def _plain_text(data: bytes) -> str:
    if data.startswith((codecs.BOM_UTF32_BE, codecs.BOM_UTF32_LE)):
        encodings = ("utf-32",)
    elif data.startswith((codecs.BOM_UTF16_BE, codecs.BOM_UTF16_LE)):
        encodings = ("utf-16",)
    else:
        encodings = ("utf-8-sig", "gb18030")
    for encoding in encodings:
        try:
            text = data.decode(encoding)
        except UnicodeDecodeError:
            continue
        if all(char in "\r\n\t\f" or ord(char) >= 32 for char in text):
            return text
    raise HTTPException(422, "无法读取文本编码，请将 TXT 或 Markdown 另存为 UTF-8 后导入。")


def _word_text(root: BaseOxmlElement) -> str:
    # Word stores paragraphs inside table cells, hyperlinks and text boxes in reading order.
    parts: list[str] = []
    tags = {qn("w:p"): "\n", qn("w:tab"): "\t", qn("w:br"): "\n", qn("w:cr"): "\n"}
    text_tag = qn("w:t")
    for node in root.iter():
        if node.tag == text_tag:
            parts.append(node.text or "")
        elif node.tag in tags:
            parts.append(tags[node.tag])
    return "".join(parts).strip()


def _docx_text(data: bytes) -> str:
    with ZipFile(BytesIO(data)) as archive:
        files = archive.infolist()
        if len(files) > 1024 or sum(item.file_size for item in files) > 32 * 1024 * 1024:
            raise HTTPException(413, "Word 文件解压后过大，请压缩图片或另存为 TXT 后导入。")
    document = Document(BytesIO(data))
    body = document.element.body

    def referenced_text(tag: str) -> list[str]:
        identifiers = dict.fromkeys(ref.get(qn("r:id")) for ref in body.xpath(f".//w:{tag}"))
        return [
            _word_text(cast(XmlPart, document.part.related_parts[identifier]).element)
            for identifier in identifiers
        ]

    parts = [
        *referenced_text("headerReference"),
        _word_text(body),
        *referenced_text("footerReference"),
    ]
    return "\n\n".join(part for part in parts if part)


def _doc_text(data: bytes) -> str:
    if not data.startswith(_OLE_SIGNATURE):
        raise ValueError("Not a binary Word document")
    if program := shutil.which("antiword"):
        command = [program, "-m", "UTF-8.txt", "-w", "0", "-"]
    elif sys.platform == "darwin":
        command = [
            "/usr/bin/textutil",
            "-convert",
            "txt",
            "-format",
            "doc",
            "-encoding",
            "UTF-8",
            "-stdin",
            "-stdout",
        ]
    else:
        raise HTTPException(503, "此服务暂时无法读取旧版 Word，请另存为 .docx 后导入。")
    result = subprocess.run(command, input=data, capture_output=True, timeout=10, check=True)
    return result.stdout.decode("utf-8-sig")


def _pdf_text(data: bytes) -> str:
    pages: list[str] = []
    examined = 0
    with open_pdf(data) as document:
        if len(document) > 200:
            raise HTTPException(413, "PDF 超过 200 页，请只保留简历页后导入。")
        for index in range(len(document)):
            with closing(document[index]) as page, closing(page.get_textpage()) as text_page:
                examined += text_page.count_chars()
                if examined > MAX_TEXT_LENGTH:
                    raise _too_much_text()
                pages.append(text_page.get_text_bounded())
    return "\n\n".join(pages)


def extract_resume_text(filename: str, data: bytes) -> ResumeImportResponse:
    if len(data) > MAX_FILE_BYTES:
        raise HTTPException(413, "文件超过 5 MiB，请缩小后再导入。")
    suffix = Path(filename).suffix.lower().removeprefix(".")
    if suffix not in get_args(ResumeImportFormat):
        raise HTTPException(415, "请选择 Word、TXT、Markdown 或 PDF 格式的简历。")
    if not data:
        raise HTTPException(422, "文件为空，请选择包含简历正文的文件。")
    try:
        if suffix == "docx":
            text = _docx_text(data)
        elif suffix == "doc":
            text = _doc_text(data)
        elif suffix == "pdf":
            text = _pdf_text(data)
        else:
            text = _plain_text(data)
    except HTTPException:
        raise
    except pdfium.PdfiumError as error:
        if error.err_code in (pdfium_raw.FPDF_ERR_PASSWORD, pdfium_raw.FPDF_ERR_SECURITY):
            raise HTTPException(422, "PDF 受密码保护，请解锁后重新导入。") from error
        raise HTTPException(422, "无法读取 PDF，请检查文件或重新导出后重试。") from error
    except Exception as error:
        # Third-party Word readers report malformed or protected documents in various forms.
        raise HTTPException(422, "无法读取简历，请检查文件格式、完整性或密码保护。") from error

    text = text.replace("\r\n", "\n").replace("\r", "\n").replace("\f", "\n").strip("\n")
    if not text.strip():
        if suffix == "pdf":
            raise HTTPException(422, "PDF 没有可提取的文字，请使用文字版 PDF 或先进行 OCR 识别。")
        raise HTTPException(422, "未找到可导入的文字，请选择包含简历正文的文件。")
    if len(text) > MAX_TEXT_LENGTH:
        raise _too_much_text()
    return ResumeImportResponse(format=cast(ResumeImportFormat, suffix), text=text)
