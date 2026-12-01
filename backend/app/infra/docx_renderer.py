"""Export the visible print page as editable Word paragraphs, lists, links and a portrait."""

import asyncio
import re
from io import BytesIO
from pathlib import Path
from typing import Any, cast

from docx import Document
from docx.document import Document as WordDocument
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_TAB_ALIGNMENT, WD_TAB_LEADER
from docx.opc.constants import RELATIONSHIP_TYPE as RT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Emu, Mm, Pt, RGBColor
from docx.styles.style import ParagraphStyle
from docx.table import _Cell
from docx.text.paragraph import Paragraph
from playwright.async_api import Locator

_READ_PAPER = Path(__file__).with_name("read_word_paper.js").read_text(encoding="utf-8")
_INVALID_XML = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\ud800-\udfff\ufffe\uffff]")


def _px(value: float) -> Pt:
    return Pt(value * 0.75)


def _word_element(tag: str, **attributes: str):
    element = OxmlElement(f"w:{tag}")
    for key, value in attributes.items():
        element.set(qn(f"w:{key}"), value)
    return element


def _write_run(paragraph: Paragraph, data: dict[str, Any], icons: dict[str, bytes]) -> None:
    text = _INVALID_XML.sub("", data["text"])
    run = paragraph.add_run()
    if icon := icons.get(data.get("icon", "")):
        if text.startswith("  "):
            run.add_text("  ")
            text = text[2:]
        picture = run.add_picture(BytesIO(icon), width=_px(data["size"]), height=_px(data["size"]))
        if label := data.get("iconLabel"):
            picture._inline.docPr.set("descr", label)
        run.add_text(" ")
    run.add_text(text)
    font = run.font
    font.name = data["font"]
    props = run._r.get_or_add_rPr()
    props.get_or_add_rFonts().set(qn("w:eastAsia"), data["font"])
    font.size = _px(data["size"])
    if data["color"]:
        font.color.rgb = RGBColor.from_string(data["color"])
    font.bold = data["bold"]
    font.italic = data["italic"]
    font.underline = data["underline"]
    font.strike = data["strike"]
    if data.get("vertical") == "SUP":
        font.superscript = True
    elif data.get("vertical") == "SUB":
        font.subscript = True
    if data.get("background"):
        props.append(_word_element("shd", val="clear", fill=data["background"]))
    href = data.get("href")
    if href and re.match(r"^(https?://|tel:|mailto:)", href, re.I):
        target = paragraph.part.relate_to(
            _INVALID_XML.sub("", href), RT.HYPERLINK, is_external=True
        )
        link = _word_element("hyperlink")
        link.set(qn("r:id"), target)
        link.append(run._r)
        paragraph._p.append(link)


def _apply_list(
    paragraph: Paragraph, data: dict[str, Any], document: WordDocument, numbers: dict[int, int]
) -> None:
    indent = _px(data["indent"])
    paragraph.paragraph_format.left_indent = indent
    if not data["marker"]:
        return
    if data["id"] not in numbers:
        # Start an independent sequence for each HTML list, including nested lists.
        style = "ListNumber" if data["ordered"] else "ListBullet"
        numbering = document.part.numbering_part.element
        abstract = numbering.xpath(f"w:abstractNum[w:lvl/w:pStyle/@w:val='{style}']")[0]
        num = numbering.add_num(int(abstract.get(qn("w:abstractNumId"))))
        num.add_lvlOverride(0).add_startOverride(int(data["start"]))
        numbers[data["id"]] = num.numId
    properties = paragraph._p.get_or_add_pPr().get_or_add_numPr()
    properties.get_or_add_ilvl().val = 0
    properties.get_or_add_numId().val = numbers[data["id"]]
    paragraph.paragraph_format.first_line_indent = -_px(14)
    paragraph.paragraph_format.tab_stops.add_tab_stop(indent)


def _portrait_header(
    document: WordDocument, photo: dict[str, Any], image: bytes, width: int
) -> _Cell:
    table = document.add_table(rows=1, cols=2)
    table.autofit = False
    preferred_width = table._tbl.tblPr.xpath("w:tblW")[0]
    preferred_width.set(qn("w:type"), "dxa")
    preferred_width.set(qn("w:w"), str(Emu(width).twips))
    margins = _word_element("tblCellMar")
    for edge in ("top", "bottom", "left", "right"):
        margins.append(_word_element(edge, w="0", type="dxa"))
    table._tbl.tblPr.insert_element_before(margins, "w:tblLook")
    index = 0 if photo["left"] else 1
    picture_width = _px(photo["width"] + photo["gap"])
    cells = table.rows[0].cells
    for i, column in enumerate(table.columns):
        column.width = cells[i].width = Emu(picture_width if i == index else width - picture_width)
    paragraph = cells[index].paragraphs[0]
    paragraph.alignment = WD_ALIGN_PARAGRAPH.LEFT if photo["left"] else WD_ALIGN_PARAGRAPH.RIGHT
    shape = paragraph.add_run().add_picture(
        BytesIO(image), width=_px(photo["width"]), height=_px(photo["height"])
    )
    shape._inline.docPr.set("descr", "个人头像")
    return cells[1 - index]


