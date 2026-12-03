"""Directive draft (Körsatma loyihasi) as a DOCX file.

All fixed copy is Uzbek in the 2026 alphabet.
"""

from __future__ import annotations

from datetime import date, datetime
from pathlib import Path

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

from .models import Finding
from .profiles import CATEGORY_LABELS, LAW_LABELS

TITLE = "Körsatma (loyiha)"
SECTION_DOC = "Tekşirilgan hujjat"
SECTION_FINDINGS = "Aniqlangan qoidabuzarliklar"
SECTION_DEMAND = "Talab"
DEMAND = "Körsatilgan bandlarni 30 kun içida qonunçilikka muvofiqlaştiriş"
FOOTER = "Ziyrak Radar tomonidan tayyorlangan loyiha. Yakuniy qaror inspektor tomonidan qabul qilinadi."
HEADERS = ["№", "Band", "Toifa", "Qonun moddasi", "Asos"]
SEVERITY_LABELS = {"high": "yuqori", "medium": "örta", "low": "past"}
SUPERSCRIPT = str.maketrans("0123456789", "⁰¹²³⁴⁵⁶⁷⁸⁹")
ACCENT = RGBColor(0x1F, 0x3A, 0x5F)
ORG_LINE = "Özbekiston Respublikasi Raqobatni rivojlantiriş va isteʼmolçilar huquqlarini himoya qiliş qömitasi"


def law_ref_label(ref: str, titles: dict[str, str] | None = None) -> str:
    """«Raqobat töğrisida»gi Qonun, 18-modda; a custom source reads «Its title», 3-modda."""
    law, _, article = ref.partition(":")
    base, _, sup = article.partition("-")
    num = base + (sup.translate(SUPERSCRIPT) if sup else "")
    if law in LAW_LABELS:
        return f"«{LAW_LABELS[law]}»gi Qonun, {num}-modda"
    return f"«{(titles or {}).get(law, law)}», {num}-modda"


def select_findings(findings: list[Finding]) -> tuple[list[Finding], bool]:
    """Confirmed findings if any exist, else all unfair non-rejected ones (draft)."""
    confirmed = [f for f in findings if f.unfair and f.decision == "confirmed"]
    if confirmed:
        return confirmed, False
    return [f for f in findings if f.unfair and f.decision != "rejected"], True


def _fmt_date(value) -> str:
    if isinstance(value, datetime):
        value = value.date()
    if isinstance(value, date):
        return value.strftime("%d.%m.%Y")
    return str(value or "—")


def shade(cell, hex_fill: str) -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), hex_fill)
    tc_pr.append(shd)


def build_directive(
    doc: dict, version: dict, findings: list[Finding], out: Path, titles: dict[str, str] | None = None
) -> Path:
    chosen, draft = select_findings(findings)
    d = Document()
    style = d.styles["Normal"]
    style.font.name = "Times New Roman"
    style.font.size = Pt(12)
    for section in d.sections:
        section.left_margin = section.right_margin = Cm(2)

    org = d.add_paragraph(ORG_LINE)
    org.alignment = WD_ALIGN_PARAGRAPH.CENTER
    org.runs[0].font.size = Pt(10)

    title = d.add_heading(TITLE, level=0)
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    if draft:
        mark = d.add_paragraph()
        mark.alignment = WD_ALIGN_PARAGRAPH.CENTER
        run = mark.add_run("LOYIHA: topilmalar hali inspektor tomonidan tasdiqlanmagan")
        run.bold = True
        run.font.color.rgb = RGBColor(0xB4, 0x23, 0x18)
    meta = d.add_paragraph(f"Sana: {_fmt_date(date.today())}    Raqam: ____")
    meta.alignment = WD_ALIGN_PARAGRAPH.RIGHT

    d.add_heading(f"1. {SECTION_DOC}", level=1)
    for label, value in (
        ("Kompaniya", doc.get("company")),
        ("Hujjat", doc.get("title")),
        ("Manba", doc.get("url") or "inspektor tomonidan yuklangan fayl"),
        ("Versiya sanasi", _fmt_date(version.get("fetched_at"))),
    ):
        p = d.add_paragraph()
        p.add_run(f"{label}: ").bold = True
        p.add_run(str(value or "—"))

    d.add_heading(f"2. {SECTION_FINDINGS}", level=1)
    if chosen:
        table = d.add_table(rows=1, cols=len(HEADERS))
        table.style = "Table Grid"
        table.alignment = WD_TABLE_ALIGNMENT.CENTER
        for cell, text in zip(table.rows[0].cells, HEADERS):
            cell.text = text
            cell.paragraphs[0].runs[0].bold = True
            cell.paragraphs[0].runs[0].font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
            shade(cell, "1F3A5F")
        for i, f in enumerate(chosen, 1):
            row = table.add_row().cells
            row[0].text = str(i)
            row[1].text = f"«{f.quote}»"
            cat = CATEGORY_LABELS.get(f.category or "", f.category or "—")
            sev = SEVERITY_LABELS.get(f.severity or "", "")
            row[2].text = f"{cat}" + (f" (jiddiylik: {sev})" if sev else "")
            row[3].text = "\n".join(law_ref_label(r, titles) for r in f.law_refs) or "—"
            row[4].text = f.rationale or "—"
        widths = [Cm(1), Cm(5.5), Cm(3.2), Cm(3.5), Cm(5.8)]
        for row in table.rows:
            for cell, w in zip(row.cells, widths):
                cell.width = w
                for p in cell.paragraphs:
                    for r in p.runs:
                        r.font.size = Pt(10)
    else:
        d.add_paragraph("Qoidabuzarlik aniqlanmadi.")

    d.add_heading(f"3. {SECTION_DEMAND}", level=1)
    d.add_paragraph(f"{DEMAND}.")
    d.add_paragraph(
        "Asos: «Raqobat töğrisida»gi Qonunning 39-moddasi (vakolatli davlat organining "
        "körsatmasini ijro etiş)."
    )

    d.add_paragraph()
    d.add_paragraph("Inspektor: ______________________    Imzo: __________")
    foot = d.add_paragraph(FOOTER)
    foot.runs[0].italic = True
    foot.runs[0].font.size = Pt(9)
    foot.runs[0].font.color.rgb = ACCENT

    out = Path(out)
    out.parent.mkdir(parents=True, exist_ok=True)
    d.save(str(out))
    return out

