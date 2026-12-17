"""Reading uploaded files and writing Word documents."""

from __future__ import annotations

import io
import re
from datetime import date

from . import config
from .errors import FriendlyError

# --------------------------------------------------------------------------- #
# Simple formatting -> blocks (mirrors web/lib/markdown.js)
# --------------------------------------------------------------------------- #

_HEADING = re.compile(r"^(#{1,4})\s+(.*)$")
_CHECK = re.compile(r"^\s*[-*]\s+\[( |x|X)\]\s+(.*)$")
_BULLET = re.compile(r"^\s*[-*•]\s+(.*)$")
_NUMBER = re.compile(r"^\s*(\d+)[.)]\s+(.*)$")
_QUOTE = re.compile(r"^\s*>\s?(.*)$")
_INLINE = re.compile(r"(\*\*[^*]+\*\*|\*[^*\s][^*]*\*)")


def parse_blocks(text: str) -> list[dict]:
    """Turn the simple formatting used by Chalkwise into a list of blocks:
    heading(level), paragraph, bullets, numbers, checks, quote."""
    blocks: list[dict] = []
    paragraph: list[str] = []

    def flush_paragraph():
        if paragraph:
            blocks.append({"type": "paragraph", "text": " ".join(paragraph)})
            paragraph.clear()

    def add_item(kind: str, value: str):
        flush_paragraph()
        if blocks and blocks[-1]["type"] == kind:
            blocks[-1]["items"].append(value)
        else:
            blocks.append({"type": kind, "items": [value]})

    for raw in (text or "").replace("\r\n", "\n").split("\n"):
        line = raw.rstrip()
        if not line.strip():
            flush_paragraph()
            continue
        if m := _HEADING.match(line.strip()):
            flush_paragraph()
            blocks.append(
                {
                    "type": "heading",
                    "level": len(m.group(1)),
                    "text": m.group(2).strip(),
                }
            )
        elif m := _CHECK.match(line):
            add_item("checks", m.group(2).strip())
        elif m := _BULLET.match(line):
            add_item("bullets", m.group(1).strip())
        elif m := _NUMBER.match(line):
            add_item("numbers", m.group(2).strip())
        elif m := _QUOTE.match(line):
            add_item("quote", m.group(1).strip())
        else:
            paragraph.append(line.strip())
    flush_paragraph()
    return blocks


def inline_runs(text: str) -> list[tuple[str, bool, bool]]:
    """Split text into (text, bold, italic) runs."""
    runs = []
    for part in _INLINE.split(text or ""):
        if not part:
            continue
        if part.startswith("**") and part.endswith("**") and len(part) > 4:
            runs.append((part[2:-2], True, False))
        elif part.startswith("*") and part.endswith("*") and len(part) > 2:
            runs.append((part[1:-1], False, True))
        else:
            runs.append((part, False, False))
    return runs


def plain_text(text: str) -> str:
    return "".join(run[0] for run in inline_runs(text))


# --------------------------------------------------------------------------- #
# Reading uploads
# --------------------------------------------------------------------------- #


