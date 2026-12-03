"""Market structure from the offered lots: who holds how much of the supply, and how concentrated it is.

Works from the first trading day, so an inspector has facts before the time-series screens have history.
Thresholds:
- dominance: a share of 40% or more is a sign of dominant position (Competition law, art. 13);
- HHI bands follow the US DOJ/FTC merger guidelines: < 1500 low, < 2500 medium, else high."""

from __future__ import annotations

from collections import defaultdict

from . import history
from . import models as m
from .scan import _days

DOMINANCE_SHARE = 0.40
DOMINANCE_LAW = "competition:13"
WINDOW_DAYS = 30
SOURCE_LOTS = 5


def hhi_level(hhi: int) -> str:
    return "low" if hhi < 1500 else "medium" if hhi < 2500 else "high"


def _wavg(rows) -> float | None:
    vol = sum(q for _, q in rows)
    return sum(p * q for p, q in rows) / vol if vol > 0 else None


def market_structure(market: m.Market, days: int = WINDOW_DAYS, part: str = "now") -> dict:
    """part="now": the lots a "now" analysis may use (see history.now_lots); part="history": the synthetic history
    alone, for a seller who sold only there."""
    lots_qs, from_history = (history.history_lots(market), True) if part == "history" else history.now_lots(market)
    dlist = sorted(set(lots_qs.values_list("day", flat=True)))[-days:]
    if not dlist:
        return {"days": [], "index": None, "hhi": 0, "level": "low", "sellers": [], "dominant": [], "history": False}
    lots = list(
        lots_qs.filter(day__gte=dlist[0])
        .select_related("seller")
        .order_by("-day", "-last_seen", "-id")
    )
    offered: dict[int, float] = defaultdict(float)
    by_seller: dict[int, list[m.LotObs]] = defaultdict(list)
    for lot in lots:
        offered[lot.seller_id] += lot.offered
        by_seller[lot.seller_id].append(lot)
    total = sum(offered.values())
    last_day = dlist[-1]
    index = _wavg([(x.unit_price, x.offered) for x in lots if x.day == last_day])

    sellers = []
    for sid, rows in by_seller.items():
        share = offered[sid] / total if total > 0 else 0.0
        own_last = rows[0].day
        price = _wavg([(x.unit_price, x.offered) for x in rows if x.day == own_last])
        sellers.append(
            {
                "id": sid,
                "name": rows[0].seller.name,
                "share": share,
                "price": price,
                "price_day": own_last,
                "vs_index": price / index - 1 if price is not None and index else None,
                "lots": [
                    {"lot_id": x.lot_id, "day": x.day, "warehouse": x.warehouse, "unit_price": x.unit_price, "offered": x.offered}
                    for x in rows[:SOURCE_LOTS]
                ],
                "lot_count": len(rows),
            }
        )
    sellers.sort(key=lambda s: (-s["share"], s["name"]))
    hhi = round(sum((s["share"] * 100) ** 2 for s in sellers))
    return {
        "days": dlist,
        "index": index,
        "hhi": hhi,
        "level": hhi_level(hhi),
        "sellers": sellers,
        "dominant": [s["id"] for s in sellers if s["share"] >= DOMINANCE_SHARE],
        "history": from_history,  # True: the real part has deals only, these lots are the synthetic history
    }