def _build_docx(
    snapshot: dict[str, Any], title: str, photo: bytes | None, icons: dict[str, bytes]
) -> bytes:
    document = Document()
    document.core_properties.title = _INVALID_XML.sub("", title)[:255]
    document.core_properties.language = "zh-CN"
    language = document.styles.element.xpath("w:docDefaults/w:rPrDefault/w:rPr/w:lang")[0]
    theme_language = document.settings.element.xpath("w:themeFontLang")[0]
    for element in (language, theme_language):
        element.set(qn("w:val"), "zh-CN")
        element.set(qn("w:eastAsia"), "zh-CN")
    document.core_properties.author = ""
    document.core_properties.comments = ""
    section = document.sections[0]
    section.page_width, section.page_height = Mm(210), Mm(297)
    top, right, bottom, left = map(_px, snapshot["margins"])
    section.top_margin, section.right_margin = top, right
    section.bottom_margin, section.left_margin = bottom, left
    width = section.page_width - left - right

    normal = cast(ParagraphStyle, document.styles["Normal"])
    normal.font.name = snapshot["font"]
    normal.font.size = _px(snapshot["size"])
    normal.element.get_or_add_rPr().get_or_add_rFonts().set(qn("w:eastAsia"), snapshot["font"])
    normal.paragraph_format.space_after = Pt(0)
    heading = cast(ParagraphStyle, document.styles["Heading 1"])
    for block in snapshot["blocks"]:
        if block["heading"] and block["runs"]:
            # Word's built-in Heading 1 sets theme fonts. Replace its character
            # properties so newly typed heading text uses the selected template too.
            face = block["runs"][0]
            existing = heading.element.rPr
            if existing is not None:
                heading.element.remove(existing)
            heading.font.name = face["font"]
            heading.font.bold = face["bold"]
            heading.font.size = _px(face["size"])
            if face["color"]:
                heading.font.color.rgb = RGBColor.from_string(face["color"])
            fonts = heading.element.get_or_add_rPr().get_or_add_rFonts()
            fonts.set(qn("w:eastAsia"), face["font"])
            break
    header = _portrait_header(document, snapshot["portrait"], photo, width) if photo else None
    first_header = True
    numbers: dict[int, int] = {}
    for block in snapshot["blocks"]:
        if block["header"] and header is not None:
            paragraph = header.paragraphs[0] if first_header else header.add_paragraph()
            first_header = False
        else:
            paragraph = document.add_paragraph()
        if block["heading"]:
            paragraph.style = "Heading 1"
        # The browser resolves the exact line height, first-page margin and spacing.
        layout = paragraph.paragraph_format
        layout.space_before = _px(block["before"])
        layout.space_after = Pt(0)
        layout.line_spacing = _px(block["lineHeight"])
        if block["title"] or block["heading"]:
            layout.keep_with_next = True
        if block["rule"]:
            border = _word_element("pBdr")
            border.append(_word_element("bottom", val="single", sz="4", color=block["rule"]))
            paragraph._p.get_or_add_pPr().append(border)
        if block["list"]:
            _apply_list(paragraph, block["list"], document, numbers)
        if block.get("date") or block["leader"]:
            leader = WD_TAB_LEADER.LINES if block["leader"] else WD_TAB_LEADER.SPACES
            layout.tab_stops.add_tab_stop(Emu(width), WD_TAB_ALIGNMENT.RIGHT, leader)
        for data in block["runs"]:
            _write_run(paragraph, data, icons)
        if block["leader"]:
            rule = paragraph.add_run("\t")
            rule.font.color.rgb = RGBColor.from_string(block["leader"])
    output = BytesIO()
    document.save(output)
    return output.getvalue()


async def render_paper_docx(paper: Locator, title: str) -> bytes:
    """Keep text editable and embed the visible portrait and field icons from the print page."""
    snapshot = await paper.evaluate(_READ_PAPER)
    photo = None
    if snapshot["portrait"]:
        photo = await paper.locator("img[data-resume-portrait]").screenshot(type="png")
    icons: dict[str, bytes] = {}
    for block in snapshot["blocks"]:
        for run in block["runs"]:
            kind = run.get("icon")
            if kind and kind not in icons:
                svg = paper.locator(f'article header [data-resume-field="{kind}"] > svg').first
                icons[kind] = await svg.screenshot(type="png")
    return await asyncio.to_thread(_build_docx, snapshot, title, photo, icons)
