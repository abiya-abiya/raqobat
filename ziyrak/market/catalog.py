"""The goods catalogue: every exchange product belongs to a market.

Named markets come from goods.yaml (ordered regex patterns). A product no pattern knows becomes an
automatic market keyed by its first words, so the radar covers the whole exchange, not a fixed list.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

import yaml

GOODS = Path(__file__).with_name("goods.yaml")
AUTO_GROUP = "other"
AUTO_BETA = 0.3

# Legal-form words and what follows them in a product name are the seller, not the product.
_SELLER_TAIL = re.compile(
    r"\s(?:АО|ОАО|ЗАО|ООО|МЧЖ|ЧП|AJ|AJ\.|MChJ|MÇJ|MCHJ|XK|ИП|YATT|УП|ГУП|СП|QK|ҚК)\b.*$|[«\"].*$", re.I
)
_WORD = re.compile(r"[\wʼ'-]+")
_LATIN = str.maketrans(
    {
        "а": "a", "б": "b", "в": "v", "г": "g", "д": "d", "е": "e", "ё": "yo", "ж": "j", "з": "z", "и": "i",
        "й": "y", "к": "k", "л": "l", "м": "m", "н": "n", "о": "o", "п": "p", "р": "r", "с": "s", "т": "t",
        "у": "u", "ф": "f", "х": "x", "ц": "ts", "ч": "ch", "ш": "sh", "щ": "sh", "ъ": "", "ы": "i", "ь": "",
        "э": "e", "ю": "yu", "я": "ya", "ў": "o", "қ": "q", "ғ": "g", "ҳ": "h",
    }
)

# unit names as UZEX writes them -> (catalogue unit, quantity factor)
_UNITS = {
    "тонна": ("tonna", 1.0), "тн": ("tonna", 1.0), "т": ("tonna", 1.0), "tonna": ("tonna", 1.0),
    "килограмм": ("tonna", 0.001), "кг": ("tonna", 0.001), "kg": ("tonna", 0.001), "kilogramm": ("tonna", 0.001),
    "литр": ("litr", 1.0), "л": ("litr", 1.0), "litr": ("litr", 1.0),
    "декалитр": ("litr", 10.0), "дал": ("litr", 10.0), "dekalitr": ("litr", 10.0),
    "метр": ("metr", 1.0), "м": ("metr", 1.0), "metr": ("metr", 1.0),
    "штука": ("dona", 1.0), "шт": ("dona", 1.0), "dona": ("dona", 1.0),
    "куб.м": ("kub metr", 1.0), "м3": ("kub metr", 1.0), "кв.м": ("kv metr", 1.0), "м2": ("kv metr", 1.0),
}


@dataclass(frozen=True)
class MarketDef:
    code: str
    title: str
    unit: str
    fx_beta: float
    group: str
    auto: bool = False
    kg_per_litr: float | None = None  # density, for a liquid that UZEX sells by the litre and by weight


@lru_cache(maxsize=1)
def _data() -> tuple[dict[str, str], list[tuple[MarketDef, list[re.Pattern]]]]:
    raw = yaml.safe_load(GOODS.read_text(encoding="utf-8"))
    markets = [
        (
            MarketDef(m["code"], m["title"], m["unit"], float(m["fx_beta"]), m["group"], kg_per_litr=m.get("kg_per_litr")),
            [re.compile(p, re.I) for p in m["patterns"]],
        )
        for m in raw["markets"]
    ]
    return raw["groups"], markets


def groups() -> dict[str, str]:
    """Group code -> Uzbek title."""
    return dict(_data()[0])


def load() -> list[MarketDef]:
    return [m for m, _ in _data()[1]]


def strip_seller(product: str) -> str:
    """The product name without a trailing seller, legal form or warehouse after a comma."""
    head = product.split(",")[0]
    return _SELLER_TAIL.sub("", head).strip()


def _auto(product: str) -> MarketDef:
    words = _WORD.findall(strip_seller(product).lower())[:4]
    slug = "-".join(w.translate(_LATIN) for w in words)
    slug = re.sub(r"[^a-z0-9-]+", "", slug).strip("-") or "nomalum"
    title = " ".join(_WORD.findall(strip_seller(product))[:4]) or product[:40]
    return MarketDef(f"auto:{slug}", title, "", AUTO_BETA, AUTO_GROUP, auto=True)


@lru_cache(maxsize=8192)
def classify(product: str) -> MarketDef:
    """The market a product belongs to; never None."""
    text = product.strip()
    for market, patterns in _data()[1]:
        if any(p.search(text) for p in patterns):
            return market
    return _auto(text)


def normalize_unit(unit: str, qty: float) -> tuple[str, float]:
    """("килограмм", 100) -> ("tonna", 0.1). Unknown units are kept, lower-cased."""
    key = unit.strip().lower().rstrip(".")
    name, factor = _UNITS.get(key, (key, 1.0))
    return name, qty * factor


def convert(unit: str, qty: float, target: str, kg_per_litr: float | None = None) -> float | None:
    """qty of `unit` in the `target` unit; litres and tonnes convert through the density.
    None when the units cannot be compared (pieces against tonnes): such a row must not enter the market."""
    name, value = normalize_unit(unit, qty)
    if name == target:
        return value
    if kg_per_litr and (name, target) == ("litr", "tonna"):
        return value * kg_per_litr / 1000
    if kg_per_litr and (name, target) == ("tonna", "litr"):
        return value * 1000 / kg_per_litr
    return None


def to_market_unit(market: MarketDef, unit: str, qty: float) -> float | None:
    return convert(unit, qty, market.unit, market.kg_per_litr)
