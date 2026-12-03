"""Possible cartels: sellers in one market whose prices sit together.

On a trading day, 3 or more sellers whose prices lie within 0.5% of the lowest of them form a cluster. A group
is stronger the more days it repeats over the last 30 trading days. This is a sign under article 19
(agreements and concerted actions), a reason to look: the same price can also come from the exchange's start
price, a regulated price or common costs.
"""

from __future__ import annotations

import math
from collections import defaultdict

from . import history
from . import models as m
from .structure import WINDOW_DAYS, market_structure

TOLERANCE = 0.005
MOVE = 0.005  # a member's price change counts as a move above this
MIN_MEMBERS = 3
CARTEL_LAW = "competition:19"
SOURCE_LOTS = 6


def price_clusters(rows: list[tuple[float, int]], tol: float = TOLERANCE, min_size: int = MIN_MEMBERS) -> list[list[int]]:
    """Seller ids grouped by price: each cluster spans at most `tol` above its lowest price."""
    rows = sorted(rows)
    out, i = [], 0
    while i < len(rows):
        top = rows[i][0] * (1 + tol) * (1 + 1e-9)
        j = i
        while j + 1 < len(rows) and rows[j + 1][0] <= top:
            j += 1
        if j - i + 1 >= min_size:
            out.append([sid for _, sid in rows[i : j + 1]])
            i = j + 1
        else:
            i += 1
    return out


def day_prices(market: m.Market, days: int = WINDOW_DAYS):
    """Trading days in the window and, per day, each seller's volume-weighted price and that day's lots."""
    lots_qs = history.current_lots(market)
    dlist = sorted(set(lots_qs.values_list("day", flat=True)))[-days:]
    per_day: dict = defaultdict(lambda: defaultdict(list))
    if dlist:
        for lot in lots_qs.filter(day__gte=dlist[0]).order_by("-last_seen", "-id"):
            per_day[lot.day][lot.seller_id].append(lot)
    prices = {}
    for d in dlist:
        row = {}
        for sid, lots in per_day[d].items():
            vol = sum(x.offered for x in lots)
            if vol > 0:
                row[sid] = (sum(x.unit_price * x.offered for x in lots) / vol, lots)
        prices[d] = row
    return dlist, prices


def _need(n: int) -> int:
    return max(MIN_MEMBERS, math.ceil(n * 2 / 3))


def cartel_ref(code: str, ids) -> str:
    return f"{code}~{'.'.join(str(i) for i in sorted(ids))}"


def parse_ref(ref: str) -> tuple[str, list[int]] | None:
    code, sep, rest = ref.rpartition("~")
    if not sep or not code:
        return None
    try:
        ids = sorted({int(x) for x in rest.split(".") if x})
    except ValueError:
        return None
    return (code, ids) if len(ids) >= 2 else None


def group_stats(market: m.Market, ids: list[int], days: int = WINDOW_DAYS, _cache: dict | None = None) -> dict:
    """What the data says about these sellers acting at one price in this market."""
    ids = sorted(set(ids))
    st = (_cache or {}).get("structure") or market_structure(market, days)
    dlist, prices = (_cache or {}).get("prices") or day_prices(market, days)
    rows = {s["id"]: s for s in st["sellers"]}
    members_set = set(ids)
    matched = []
    for d in dlist:
        clusters = price_clusters([(p, sid) for sid, (p, _) in prices[d].items()])
        if any(len(members_set & set(c)) >= _need(len(ids)) for c in clusters):
            matched.append(d)
    moved = 0
    for prev, cur in zip(dlist, dlist[1:]):
        steps = [prices[cur][s][0] / prices[prev][s][0] - 1 for s in ids if s in prices[cur] and s in prices[prev] and prices[prev][s][0] > 0]
        ups = sum(1 for x in steps if x > MOVE)
        downs = sum(1 for x in steps if x < -MOVE)
        if max(ups, downs) >= _need(len(ids)):
            moved += 1
    present = [d for d in dlist if members_set & set(prices[d])]
    day = matched[-1] if matched else (present[-1] if present else None)
    today = prices.get(day, {}) if day else {}
    member_prices = [today[s][0] for s in ids if s in today]
    lots = []
    for s in ids:
        for x in today.get(s, (0, []))[1][:2]:
            lots.append({"lot_id": x.lot_id, "day": x.day, "seller": rows.get(s, {}).get("name", ""), "unit_price": x.unit_price})
    names = dict(m.Seller.objects.filter(id__in=ids).values_list("id", "name"))
    return {
        "ref": cartel_ref(market.code, ids),
        "market": {"code": market.code, "title": market.title, "unit": market.unit},
        "members": [
            {"id": s, "name": names.get(s, ""), "share": rows.get(s, {}).get("share", 0.0), "price": today[s][0] if s in today else None}
            for s in sorted(ids, key=lambda s: -rows.get(s, {}).get("share", 0.0))
        ],
        "share": sum(rows.get(s, {}).get("share", 0.0) for s in ids),
        "price": sum(member_prices) / len(member_prices) if member_prices else None,
        "spread": max(member_prices) / min(member_prices) - 1 if len(member_prices) > 1 and min(member_prices) > 0 else 0.0,
        "day": day,
        "days": len(matched),
        "moved_together": moved,
        "window_days": len(dlist),
        "regulated": market.regulated,
        "regulated_note": market.regulated_note,
        "all_sellers": bool(today) and set(today) <= members_set,
        "lots": lots[:SOURCE_LOTS],
        "law_ref": CARTEL_LAW,
    }


def _rank(g: dict):
    """Strongest first: not regulated, moving together, repeating, large."""
    return (g["regulated"], -g["moved_together"], -g["days"], -g["share"], -len(g["members"]))


def market_cartels(market: m.Market, days: int = WINDOW_DAYS) -> list[dict]:
    dlist, prices = day_prices(market, days)
    if not dlist:
        return []
    cache = {"structure": market_structure(market, days), "prices": (dlist, prices)}
    sets = []
    for d in dlist:
        for c in price_clusters([(p, sid) for sid, (p, _) in prices[d].items()]):
            key = frozenset(c)
            if key not in sets:
                sets.append(key)
    groups = [group_stats(market, list(s), days, cache) for s in sets]
    groups.sort(key=_rank)
    return groups


def all_cartels(days: int = WINDOW_DAYS) -> list[dict]:
    out = []
    for mk in m.Market.objects.filter(lots__isnull=False).distinct():
        out.extend(market_cartels(mk, days))
    out.sort(key=_rank)
    return out
