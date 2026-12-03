"""Market replay: one frame per trading day and the events found on those days.

`build_frames` and `day_events` are pure functions on plain data (dicts, lists, dates) so the calibration in
`ziyrak/market/replay_calib.py` runs synthetic worlds through exactly the code the API uses.

A frame is `{"day", "index", "volume", "deal_price", "sellers": [{"id", "price", "offered", "sold"}]}`.

Sold volume: UZEX publishes deals without a seller, so a seller's `sold` is its offered volume times the market's
sell-through that day (deal quantity / offered volume, at most 1); 0 on a day without deals.

Event kinds and their strength (always 0..1; `ALERT` and above raises an alert):

- `cluster`: 3+ sellers within +-0.5% of the lowest, new that day (not inside a cluster of the day before).
  strength = 0.15 + 0.40 * min(1, (n - 2) / 4) + 0.45 * share, n members, share = their part of the offered volume.
- `moved_together`: at least two thirds of the sellers present on two days in a row (and at least 3) changed price
  the same way by more than 0.5%. strength = 0.10 + 0.60 * min(1, median_move / 8%) + 0.15 * min(1, (k - 2) / 4)
  + 0.15 * share, k movers, share = their part of the offered volume of the sellers present on both days.
- `withhold_rise`: market offered volume <= 0.8 x its mean over the previous 5 days while the index is >= 3% above
  its mean over the same days. strength = 0.30 + 0.35 * min(1, (0.8 - ratio) / 0.4) + 0.35 * min(1, (rise - 0.03) / 0.12).
- `leader_jump`: the seller with the largest offered volume that day priced >= 5% above its own mean over the
  previous 5 days. strength = 0.30 + 0.40 * min(1, (jump - 0.05) / 0.15) + 0.30 * share, share = its part of the volume.

A regulated market still produces events, but strength is capped at 0.4 (no alert) and the text says so.
Wording is neutral: a reason to look, never a finding.
"""

from __future__ import annotations

import json
from collections import defaultdict
from datetime import date
from pathlib import Path

from django.conf import settings

from ziyrak.market import lawmap, replay_calib
from ziyrak.market.series import DealPoint, PricePoint, build_panel, typical
from ziyrak.market.series import index as panel_index

from . import history
from .cartels import MOVE, _need, price_clusters

ALERT = 0.6
REGULATED_CAP = 0.4
BASE_DAYS = 5
WITHHOLD_RATIO = 0.8
WITHHOLD_RISE = 0.03
LEADER_JUMP = 0.05
KINDS = ("cluster", "moved_together", "withhold_rise", "leader_jump")
REGULATED_NOTE = "Narxi davlat tomonidan tartibga solinadigan bozor: ogohlantirish berilmaydi."


# ------------------------------------------------------------ frames (pure)


def build_frames(days, lots, deals, index: dict | None = None) -> list[dict]:
    """One frame per day. `lots`: (day, seller, unit_price, offered); `deals`: (day, price, qty).
    `index` overrides the day's market index (otherwise the volume-weighted mean of seller prices,
    else the deal price)."""
    by_day: dict = defaultdict(lambda: defaultdict(list))
    for d, sid, price, offered in lots:
        by_day[d][sid].append((price, offered))
    deal_qty: dict = defaultdict(float)
    deal_val: dict = defaultdict(float)
    deals_by_day: dict = defaultdict(list)
    for row in deals:
        deals_by_day[row[0]].append(row)
    # one mistyped deal must not become the day's price (same rule as series.build_panel)
    deals = [r for rows in deals_by_day.values() for r in typical(rows, price=lambda r: r[1])]
    for d, price, qty in deals:
        deal_qty[d] += qty
        deal_val[d] += price * qty
    frames = []
    for d in days:
        rows = []
        for sid, parts in by_day.get(d, {}).items():
            off = sum(o for _, o in parts)
            if off > 0:
                rows.append({"id": sid, "price": sum(p * o for p, o in parts) / off, "offered": off})
        rows.sort(key=lambda r: r["id"])
        volume = sum(r["offered"] for r in rows)
        deal_price = deal_val[d] / deal_qty[d] if deal_qty.get(d) else None
        through = min(1.0, deal_qty[d] / volume) if volume > 0 else 0.0
        for r in rows:
            r["sold"] = r["offered"] * through
        idx = (index or {}).get(d)
        if idx is None:
            idx = sum(r["price"] * r["offered"] for r in rows) / volume if volume > 0 else deal_price
        frames.append(
            {
                "day": d,
                "index": None if idx is None else round(idx, 2),
                "volume": round(volume, 3),
                "deal_price": None if deal_price is None else round(deal_price, 2),
                "sellers": [
                    {"id": r["id"], "price": round(r["price"], 2), "offered": round(r["offered"], 3), "sold": round(r["sold"], 3)}
                    for r in rows
                ],
            }
        )
    return frames


# ------------------------------------------------------------ events (pure)


def _pct(x: float) -> str:
    return f"{x * 100:+.1f}%".replace(".", ",")


