"""How often is a replay event real? Precision per event kind and strength bucket, measured on synthetic worlds.

Each world's lots are turned into daily frames per market and run through the same event rules the API uses
(`backend/radar/replay.py`). An event counts as true when it lies in a planted scenario's market, inside
[start_day, start_day + DETECT_WITHIN] and, for events about named sellers, shares a member with that scenario.
Market-level events (supply cut with a price rise) only need the market and the window. Everything else,
including events during innocent shocks, counts as false.

The figure is accuracy on invented worlds, never a probability that a real market is colluding.
"""

from __future__ import annotations

from collections import defaultdict
from datetime import date

from . import catalog
from .bench import DETECT_WITHIN

BUCKETS = [(0.5, 0.6), (0.6, 0.7), (0.7, 0.8), (0.8, 0.9), (0.9, 1.0)]
MIN_N = 30  # a bucket with fewer events than this has no accuracy
MARKET_LEVEL = {"withhold_rise"}
END = date(2026, 11, 30)


def bucket_of(strength: float) -> int | None:
    """Index into BUCKETS, or None below the first bucket."""
    if strength < BUCKETS[0][0]:
        return None
    return min(len(BUCKETS) - 1, int((strength - BUCKETS[0][0]) * 10 + 1e-9))


def _bucket(table: dict | None, kind: str, strength: float) -> dict | None:
    i = bucket_of(strength)
    rows = ((table or {}).get("kinds") or {}).get(kind)
    if i is None or not rows or i >= len(rows):
        return None
    return rows[i]


def bucket_n(table: dict | None, kind: str, strength: float) -> int:
    row = _bucket(table, kind, strength)
    return row["n"] if row else 0


def accuracy(table: dict | None, kind: str, strength: float) -> float | None:
    """Share of events of this kind and strength that fell inside a planted collusion; None for < MIN_N events."""
    row = _bucket(table, kind, strength)
    if not row or row["n"] < MIN_N:
        return None
    return round(row["true"] / row["n"], 3)


def world_frames(world) -> dict[str, list[dict]]:
    """Frames per market code for one synthetic world, built by the API's own frame code."""
    from radar.replay import build_frames

    lots, deals = defaultdict(list), defaultdict(list)
    for lot in world.lots:
        code = catalog.classify(lot.product).code
        _, per = catalog.normalize_unit(lot.unit, lot.volume)
        per = per or 1.0
        lots[code].append((lot.trade_day, lot.seller, lot.start_price / per, per * lot.contracts))
    for d in world.deals:
        code = catalog.classify(d.product).code
        _, q = catalog.normalize_unit(d.unit, d.qty)
        deals[code].append((d.day, d.total / q if q else d.total, q))
    return {code: build_frames(world.days, lots[code], deals[code]) for code in lots}


def is_true(event: dict, code: str, pos: dict, scenarios) -> bool:
    i = pos[event["day"]]
    for sc in scenarios:
        if sc.market != code or not sc.start_day <= i <= sc.start_day + DETECT_WITHIN:
            continue
        if event["kind"] in MARKET_LEVEL or not sc.members or set(sc.members) & set(event["sellers"]):
            return True
    return False


def world_events(world) -> list[tuple[dict, bool]]:
    """Every event the rules find in one world, with its truth."""
    from radar.replay import day_events

    pos = {d: i for i, d in enumerate(world.days)}
    out = []
    for code, frames in world_frames(world).items():
        for e in day_events(frames):
            out.append((e, is_true(e, code, pos, world.scenarios)))
    return out


def build_table(seeds: list[int], days: int = 120, markets: int = 24, end: date = END) -> dict:
    from .synthetic import generate

    counts = {k: [{"lo": lo, "hi": hi, "n": 0, "true": 0} for lo, hi in BUCKETS] for k in _kinds()}
    for seed in seeds:
        for e, ok in world_events(generate(seed=seed, days=days, end=end, markets=markets)):
            i = bucket_of(e["strength"])
            if i is None:
                continue
            counts[e["kind"]][i]["n"] += 1
            counts[e["kind"]][i]["true"] += int(ok)
    return {"built": date.today().isoformat(), "seeds": list(seeds), "kinds": counts}


def _kinds() -> tuple[str, ...]:
    from radar.replay import KINDS

    return KINDS
