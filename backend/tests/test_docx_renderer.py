from io import BytesIO
from zipfile import ZipFile

import pytest
from docx import Document
from docx.oxml.ns import qn
from PIL import Image
from playwright.async_api import async_playwright

from app.infra.docx_renderer import render_paper_docx


@pytest.mark.parametrize("visible_portrait", [True, False])
async def test_editable_word_uses_rendered_paper(visible_portrait: bool) -> None:
    portrait = (
        '<img data-resume-portrait width="32" height="32" style="border-radius:100%" '
        "src=\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' "
        "width='64' height='48'%3E%3Crect width='64' height='48' "
        "fill='red'/%3E%3C/svg%3E\">"
        if visible_portrait
        else ""
    )
    html = f"""
    <main data-print-paper><article style="width:650px;padding:24px;font:16px/1.5 serif">
      <header style="display:flex;flex-direction:row-reverse;gap:12px">
        <div style="flex:1"><h2>林安</h2><p>上海</p><p><span data-resume-field="website">
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16">
            <circle cx="8" cy="8" r="6" fill="blue"/></svg>
          <a href="https://example.org">example.org</a></span></p></div>{portrait}
      </header>
      <section><div style="border-bottom:1px solid #123456">
        <h3 style="color:#123456">工作经历</h3>
      </div><div><div><div data-resume-item-heading style="display:flex">
        <div><span>示例公司</span><span style="margin-left:8px">开发</span></div>
        <span>2024 – 至今</span>
      </div><div class="resume-richtext">
        <ol start="4"><li><p><strong>交付</strong><em>体验</em></p>
        <ul><li><p><a href="https://example.org/cv">项目链接</a></p></li></ul></li>
        <li><p><mark style="background-color:#acffed"><u
        style="color:#1f4d3a">复盘</u></mark></p></li></ol>
        <ol><li>重新编号</li></ol>
      </div></div></div></section>
    </article></main>"""
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch()
        try:
            page = await browser.new_page(device_scale_factor=2)
            await page.set_content(html)
            output = await render_paper_docx(page.locator("[data-print-paper]"), "中文简历")
        finally:
            await browser.close()
    document = Document(BytesIO(output))
    assert document.core_properties.title == "中文简历"
    assert document.core_properties.language == "zh-CN"
    language = document.styles.element.xpath("w:docDefaults/w:rPrDefault/w:rPr/w:lang")[0]
    assert language.get(qn("w:eastAsia")) == "zh-CN"
    theme_language = document.settings.element.xpath("w:themeFontLang")[0]
    assert theme_language.get(qn("w:eastAsia")) == "zh-CN"
    page_size = document.sections[0]
    assert page_size.page_width is not None and round(page_size.page_width.mm) == 210
    assert page_size.page_height is not None and round(page_size.page_height.mm) == 297
    paragraphs = {p.text: p for p in document.paragraphs}
    assert "示例公司  开发\t2024 – 至今" in paragraphs
    heading = paragraphs["工作经历"].style
    assert heading and heading.name == "Heading 1"
    fonts = heading.element.xpath("w:rPr/w:rFonts")[0]
    assert fonts.get(qn("w:eastAsia")) and not fonts.get(qn("w:asciiTheme"))
    assert str(paragraphs["工作经历"].runs[0].font.color.rgb) == "123456"
    assert paragraphs["交付体验"].runs[0].bold
    assert paragraphs["交付体验"].runs[1].italic
    assert paragraphs["复盘"].runs[0].underline
    assert str(paragraphs["复盘"].runs[0].font.color.rgb) == "1F4D3A"
    assert paragraphs["复盘"]._p.xpath(".//w:shd")[0].get(qn("w:fill")) == "acffed"
    link = paragraphs["项目链接"].hyperlinks[0]
    assert link.url == "https://example.org/cv"
    numbering = document.part.numbering_part.element

    def list_start(text: str) -> tuple[int, int]:
        num_id = int(paragraphs[text]._p.xpath(".//w:numId")[0].get(qn("w:val")))
        num = numbering.xpath(f"w:num[@w:numId='{num_id}']")[0]
        return num_id, int(num.xpath(".//w:startOverride")[0].get(qn("w:val")))

    assert list_start("交付体验") == list_start("复盘")
    assert list_start("交付体验")[1] == 4
    assert list_start("重新编号")[1] == 1
    assert list_start("项目链接")[0] != list_start("交付体验")[0]
    assert len(document.element.xpath(".//w:drawing")) == 1 + int(visible_portrait)
    assert document.element.xpath(
        ".//w:hyperlink[.//w:t[contains(.,'example.org')]]//w:drawing"
    )
    if visible_portrait:
        table = document.tables[0]
        table_width = table._tbl.tblPr.xpath("w:tblW")[0]
        assert table_width.get(qn("w:type")) == "dxa"
        assert int(table_width.get(qn("w:w"))) > 9000
        assert table.rows[0].cells[1].paragraphs[0].text == "林安"
        with ZipFile(BytesIO(output)) as package:
            media = next(n for n in package.namelist() if n.startswith("word/media/"))
            image = Image.open(BytesIO(package.read(media))).convert("RGB")
            assert image.size == (64, 64)
            assert image.getpixel((0, 0)) == (255, 255, 255)
            assert image.getpixel((32, 32)) == (255, 0, 0)
    else:
        assert "林安" in paragraphs
        assert not document.tables