def _event(kind: str, day: date, sellers: list, strength: float, text: str, regulated: bool, share: float = 0.0, parties=None) -> dict:
    """`share`: the acting sellers' share of the day's offered volume; `parties`: who acted, when not all of `sellers`."""
    strength = max(0.0, min(1.0, strength))
    if regulated:
        strength = min(strength, REGULATED_CAP)
        text = f"{text}. {REGULATED_NOTE}"
    ids = sorted(sellers, key=str)
    return {
        "id": f"{kind}:{day.isoformat()}:{'-'.join(str(s) for s in ids) or 'bozor'}",
        "kind": kind,
        "day": day,
        "sellers": ids,
        "strength": round(strength, 3),
        "text": text,
        "share": round(share, 4),
        "parties": sorted(sellers if parties is None else parties, key=str),
    }


def _median(xs: list[float]) -> float:
    xs = sorted(xs)
    h = len(xs) // 2
    return xs[h] if len(xs) % 2 else (xs[h - 1] + xs[h]) / 2


def day_events(frames: list[dict], regulated: bool = False, cut: int | None = None) -> list[dict]:
    """Events of every day. `cut`: the frame index where the real data of a mixed market starts; the frames
    before it (synthetic history) and from it on are scanned separately, so no cluster, move, baseline or leader
    jump spans the boundary and no event mixes invented and real sellers."""
    if cut and 0 < cut < len(frames):
        return _day_events(frames[:cut], regulated) + _day_events(frames[cut:], regulated)
    return _day_events(frames, regulated)


def cut_for(days: list[date], bound: dict | None) -> int | None:
    """The index of the first real day in `days` (None when the market is not mixed or the cut is at an end)."""
    if not bound:
        return None
    i = next((k for k, d in enumerate(days) if d >= bound["real_from"]), len(days))
    return i if 0 < i < len(days) else None


def _day_events(frames: list[dict], regulated: bool = False) -> list[dict]:
    out: list[dict] = []
    prev_sets: list[set] = []
    for i, f in enumerate(frames):
        rows = {s["id"]: s for s in f["sellers"]}
        total = sum(s["offered"] for s in rows.values())
        clusters = price_clusters([(s["price"], s["id"]) for s in f["sellers"]])
        if i > 0:
            for c in clusters:
                if any(set(c) <= p for p in prev_sets):
                    continue
                n = len(c)
                share = sum(rows[s]["offered"] for s in c) / total if total else 0.0
                strength = 0.15 + 0.40 * min(1.0, (n - 2) / 4) + 0.45 * share
                text = f"{n} sotuvçi bir narxga keldi (±0,5%), bozor hajmining {share * 100:.0f}% i"
                out.append(_event("cluster", f["day"], c, strength, text, regulated, share))
        prev_sets = [set(c) for c in clusters]
        if i == 0:
            continue
        prev = frames[i - 1]
        prev_rows = {s["id"]: s for s in prev["sellers"]}

        both = [s for s in rows if s in prev_rows and prev_rows[s]["price"] > 0]
        steps = {s: rows[s]["price"] / prev_rows[s]["price"] - 1 for s in both}
        need = _need(len(both))
        for sign in (1, -1):
            movers = [s for s, x in steps.items() if sign * x > MOVE]
            if len(movers) >= need and len(movers) >= 3:
                median = _median([abs(steps[s]) for s in movers])
                vol_both = sum(rows[s]["offered"] for s in both)
                share = sum(rows[s]["offered"] for s in movers) / vol_both if vol_both else 0.0
                k = len(movers)
                strength = 0.10 + 0.60 * min(1.0, median / 0.08) + 0.15 * min(1.0, (k - 2) / 4) + 0.15 * share
                verb = "köterdi" if sign > 0 else "tuşirdi"
                text = f"{k} sotuvçi narxni bir kunda {_pct(sign * median)} {verb}"
                out.append(_event("moved_together", f["day"], movers, strength, text, regulated, share))

        past = frames[max(0, i - BASE_DAYS) : i]
        past_rows = [{s["id"]: s for s in p["sellers"]} for p in past]
        if len(past) >= 3 and f["index"] is not None:
            base_vol = sum(p["volume"] for p in past) / len(past)
            idxs = [p["index"] for p in past if p["index"] is not None]
            if idxs and base_vol > 0:
                ratio = f["volume"] / base_vol
                rise = f["index"] / (sum(idxs) / len(idxs)) - 1
                if ratio <= WITHHOLD_RATIO and rise >= WITHHOLD_RISE:
                    cut = []
                    for sid, s in rows.items():
                        own = [r[sid]["offered"] for r in past_rows if sid in r]
                        if own and s["offered"] <= WITHHOLD_RATIO * sum(own) / len(own):
                            cut.append(sid)
                    strength = 0.30 + 0.35 * min(1.0, (WITHHOLD_RATIO - ratio) / 0.4) + 0.35 * min(1.0, (rise - WITHHOLD_RISE) / 0.12)
                    text = f"Taklif qilingan hajm odatdagining {ratio * 100:.0f}% iga tuşdi, narx esa {_pct(rise)} ösdi"
                    cut_share = max((rows[c]["offered"] for c in cut), default=0.0) / total if total else 0.0
                    out.append(_event("withhold_rise", f["day"], cut or list(rows), strength, text, regulated, cut_share, cut))

        if rows:
            lead = max(rows.values(), key=lambda s: (s["offered"], str(s["id"])))
            hist = [r[lead["id"]]["price"] for r in past_rows if lead["id"] in r]
            if len(hist) >= 2:
                jump = lead["price"] / (sum(hist) / len(hist)) - 1
                if jump >= LEADER_JUMP:
                    share = lead["offered"] / total if total else 0.0
                    strength = 0.30 + 0.40 * min(1.0, (jump - LEADER_JUMP) / 0.15) + 0.30 * share
                    text = f"Eng katta sotuvçi (hajmning {share * 100:.0f}% i) narxni {_pct(jump)} köterdi"
                    out.append(_event("leader_jump", f["day"], [lead["id"]], strength, text, regulated, share))
    out.sort(key=lambda e: (e["day"], KINDS.index(e["kind"]), e["id"]))
    return out