def _tidy(text: str) -> str:
    text = text.replace("\x00", "")
    text = re.sub(r"[ \t]+\n", "\n", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def extract_text(filename: str, data: bytes) -> dict:
    name = (filename or "").lower()
    if len(data) > config.max_upload_bytes():
        raise FriendlyError(
            f"That file is too large. Please use a file under {config.max_upload_bytes() // (1024 * 1024)} MB, "
            "or copy and paste the text instead.",
            413,
            "file_too_large",
        )
    if not data:
        raise FriendlyError(
            "That file looks empty. Please choose another file.", 400, "empty_file"
        )

    warnings = []
    if name.endswith(".pdf"):
        text = _read_pdf(data, warnings)
        warnings.append("Verify table order against the PDF.")
    elif name.endswith(".docx"):
        text = _read_docx(data)
        if " | " in text:
            warnings.append("Tables were flattened. Verify columns and missing cells.")
    elif name.endswith(".txt") or name.endswith(".md"):
        text = data.decode("utf-8", errors="replace")
    elif name.endswith(".doc"):
        raise FriendlyError(
            "Older Word files (.doc) can't be read. In Word, choose File → Save As → Word Document (.docx), "
            "then upload that file.",
            400,
            "old_doc",
        )
    else:
        raise FriendlyError(
            "Please upload a PDF (.pdf) or Word (.docx) file.", 400, "unsupported_file"
        )

    text = _tidy(text)
    if len(text) < 20:
        raise FriendlyError(
            "We couldn't find any text in that file. If it is a scanned page, please copy and paste "
            "the text instead.",
            400,
            "no_text",
        )
    truncated = len(text) > config.MAX_EXTRACTED_CHARS
    return {
        "warnings": warnings,
        "text": text[: config.MAX_EXTRACTED_CHARS],
        "truncated": truncated,
        "characters": len(text),
    }


def _read_pdf(data: bytes, warnings) -> str:
    from pypdf import PdfReader
    from pypdf.errors import PdfReadError

    try:
        reader = PdfReader(io.BytesIO(data))
        if reader.is_encrypted:
            try:
                reader.decrypt("")
            except Exception as exc:
                raise FriendlyError(
                    "That PDF is password-protected. Please remove the password or paste the text instead.",
                    400,
                    "pdf_locked",
                ) from exc
        pages = []
        for page in reader.pages[: config.MAX_PDF_PAGES]:
            try:
                text = page.extract_text() or ""
            except Exception:
                text = ""
            if not text.strip():
                warnings.append(
                    f"Page {len(pages) + 1} unreadable. Paste the missing text."
                )
            pages.append(text)
        if len(reader.pages) > len(pages):
            warnings.append("Page limit reached. Add remaining pages separately.")
        return "\n\n".join(pages)
    except FriendlyError:
        raise
    except (PdfReadError, ValueError, KeyError, TypeError) as exc:
        raise FriendlyError(
            "We couldn't open that PDF. Please try another copy or paste the text instead.",
            400,
            "pdf_error",
        ) from exc


def _read_docx(data: bytes) -> str:
    from docx import Document

    try:
        document = Document(io.BytesIO(data))
    except Exception as exc:
        raise FriendlyError(
            "We couldn't open that Word file. Please try another copy or paste the text instead.",
            400,
            "docx_error",
        ) from exc
    parts = [p.text for p in document.paragraphs]
    for table in document.tables:
        for row in table.rows:
            cells = [cell.text.strip() for cell in row.cells]
            parts.append(" | ".join(c for c in cells if c))
    return "\n".join(parts)


# --------------------------------------------------------------------------- #
# Writing Word files
# --------------------------------------------------------------------------- #

NAVY = (0x1B, 0x2A, 0x4A)
NAVY_HEX = "1B2A4A"
SOFT_HEX = "EEF1F6"


def _set_cell_shading(cell, hex_fill: str) -> None:
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn

    tc_pr = cell._tc.get_or_add_tcPr()
    shading = OxmlElement("w:shd")
    shading.set(qn("w:val"), "clear")
    shading.set(qn("w:color"), "auto")
    shading.set(qn("w:fill"), hex_fill)
    tc_pr.append(shading)


def _add_runs(paragraph, text: str, size=None, color=None, force_bold=False):
    from docx.shared import Pt, RGBColor

    for chunk, bold, italic in inline_runs(text):
        run = paragraph.add_run(chunk)
        run.bold = bold or force_bold
        run.italic = italic
        if size:
            run.font.size = Pt(size)
        if color:
            run.font.color.rgb = RGBColor(*color)


def _add_text_section(document, content: str) -> None:
    from docx.shared import Pt, RGBColor

    for block in parse_blocks(content):
        kind = block["type"]
        if kind == "heading":
            level = 2 if block["level"] <= 2 else 3
            heading = document.add_heading(level=level)
            _add_runs(heading, block["text"], color=NAVY)
        elif kind == "paragraph":
            _add_runs(document.add_paragraph(), block["text"])
        elif kind == "bullets":
            for item in block["items"]:
                _add_runs(document.add_paragraph(style="List Bullet"), item)
        elif kind == "checks":
            for item in block["items"]:
                paragraph = document.add_paragraph()
                paragraph.paragraph_format.left_indent = Pt(18)
                paragraph.paragraph_format.first_line_indent = Pt(-18)
                paragraph.add_run("☐  ")
                _add_runs(paragraph, item)
        elif kind == "numbers":
            # Written out by hand so each list restarts at 1 (Word's built-in
            # numbered style keeps counting across separate lists).
            for index, item in enumerate(block["items"], start=1):
                paragraph = document.add_paragraph()
                paragraph.paragraph_format.left_indent = Pt(22)
                paragraph.paragraph_format.first_line_indent = Pt(-22)
                paragraph.add_run(f"{index}.\t")
                _add_runs(paragraph, item)
        elif kind == "quote":
            for item in block["items"]:
                paragraph = document.add_paragraph()
                paragraph.paragraph_format.left_indent = Pt(18)
                run_color = (0x33, 0x41, 0x55)
                _add_runs(paragraph, item, color=run_color)
                for run in paragraph.runs:
                    run.italic = True if not run.bold else run.italic
                paragraph.paragraph_format.space_after = Pt(4)
                # Left border to mark it as a note.
                from docx.oxml import OxmlElement
                from docx.oxml.ns import qn

                p_pr = paragraph._p.get_or_add_pPr()
                borders = OxmlElement("w:pBdr")
                left = OxmlElement("w:left")
                left.set(qn("w:val"), "single")
                left.set(qn("w:sz"), "18")
                left.set(qn("w:space"), "8")
                left.set(qn("w:color"), NAVY_HEX)
                borders.append(left)
                p_pr.append(borders)
    _ = RGBColor  # keep import used for linters


def _add_rubric(document, rubric: dict) -> None:
    from docx.enum.table import WD_TABLE_ALIGNMENT
    from docx.shared import Pt

    headers = [
        "Criteria",
        *rubric.get("levels", ["Excellent", "Good", "Needs Work"]),
        rubric.get("points_label") or "Points",
    ]
    criteria = rubric.get("criteria") or []
    table = document.add_table(rows=1, cols=len(headers))
    from docx.oxml import OxmlElement

    table.rows[0]._tr.get_or_add_trPr().append(OxmlElement("w:tblHeader"))
    table.style = "Table Grid"
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    for cell, label in zip(table.rows[0].cells, headers):
        cell.text = ""
        _add_runs(
            cell.paragraphs[0],
            label,
            size=10,
            color=(0xFF, 0xFF, 0xFF),
            force_bold=True,
        )
        _set_cell_shading(cell, NAVY_HEX)
    for row_data in criteria:
        cells = table.add_row().cells
        table.rows[-1]._tr.get_or_add_trPr().append(OxmlElement("w:cantSplit"))
        values = [
            row_data.get("name", ""),
            row_data.get("excellent", ""),
            row_data.get("good", ""),
            row_data.get("needs_work", ""),
            row_data.get("points", ""),
        ]
        for index, (cell, value) in enumerate(zip(cells, values)):
            cell.text = ""
            _add_runs(cell.paragraphs[0], str(value), size=10, force_bold=index == 0)
            if index == 0:
                _set_cell_shading(cell, SOFT_HEX)
    if rubric.get("total"):
        paragraph = document.add_paragraph()
        paragraph.paragraph_format.space_before = Pt(6)
        _add_runs(paragraph, f"**Total:** {rubric['total']}")


def build_docx(material: dict) -> bytes:
    from docx import Document
    from docx.enum.section import WD_ORIENT
    from docx.shared import Cm, Pt, RGBColor

    sections = material.get("sections") or []
    if not isinstance(sections, list) or not sections:
        raise FriendlyError("There is nothing to download yet.", 400, "empty_material")

    document = Document()
    has_rubric = any(
        isinstance(s, dict) and s.get("kind") == "rubric" for s in sections
    )
    page = document.sections[0]
    if has_rubric:
        # Landscape gives a five-column rubric room to breathe.
        page.orientation = WD_ORIENT.LANDSCAPE
        page.page_width, page.page_height = page.page_height, page.page_width
    for side in ("left_margin", "right_margin", "top_margin", "bottom_margin"):
        setattr(page, side, Cm(2.2))

    normal = document.styles["Normal"]
    normal.font.name = "Calibri"
    normal.font.size = Pt(11)
    for style_name in ("Title", "Heading 1", "Heading 2", "Heading 3"):
        style = document.styles[style_name]
        style.font.color.rgb = RGBColor(*NAVY)
        style.font.name = "Calibri"

    title = str(material.get("title") or "Chalkwise material")[:200]
    course = str(material.get("course_name") or "").strip()[:160]
    document.add_heading(title, level=0)
    meta = document.add_paragraph()
    meta_text = (
        f"{course}  ·  {date.today().strftime('%d %B %Y')}"
        if course
        else date.today().strftime("%d %B %Y")
    )
    run = meta.add_run(meta_text)
    run.font.color.rgb = RGBColor(0x47, 0x55, 0x69)
    run.font.size = Pt(10)

    for section in sections:
        if not isinstance(section, dict):
            continue
        document.add_heading(str(section.get("title") or "")[:200], level=1)
        if section.get("kind") == "rubric" and isinstance(section.get("rubric"), dict):
            _add_rubric(document, section["rubric"])
        else:
            _add_text_section(document, str(section.get("content") or ""))

    footer = page.footer.paragraphs[0]
    footer_run = footer.add_run(
        "Prepared with Chalkwise. Please review before sharing with students."
    )
    footer_run.font.size = Pt(8)
    footer_run.font.color.rgb = RGBColor(0x64, 0x74, 0x8B)

    buffer = io.BytesIO()
    document.save(buffer)
    return buffer.getvalue()


def safe_filename(title: str) -> str:
    cleaned = re.sub(r"[^A-Za-z0-9 _.-]+", "", title or "").strip()
    cleaned = re.sub(r"\s+", " ", cleaned)[:80].strip(" .")
    return (cleaned or "Chalkwise material") + ".docx"
