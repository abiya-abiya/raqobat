"""Evidence memo for one market (Dalillar maʼlumotnomasi) as a DOCX file.

The memo is the inspector's starting point, not a finding: confirmed signals when any exist, otherwise
every pending one under a red draft banner. All fixed copy is Uzbek in the 2026 alphabet.
"""

from __future__ import annotations

from datetime import date
from pathlib import Path

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Cm, Pt, RGBColor

from ..directive import ACCENT, ORG_LINE, law_ref_label, shade
from . import harm as harm_mod

TITLE = "Bozor böyiça dalillar maʼlumotnomasi"
SECTIONS = ["Bozor", "Belgilar", "Aloqadorlik", "Xulosa", "Keyingi qadamlar"]
HEADERS = ["№", "Belgi", "Davr", "Sotuvçilar", "Sonlar", "Moddalar", "Inspektor qarori"]
DECISIONS = {"confirmed": "tasdiqlangan", "rejected": "rad etilgan", "pending": "körib çiqilmagan"}
AFFILIATION_KINDS = {"director": "umumiy rahbar", "founder": "umumiy taʼsisçi", "address": "umumiy manzil"}
RED = RGBColor(0xB4, 0x23, 0x18)
FOOTER = "Market Pulse tomonidan tayyorlangan. Signal tekşiriş uçun işora, ayblov emas. Yakuniy qaror inspektor tomonidan qabul qilinadi."
NEXT_STEPS = [
    "«Raqobat töğrisida»gi Qonunning 32-moddasi asosida signaldagi sotuvçilardan narx belgilaş asoslari, "
    "tannarx va işlab çiqariş hajmi haqida axborot söraş.",
    "Birjadan (UZEX) signal davri uçun sotuvçilar kesimidagi lot va bitimlar maʼlumotini söraş.",
    "Narx özgarişini qonuniy omillar (import narxi, soliq, tarif, mavsum) bilan solişturiş.",
    "Aloqador sotuvçilar böyiça 10-modda (şaxslar guruhi) mezonlarini tekşiriş.",
]
NUMBER_LABELS = {
    "share": "uluş",
    "volume_share": "hajm uluşi",
    "median_rise": "mediana ösiş",
    "rise": "ösiş",
    "index_rise": "bozor narxi ösişi",
    "volume_ratio": "hajm nisbati",
    "sell_through": "sotilgan uluş",
    "cv_ratio": "tarqoqlik nisbati",
    "wholesale_change": "ulgurji özgariş",
    "retail_change": "çakana özgariş",
}
SIGNED = {"median_rise", "rise", "index_rise", "wholesale_change", "retail_change"}


def select_signals(signals: list[dict]) -> tuple[list[dict], bool]:
    """Confirmed signals if any exist, else every pending one (a draft)."""
    confirmed = [s for s in signals if s.get("decision") == "confirmed"]
    if confirmed:
        return confirmed, False
    return [s for s in signals if s.get("decision") == "pending"], True


def seller_label(seller: dict) -> str:
    return seller["name"] + (" (sintetik)" if seller.get("synthetic") else "")


def _fmt_day(value) -> str:
    if isinstance(value, date):
        return value.strftime("%d.%m.%Y")
    try:
        return date.fromisoformat(str(value)).strftime("%d.%m.%Y")
    except ValueError:
        return str(value or "—")


def numbers(evidence: dict) -> str:
    """The evidence a person can check by hand: shares and changes as percentages."""
    parts = []
    for key, label in NUMBER_LABELS.items():
        v = evidence.get(key)
        if v is None:
            continue
        pct = f"{v * 100:+.1f}%" if key in SIGNED else f"{v * 100:.0f}%"
        parts.append(f"{label}: {pct.replace('.', ',')}")
    if evidence.get("region"):
        parts.append(f"hudud: {evidence['region']}")
    return "; ".join(parts) or "—"


def harm_block(d, h: dict) -> None:
    """The market's estimated harm: the figure and range, then the method and its assumptions, labelled an estimate."""
    p = d.add_paragraph()
    p.add_run("Taxminiy zarar (bozor böyiça): ").bold = True
    p.add_run(harm_mod.line(h))
    if h.get("status") != "ok":
        return
    m = d.add_paragraph()
    m.add_run(f"Usul: {h.get('method_label')}. ").italic = True
    m.add_run(
        f"Bozor {h.get('days')} savdo kuni va {h.get('volume', 0):,.0f} {h.get('unit') or 'birlik'} sotilgan hajm böyiça."
        .replace(",", " ")
    ).italic = True
    for a in h.get("assumptions", []):
        d.add_paragraph(a, style="List Bullet").runs[0].font.size = Pt(10)


def _banner(d, text: str, color: RGBColor) -> None:
    p = d.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run(text)
    run.bold = True
    run.font.color.rgb = color


def _small(table, widths) -> None:
    for row in table.rows:
        for cell, w in zip(row.cells, widths):
            cell.width = w
            for p in cell.paragraphs:
                for r in p.runs:
                    r.font.size = Pt(9.5)


