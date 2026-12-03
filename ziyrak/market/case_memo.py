"""Investigation case memo (Tergov xulosasi) as a DOCX file: what is on the inspector's board, each fact with
its source, the strings the inspector drew, their own cards and notes, and a short summary.

A memo is a starting point for a decision, not a finding. All fixed copy is Uzbek in the 2026 alphabet.
"""

from __future__ import annotations

from datetime import date
from pathlib import Path

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Cm, Pt

from ..directive import ACCENT, ORG_LINE
from . import harm as harm_mod
from .memo import FOOTER, NEXT_STEPS, RED, _banner, _fmt_day, _header, _small, harm_block

TITLE = "Tergov işi böyiça xulosa"
SECTIONS = ["Iş", "Taxtadagi dalillar", "Boğlanişlar", "Inspektor kuzatuvlari", "Xulosa", "Keyingi qadamlar"]
STATUS = {"open": "oçiq", "review": "tekşiruvda", "closed": "yopilgan"}
MAX_FACTS = 6


def build_case_memo(
    case: dict,
    cards: list[dict],
    strings: list[dict],
    own: list[dict],
    notes: list[str],
    summary: str,
    out: Path,
) -> Path:
    """`cards`: [{kind, title, subtitle, facts: [{label, value, source}], flags: [{label, law}], synthetic}];
    `strings`: [{a, b, label}] by card title; `own`: the inspector's cards [{kind, title, text}]."""
    d = Document()
    style = d.styles["Normal"]
    style.font.name = "Times New Roman"
    style.font.size = Pt(12)
    for section in d.sections:
        section.left_margin = section.right_margin = Cm(1.8)

    org = d.add_paragraph(ORG_LINE)
    org.alignment = WD_ALIGN_PARAGRAPH.CENTER
    org.runs[0].font.size = Pt(10)
    title = d.add_heading(TITLE, level=0)
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    if case.get("status") != "closed":
        _banner(d, "LOYIHA: iş hali yopilmagan, xulosa inspektor tomonidan tasdiqlanmagan", RED)
    if case.get("synthetic") or any(c.get("synthetic") for c in cards):
        _banner(d, "DIQQAT: bu işda sintetik (namuna) maʼlumot bor. Haqiqiy kompaniyalar emas.", ACCENT)
    meta = d.add_paragraph(f"Sana: {_fmt_day(date.today())}    Raqam: ____")
    meta.alignment = WD_ALIGN_PARAGRAPH.RIGHT

    d.add_heading(f"1. {SECTIONS[0]}", level=1)
    for label, value in (
        ("Iş", f"№ {case.get('id')} · {case.get('title')}"),
        ("Holat", STATUS.get(case.get("status", "open"), "—")),
        ("Taxtada", f"{len(cards) + len(own)} ta karta, {len(strings)} ta boğlaniş, {len(notes)} ta izoh"),
        ("Manbalar", "UZEX oçiq lotlar jadvali va bitimlar reyestri; inspektorning öz kartalari va izohlari"),
    ):
        p = d.add_paragraph()
        p.add_run(f"{label}: ").bold = True
        p.add_run(str(value or "—"))

    d.add_heading(f"2. {SECTIONS[1]}", level=1)
    if cards:
        table = d.add_table(rows=1, cols=4)
        table.style = "Table Grid"
        table.alignment = WD_TABLE_ALIGNMENT.CENTER
        _header(table, ["№", "Karta", "Faktlar va manbalar", "Tekşiriş belgilari"])
        for i, c in enumerate(cards, 1):
            row = table.add_row().cells
            row[0].text = str(i)
            row[1].text = f"{c['title']}\n({c['kind']}{', sintetik' if c.get('synthetic') else ''})"
            facts = []
            for f in c.get("facts", [])[:MAX_FACTS]:
                line = f"{f['label']}: {f['value']}"
                if f.get("source"):
                    line += f"\nManba: {f['source']}"
                facts.append(line)
            if c.get("harm"):
                facts.append(harm_mod.line(c["harm"]) + "\nManba: Market Pulse hisobi")
            row[2].text = "\n".join(facts) or "—"
            row[3].text = "\n".join(f"{fl['label']} ({fl['law']})" for fl in c.get("flags", [])) or "—"
        _small(table, [Cm(0.8), Cm(4.2), Cm(8.0), Cm(4.6)])
        d.add_paragraph("Belgi buzilişni isbotlamaydi: bu tekşiriş uçun sabab.").runs[0].italic = True
        shown = next((c["harm"] for c in cards if (c.get("harm") or {}).get("status") == "ok"), None)
        if shown:
            harm_block(d, shown)
    else:
        d.add_paragraph("Taxtada maʼlumot kartasi yöq.")

    d.add_heading(f"3. {SECTIONS[2]}", level=1)
    if strings:
        table = d.add_table(rows=1, cols=3)
        table.style = "Table Grid"
        _header(table, ["Karta", "Karta", "Inspektor yozgan sabab"])
        for s in strings:
            row = table.add_row().cells
            row[0].text, row[1].text, row[2].text = s["a"], s["b"], s["label"] or "—"
        _small(table, [Cm(6), Cm(6), Cm(5.6)])
    else:
        d.add_paragraph("Kartalar orasida boğlaniş tortilmagan.")

    d.add_heading(f"4. {SECTIONS[3]}", level=1)
    if own or notes:
        for c in own:
            p = d.add_paragraph(style="List Bullet")
            p.add_run(f"{c['kind']}: {c['title'] or 'nomsiz'}").bold = True
            if c.get("text"):
                p.add_run(f" — {c['text']}")
        for n in notes:
            d.add_paragraph(f"Izoh: {n}", style="List Bullet")
    else:
        d.add_paragraph("Inspektor kuzatuvi yozilmagan.")

    d.add_heading(f"5. {SECTIONS[4]}", level=1)
    d.add_paragraph(summary or "—")

    d.add_heading(f"6. {SECTIONS[5]}", level=1)
    for step in NEXT_STEPS:
        d.add_paragraph(step, style="List Number")

    foot = d.add_paragraph(FOOTER)
    foot.runs[0].font.size = Pt(9)
    foot.runs[0].italic = True
    d.save(out)
    return out