# ------------------------------------------------------------ calibration table


def calibration_path() -> Path:
    return Path(settings.RADAR_DATA) / "replay_calibration.json"


_cache: dict = {}


def load_calibration() -> dict | None:
    """The calibration table, re-read only when the file changes; None when it does not exist."""
    path = calibration_path()
    try:
        stamp = (str(path), path.stat().st_mtime_ns)
    except OSError:
        return None
    if _cache.get("stamp") != stamp:
        try:
            _cache.update(stamp=stamp, table=json.loads(path.read_text(encoding="utf-8")))
        except (OSError, ValueError):
            return None
    return _cache["table"]


ALERT_PRECISION = 0.5


def is_alert(table: dict | None, kind: str, strength: float) -> bool:
    """Strong enough, and of a kind and strength that was right at least half the time in testing.
    Weaker or often-wrong events stay on the timeline as markers without stopping playback."""
    if strength < ALERT:
        return False
    row = replay_calib._bucket(table, kind, strength) if table else None
    return not row or not row["n"] or row["true"] / row["n"] >= ALERT_PRECISION


def tile_heat(e: dict, table: dict | None) -> float:
    """A wall tile's heat for one event: its strength when it is an alert, else kept faint below the glow level."""
    return e["strength"] if is_alert(table, e["kind"], e["strength"]) else min(e["strength"], 0.45)


def event_laws(e: dict, groups: dict | None = None) -> dict:
    """The articles an event points to (see ziyrak.market.lawmap), each with its reason.

    Sellers of one group of persons count as one party. The share is the largest single acting seller's
    (cluster and moved_together: all acting sellers together, which only matters when they are one party)."""
    groups = groups or {}
    parties = len({groups.get(s, ("seller", s)) for s in e.get("parties", e["sellers"])})
    p = lawmap.pick(e["kind"], parties, e.get("share", 0.0))
    return {"laws": [{"ref": r, "why": p.why[r]} for r in p.refs], "law_note": p.note}


def event_json(e: dict, table: dict | None, groups: dict | None = None) -> dict:
    return {
        **event_laws(e, groups),
        "id": e["id"],
        "kind": e["kind"],
        "day": e["day"].isoformat(),
        "sellers": e["sellers"],
        "strength": e["strength"],
        "text": e["text"],
        "accuracy": replay_calib.accuracy(table, e["kind"], e["strength"]) if table else None,
        "accuracy_n": replay_calib.bucket_n(table, e["kind"], e["strength"]) if table else 0,
        "alert": is_alert(table, e["kind"], e["strength"]),
    }


# ------------------------------------------------------------ database side


def market_frames(market, days: list[date]) -> list[dict]:
    """Frames of a stored market over the given trading days; the index is the one the radar already uses."""
    if not days:
        return []
    lo, hi = days[0], days[-1]
    lot_q = market.lots.filter(day__gte=lo, day__lte=hi)
    deal_q = market.deals.filter(day__gte=lo, day__lte=hi)
    bound = history.boundary(market)
    if bound:  # a left-over history row on or after the first real day must not mix into the real part
        lot_q = lot_q.exclude(lot_id__startswith=history.LOT_PREFIX, day__gte=bound["real_from"])
        deal_q = deal_q.exclude(row_key__startswith=history.DEAL_PREFIX, day__gte=bound["real_from"])
    lots = list(lot_q.values_list("day", "seller_id", "unit_price", "offered"))
    deals = list(deal_q.values_list("day", "price", "qty"))
    panel = build_panel(market.code, list(days), [PricePoint(*x) for x in lots], [DealPoint(*x) for x in deals], [])
    index = {d: v for d, v in zip(days, panel_index(panel)) if v is not None}
    return build_frames(days, lots, deals, index)