def _header(table, headers) -> None:
    for cell, text in zip(table.rows[0].cells, headers):
        cell.text = text
        run = cell.paragraphs[0].runs[0]
        run.bold = True
        run.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
        shade(cell, "1F3A5F")


def build_memo(
    market: dict,
    signals: list[dict],
    sellers: list[dict],
    affiliations: list[dict],
    summary: str,
    out: Path,
    period: tuple[str, str] | None = None,
    factor_ok: bool = True,
) -> Path:
    chosen, draft = select_signals(signals)
    by_id = {s["id"]: s for s in sellers}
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
    if draft:
        _banner(d, "LOYIHA: signallar hali inspektor tomonidan tasdiqlanmagan", RED)
    synthetic = market.get("synthetic_share", 0) > 0 or any(s.get("synthetic") for s in sellers)
    if synthetic:
        _banner(d, "DIQQAT: bu bozorda sintetik (namuna) maʼlumot bor. Haqiqiy kompaniyalar emas.", ACCENT)
    meta = d.add_paragraph(f"Sana: {_fmt_day(date.today())}    Raqam: ____")
    meta.alignment = WD_ALIGN_PARAGRAPH.RIGHT

    d.add_heading(f"1. {SECTIONS[0]}", level=1)
    rows = [
        ("Bozor", market.get("title")),
        ("Ölçov birligi", market.get("unit") or "—"),
        ("Davr", f"{_fmt_day(period[0])} – {_fmt_day(period[1])}" if period else "—"),
        ("Manbalar", "UZEX oçiq lotlar jadvali va bitimlar reyestri; çakana narxlar (fiskal çeklar, demoda sintetik); "
                     "Markaziy bank dollar kursi"),
        ("Kurs omili", "dollar kursi taʼsiri çiqarib taşlangan" if factor_ok
         else "dollar kursi olinmadi: narxlar kurs taʼsirisiz körsatilgan, ehtiyot böling"),
    ]
    for label, value in rows:
        p = d.add_paragraph()
        p.add_run(f"{label}: ").bold = True
        p.add_run(str(value or "—"))

    d.add_heading(f"2. {SECTIONS[1]}", level=1)
    if chosen:
        table = d.add_table(rows=1, cols=len(HEADERS))
        table.style = "Table Grid"
        table.alignment = WD_TABLE_ALIGNMENT.CENTER
        _header(table, HEADERS)
        for i, s in enumerate(chosen, 1):
            row = table.add_row().cells
            row[0].text = str(i)
            row[1].text = f"{s.get('kind_label', s.get('kind'))}\n(ball {s.get('score', 0):.2f})".replace(".", ",")
            row[2].text = f"{_fmt_day(s.get('start'))} – {_fmt_day(s.get('end'))}"
            row[3].text = "\n".join(seller_label(by_id.get(x["id"], x)) for x in s.get("sellers", [])) or "bozor darajasida"
            row[4].text = numbers(s.get("evidence") or {})
            if s.get("harm"):
                row[4].text += "\n" + harm_mod.line(s["harm"])
            row[5].text = "\n".join(law_ref_label(r) for r in s.get("law_refs", [])) or "—"
            row[6].text = DECISIONS.get(s.get("decision", "pending"), "—") + (f"\n{s['note']}" if s.get("note") else "")
        _small(table, [Cm(0.8), Cm(2.8), Cm(2.6), Cm(3.4), Cm(3.4), Cm(3.2), Cm(2.2)])
        for i, s in enumerate(chosen, 1):
            if s.get("explanation"):
                p = d.add_paragraph()
                p.add_run(f"{i}. ").bold = True
                p.add_run(s["explanation"])
    else:
        d.add_paragraph("Körib çiqiş uçun signal yöq.")

    d.add_heading(f"3. {SECTIONS[2]}", level=1)
    if affiliations:
        table = d.add_table(rows=1, cols=3)
        table.style = "Table Grid"
        _header(table, ["Sotuvçi", "Sotuvçi", "Boğliqlik (10-modda)"])
        for a in affiliations:
            row = table.add_row().cells
            row[0].text = seller_label(by_id.get(a["a"], {"name": str(a["a"])}))
            row[1].text = seller_label(by_id.get(a["b"], {"name": str(a["b"])}))
            row[2].text = AFFILIATION_KINDS.get(a.get("kind"), a.get("kind", "—"))
        _small(table, [Cm(6), Cm(6), Cm(5)])
    else:
        d.add_paragraph("Bu bozor sotuvçilari orasida maʼlum aloqadorlik yöq.")

    d.add_heading(f"4. {SECTIONS[3]}", level=1)
    d.add_paragraph(summary or "—")
    if market.get("harm"):
        harm_block(d, market["harm"])

    d.add_heading(f"5. {SECTIONS[4]}", level=1)
    for step in NEXT_STEPS:
        d.add_paragraph(step, style="List Number")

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
