"""Daily panels: one market, one row per trading day, one column per seller.

Inputs are already in the market's unit (UZS per tonne, per litre, ...): the storage layer normalizes.
A seller's price on a day is the median start price of its lots that day; offered volume is summed.
Deals carry no seller on UZEX, so sold volume and the deal price are market-level series.
"""

from __future__ import annotations

from collections import defaultdict
from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import date
from statistics import median



ODD = 10.0  # a row priced more than 10x off the typical one is a unit typo or a token lot, not the market


def typical(rows: list, price=lambda r: r[0]) -> list:
    """The rows without the odd ones: priced more than ODD times off their median. With fewer than three rows there
    is no telling which one is odd, so all stay."""
    prices = sorted(price(r) for r in rows if price(r) > 0)
    if len(prices) < 3:
        return list(rows)
    mid = prices[len(prices) // 2]
    return [r for r in rows if mid / ODD <= price(r) <= mid * ODD]

@dataclass(frozen=True)
class PricePoint:
    day: date
    seller: str
    price: float
    offered: float


@dataclass(frozen=True)
class DealPoint:
    day: date
    price: float
    qty: float


@dataclass(frozen=True)
class RetailPoint:
    day: date
    region: str
    price: float


@dataclass
class Panel:
    market: str
    days: list[date]
    sellers: list[str]
    price: dict[str, list[float | None]] = field(default_factory=dict)
    offered: dict[str, list[float]] = field(default_factory=dict)
    sold: list[float] = field(default_factory=list)
    deal_price: list[float | None] = field(default_factory=list)
    retail: dict[str, list[float | None]] = field(default_factory=dict)

    def active(self, i: int) -> list[str]:
        """Sellers with a price on day i."""
        return [s for s in self.sellers if self.price[s][i] is not None]


def build_panel(
    market: str,
    days: list[date],
    lots: Iterable[PricePoint],
    deals: Iterable[DealPoint],
    retail: Iterable[RetailPoint],
) -> Panel:
    pos = {d: i for i, d in enumerate(days)}
    n = len(days)
    prices: dict[str, dict[int, list[float]]] = defaultdict(lambda: defaultdict(list))
    offered: dict[str, list[float]] = defaultdict(lambda: [0.0] * n)
    for p in lots:
        i = pos.get(p.day)
        if i is None:
            continue
        prices[p.seller][i].append(p.price)
        offered[p.seller][i] += p.offered
    sellers = sorted(prices)
    panel = Panel(market, list(days), sellers)
    for s in sellers:
        panel.price[s] = [median(prices[s][i]) if prices[s].get(i) else None for i in range(n)]
        panel.offered[s] = offered[s]

    qty = [0.0] * n
    value = [0.0] * n
    by_day: dict[int, list] = defaultdict(list)
    for d in deals:
        i = pos.get(d.day)
        if i is not None:
            by_day[i].append(d)
    for i, rows in by_day.items():
        for d in typical(rows, price=lambda r: r.price):  # one mistyped deal must not become the day's price
            qty[i] += d.qty
            value[i] += d.price * d.qty
    panel.sold = qty
    panel.deal_price = [value[i] / qty[i] if qty[i] else None for i in range(n)]

    by_region: dict[str, dict[int, list[float]]] = defaultdict(lambda: defaultdict(list))
    for r in retail:
        i = pos.get(r.day)
        if i is not None:
            by_region[r.region][i].append(r.price)
    panel.retail = {
        region: [median(vals[i]) if vals.get(i) else None for i in range(n)] for region, vals in sorted(by_region.items())
    }
    return panel


def index(panel: Panel) -> list[float | None]:
    """Volume-weighted market price per day; the deal price where no lot was offered."""
    out: list[float | None] = []
    for i in range(len(panel.days)):
        num = den = 0.0
        for s in panel.sellers:
            p = panel.price[s][i]
            if p is not None:
                w = panel.offered[s][i] or 1.0
                num += p * w
                den += w
        out.append(num / den if den else (panel.deal_price[i] if panel.deal_price else None))
    return out


def retail_index(panel: Panel) -> list[float | None]:
    """Median over regions of the regional retail price."""
    out: list[float | None] = []
    for i in range(len(panel.days)):
        vals = [v[i] for v in panel.retail.values() if v[i] is not None]
        out.append(median(vals) if vals else None)
    return out
