"""Parsers for the public trading pages of the Uzbek Republican Commodity Exchange (UZEX).

Columns are found by their header text, never by position, so a reordered table still parses and a
page without the expected table raises LayoutChanged instead of silently returning wrong numbers.
Names of individual entrepreneurs are masked at parse time: they are personal data.
"""

from __future__ import annotations

import hashlib
import html as htmllib
import re
from datetime import date, datetime

from .schema import Deal, Lot

SOURCE = "uzex"


class LayoutChanged(ValueError):
    """The page no longer has the table the parser expects."""


_TABLE = re.compile(r"<table\b.*?</table>", re.S | re.I)
_ROW = re.compile(r"<tr\b[^>]*>(.*?)</tr>", re.S | re.I)
_CELL = re.compile(r"<t([hd])\b[^>]*>(.*?)</t[hd]>", re.S | re.I)
_TAG = re.compile(r"<[^>]+>")
_APOS = re.compile(r"[ʻʼ‘’`]")
_PERSON = re.compile(r"(?<![\w])(YATT|YaTT|ЯТТ|ИП|XK|ХК|якка тартибдаги)(?![\w])", re.I)
_TIME = re.compile(r"\b(\d{1,2}):(\d{2})(?::\d{2})?\b")
_DAY = re.compile(r"(\d{1,2})[./](\d{1,2})[./](\d{4})")

# (field, header fragments) in matching order: specific headers first, because several contain "shartnoma"
SPOT_COLUMNS = [
    ("contracts", ("shartnomalar soni", "количество контракт", "количество лот")),
    ("volume", ("hajm", "объем", "объём")),
    ("price", ("boshlang", "стартов", "начальн")),
    ("product", ("tovarning nomi", "наименование")),
    ("unit", ("o'lchov", "единиц")),
    ("warehouse", ("ombor", "склад")),
    ("seller", ("sotuvchi", "продав")),
    ("time", ("savdo vaqti", "время")),
    ("lot", ("shartnoma", "контракт", "лот")),
]
DEAL_COLUMNS = [
    ("day", ("sanasi", "дата")),
    ("deal_no", ("bitim raqami", "номер сделки")),
    ("total", ("narx", "цена", "сумма")),
    ("kind", ("turi", "тип", "вид")),
    ("status", ("holati", "статус", "исполнен")),
    ("product", ("markasi", "наименование", "марка")),
    ("qty", ("miqdor", "количество")),
    ("unit", ("o'lchov", "единиц")),
    ("contract_no", ("shartnoma", "контракт", "договор")),
]


def _text(cell: str) -> str:
    return re.sub(r"\s+", " ", htmllib.unescape(_TAG.sub(" ", cell))).strip()


def number(text: str) -> float | None:
    """Parse "5 400 000,0" or "116000000.0000"; empty text gives None."""
    t = text.replace("\xa0", "").replace(" ", "")
    if not t:
        return None
    if "," in t and "." not in t:
        t = t.replace(",", ".")
    else:
        t = t.replace(",", "")
    try:
        return float(t)
    except ValueError:
        return None


def parse_day(text: str) -> date | None:
    m = _DAY.search(text)
    if not m:
        return None
    d, mo, y = (int(x) for x in m.groups())
    return date(y, mo, d)


def mask_person(name: str) -> str:
    """An individual entrepreneur's name becomes "YaTT #<6 hex>"; companies are left as they are."""
    if not _PERSON.search(name):
        return name
    digest = hashlib.sha1(name.strip().upper().encode("utf-8")).hexdigest()[:6]
    return f"YaTT #{digest}"


def _columns(headers: list[str], spec: list[tuple[str, tuple[str, ...]]]) -> dict[str, int]:
    norm = [_APOS.sub("'", h).lower() for h in headers]
    out: dict[str, int] = {}
    for field, fragments in spec:
        for i, h in enumerate(norm):
            if i in out.values():
                continue
            if any(f in h for f in fragments):
                out[field] = i
                break
    return out


def _table(html: str, spec: list[tuple[str, tuple[str, ...]]]) -> tuple[dict[str, int], list[list[str]]]:
    """The first table whose header row names every field in `spec`, and its data rows."""
    for table in _TABLE.findall(html):
        rows = _ROW.findall(table)
        if not rows:
            continue
        head = [_text(c) for kind, c in _CELL.findall(rows[0]) if kind.lower() == "h"]
        cols = _columns(head, spec)
        if len(cols) == len(spec):
            body = [[_text(c) for _, c in _CELL.findall(r)] for r in rows[1:]]
            return cols, [r for r in body if len(r) >= len(head)]
    raise LayoutChanged(f"no table with columns {[f for f, _ in spec]}")


def _window(text: str) -> str:
    times = _TIME.findall(text)
    if len(times) >= 2:
        (h1, m1), (h2, m2) = times[-2], times[-1]
        return f"{int(h1):02d}:{m1}-{int(h2):02d}:{m2}"
    return ""


def parse_spot_table(html: str, observed_at: datetime) -> list[Lot]:
    """Lots put up for today's trading ("Birja savdolariga qöyildi (söm) Yangi")."""
    cols, rows = _table(html, SPOT_COLUMNS)
    lots = []
    for r in rows:
        lot_id = re.match(r"\d+", r[cols["lot"]])
        price = number(r[cols["price"]])
        if not lot_id or price is None:
            continue
        time_text = r[cols["time"]]
        lots.append(
            Lot(
                source=SOURCE,
                lot_id=lot_id.group(0),
                product=r[cols["product"]],
                seller=mask_person(r[cols["seller"]]),
                unit=r[cols["unit"]],
                volume=number(r[cols["volume"]]) or 1.0,
                start_price=price,
                contracts=int(number(r[cols["contracts"]]) or 0),
                warehouse=r[cols["warehouse"]],
                trade_day=parse_day(time_text) or observed_at.date(),
                trade_window=_window(time_text),
                observed_at=observed_at,
            )
        )
    return lots


def parse_deals(html: str) -> list[Deal]:
    """Concluded deals ("Tuzilgan bitimlar reyestri"). The price column is the deal total."""
    cols, rows = _table(html, DEAL_COLUMNS)
    deals = []
    for r in rows:
        total = number(r[cols["total"]])
        qty = number(r[cols["qty"]])
        day = parse_day(r[cols["day"]])
        if total is None or not qty or day is None:
            continue
        deals.append(
            Deal(
                deal_no=r[cols["deal_no"]],
                contract_no=r[cols["contract_no"]],
                product=r[cols["product"]],
                qty=qty,
                unit=r[cols["unit"]],
                total=total,
                kind=r[cols["kind"]],
                status=r[cols["status"]],
                day=day,
            )
        )
    return deals
