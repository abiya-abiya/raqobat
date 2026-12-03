"""How well do the screens find what was planted, and stay quiet on innocent moves?

`evaluate` runs every screen on a synthetic World. `backtest_weekly` replays the withholding-and-price
rule on public weekly propane figures, at week granularity and market level only.
"""

from __future__ import annotations

import csv
from collections import defaultdict
from datetime import date
from pathlib import Path
from statistics import mean, median

from . import catalog, leaders, screens
from .groups import affiliation_groups
from .series import DealPoint, PricePoint, RetailPoint, build_panel
from .synthetic import World

DETECT_WITHIN = 20  # trading days after a scenario starts
INNOCENT_SPAN = 25  # trading days after an innocent event in which any unplanted signal counts against us


def panels(world: World) -> dict:
    lots, deals, retail = defaultdict(list), defaultdict(list), defaultdict(list)
    for lot in world.lots:
        code = catalog.classify(lot.product).code
        _, per = catalog.normalize_unit(lot.unit, lot.volume)
        per = per or 1.0
        lots[code].append(PricePoint(lot.trade_day, lot.seller, lot.start_price / per, per * lot.contracts))
    for d in world.deals:
        code = catalog.classify(d.product).code
        _, q = catalog.normalize_unit(d.unit, d.qty)
        deals[code].append(DealPoint(d.day, d.total / q if q else d.total, q))
    for r in world.retail:
        retail[r.mxik.removeprefix("SYN-")].append(RetailPoint(r.at.date(), r.region, r.price))
    return {code: build_panel(code, world.days, lots[code], deals[code], retail[code]) for code in lots}


def run(world: World) -> list[screens.SignalDraft]:
    betas = {m.code: m.fx_beta for m in catalog.load()}
    rates = [world.usd[d] for d in world.days]
    groups = affiliation_groups(world.registry)
    out = []
    for code, panel in panels(world).items():
        out += screens.run_all(panel, rates, betas.get(code, 0.3), groups)
    return out


# the article a planted case must be tied to: the cartels are independent sellers acting together (art. 19),
# the price spike is a dominant seller's (art. 18), the retail gap names nobody, so no article
EXPECTED_LAW = {
    "parallel_price": "competition:19",
    "price_rigidity": "competition:19",
    "supply_withholding": "competition:19",
    "dominant_spike": "competition:18",
    "pass_through": None,
    "variance_screen": "competition:19",
}


def law_right(kind: str, refs: list[str]) -> bool:
    want = EXPECTED_LAW.get(kind)
    return not refs if want is None else want in refs


COORDINATED_KINDS = ("parallel_price", "price_rigidity", "supply_withholding")


def evaluate_variance(world: World, drafts: list[screens.SignalDraft]) -> dict:
    """The Imhof-screen signal on its own: against the planted coordinated markets, and against the rule screens.

    A planted market counts as caught when a variance_screen signal ends inside [start, start + DETECT_WITHIN].
    A signal is true when it sits in a planted coordinated market on or after the start day; "innocent" when it
    overlaps an innocent event's span in a market without a true match; "off_target" in a market where only a
    non-coordinated scenario (a dominant seller, a retail gap) was planted; "other" anywhere else."""
    pos = {d: i for i, d in enumerate(world.days)}
    start: dict[str, int] = {}
    for sc in world.scenarios:
        if sc.kind in COORDINATED_KINDS:
            start[sc.market] = min(start.get(sc.market, sc.start_day), sc.start_day)
    other_planted = {sc.market for sc in world.scenarios if sc.kind not in COORDINATED_KINDS} - set(start)
    var = [d for d in drafts if d.kind == "variance_screen"]
    rules = [d for d in drafts if d.kind in COORDINATED_KINDS]
    out = {"planted": len(start), "caught": 0, "rules_caught": 0, "only_variance": 0, "only_rules": 0, "earlier": 0, "later": 0,
           "signals": len(var), "true": 0, "innocent": 0, "off_target": 0, "other": 0, "delays": [], "rule_delays": []}

    def first(ds, market):
        hits = [
            pos[date.fromisoformat(d.evidence["first_fired"])] - start[market]
            for d in ds
            if d.market == market and pos[d.end] >= start[market] and pos[d.start] <= start[market] + DETECT_WITHIN
        ]
        hits = [max(0, h) for h in hits]
        return min(hits) if hits else None

    for market in start:
        v, r = first(var, market), first(rules, market)
        out["caught"] += v is not None
        out[f"planted:{market}"] = out.get(f"planted:{market}", 0) + 1
        out[f"caught:{market}"] = out.get(f"caught:{market}", 0) + (v is not None)
        out["rules_caught"] += r is not None
        out["only_variance"] += v is not None and r is None
        out["only_rules"] += v is None and r is not None
        if v is not None and r is not None:
            out["earlier"] += v < r
            out["later"] += v > r
        if v is not None:
            out["delays"].append(v)
        if r is not None:
            out["rule_delays"].append(r)
    for d in var:
        if d.market in start and pos[d.end] >= start[d.market]:
            out["true"] += 1
        elif any(d.market == ev.market and ev.start_day <= pos[d.end] and pos[d.start] <= ev.start_day + INNOCENT_SPAN for ev in world.innocent):
            out["innocent"] += 1
        elif d.market in other_planted:
            out["off_target"] += 1
        else:
            out["other"] += 1
    return out


def evaluate(world: World) -> dict:
    all_drafts = run(world)
    variance = evaluate_variance(world, all_drafts)
    drafts = [d for d in all_drafts if d.kind != "variance_screen"]  # the headline numbers stay those of the rule screens
    pos = {d: i for i, d in enumerate(world.days)}
    detected, delays, by_kind = set(), [], defaultdict(lambda: {"planted": 0, "found": 0, "law_right": 0})
    matched_drafts = set()
    for n, sc in enumerate(world.scenarios):
        by_kind[sc.kind]["planted"] += 1
        best = None
        law_ok = False
        for k, d in enumerate(drafts):
            if d.market != sc.market or d.kind != sc.kind:
                continue
            start_i, end_i = pos[d.start], pos[d.end]
            if end_i < sc.start_day or start_i > sc.start_day + DETECT_WITHIN:
                continue
            if sc.members and not set(sc.members) & set(d.sellers):
                continue
            matched_drafts.add(k)
            law_ok = law_ok or law_right(sc.kind, d.law_refs)
            delay = max(0, pos[date.fromisoformat(d.evidence["first_fired"])] - sc.start_day)
            best = delay if best is None else min(best, delay)
        if best is not None:
            detected.add(n)
            delays.append(best)
            by_kind[sc.kind]["found"] += 1
            by_kind[sc.kind]["law_right"] += int(law_ok)

    # a signal of another kind inside a planted scenario's market and window is a lead, not a false alarm
    for k, d in enumerate(drafts):
        for sc in world.scenarios:
            if d.market == sc.market and pos[d.end] >= sc.start_day and pos[d.start] <= sc.start_day + DETECT_WITHIN:
                matched_drafts.add(k)
    fp_innocent = 0
    for k, d in enumerate(drafts):
        if k in matched_drafts:
            continue
        for ev in world.innocent:
            if d.market == ev.market and ev.start_day <= pos[d.end] and pos[d.start] <= ev.start_day + INNOCENT_SPAN:
                fp_innocent += 1
                break
    precision = len(matched_drafts) / len(drafts) if drafts else 1.0
    recall = len(detected) / len(world.scenarios) if world.scenarios else 1.0
    return {
        "precision": round(precision, 3),
        "recall": round(recall, 3),
        # every screen including the Imhof one: its true signals sit inside planted coordinated markets, so they count as leads
        "precision_all": round((len(matched_drafts) + variance["true"]) / (len(drafts) + variance["signals"]), 3) if drafts or variance["signals"] else 1.0,
        "fp_innocent": fp_innocent,
        "median_delay_days": median(delays) if delays else None,
        "signals": len(drafts),
        "by_kind": {k: dict(v) for k, v in sorted(by_kind.items())},
        "variance": variance,
        "unmatched": [
            {"market": d.market, "kind": d.kind, "start": d.start.isoformat(), "score": round(d.score, 2)}
            for k, d in enumerate(drafts) if k not in matched_drafts
        ],
    }


def evaluate_leadership(world: World) -> dict:
    """Price-leadership edges on a world from `synthetic.plant_leadership`: is the planted leader the top leader of
    its market, how many planted followers are found, and how many edges appear that were not planted. Edges in
    other markets are split by what the market holds: an innocent common move (dollar shock, seasonal rise),
    a planted cartel scenario, or nothing."""
    betas = {m.code: m.fx_beta for m in catalog.load()}
    rates = [world.usd[d] for d in world.days]
    planted = world.leadership[0] if world.leadership else None
    cartel = {sc.market for sc in world.scenarios}
    innocent = {sc.market for sc in world.innocent}
    out = {
        "planted": int(planted is not None), "leader_found": 0, "followers_planted": 0, "followers_found": 0,
        "extra_in_planted": 0, "markets": 0, "false_innocent": 0, "false_cartel": 0, "false_quiet": 0, "lags": [],
    }
    for code, panel in panels(world).items():
        res = leaders.analyse(panel, rates, betas.get(code, 0.3))
        if planted is not None and code == planted.market:
            lead, fol = planted.members[0], set(planted.members[1:])
            top = res.leaders()
            out["leader_found"] = int(bool(top) and top[0]["seller"] == lead)
            out["followers_planted"] = len(fol)
            mine = [e for e in res.edges if e.leader == lead and e.follower in fol]
            out["followers_found"] = len(mine)
            out["extra_in_planted"] = len(res.edges) - len(mine)
            out["lags"] = [e.median_lag for e in mine]
            continue
        out["markets"] += 1
        key = "false_innocent" if code in innocent else "false_cartel" if code in cartel else "false_quiet"
        out[key] += len(res.edges)
    return out


WEEK_DROP, WEEK_RISE, WEEK_BASE = 0.8, 0.05, 4


def backtest_weekly(csv_path: Path | str) -> dict:
    """Withholding and price at week level: offered <= 0.8 x the trailing 4-week mean and price +5% w/w."""
    rows = []
    with open(csv_path, encoding="utf-8", newline="") as f:
        for r in csv.DictReader(f):
            if not (r.get("source_url") or "").strip():
                raise ValueError(f"week {r.get('week_start')} has no source_url")
            rows.append(
                {
                    "week_start": date.fromisoformat(r["week_start"].strip()),
                    "price": float(r["avg_price_uzs_t"]),
                    "offered": float(r["offered_t"]),
                    "sold": float(r["sold_t"]) if (r.get("sold_t") or "").strip() else None,
                    "source_url": r["source_url"].strip(),
                }
            )
    rows.sort(key=lambda r: r["week_start"])
    first = None
    for i, r in enumerate(rows):
        r["signal"] = False
        if i < WEEK_BASE:
            continue
        base = mean(x["offered"] for x in rows[i - WEEK_BASE : i])
        rise = r["price"] / rows[i - 1]["price"] - 1
        r["offered_ratio"] = round(r["offered"] / base, 3) if base else None
        r["price_change"] = round(rise, 3)
        if base and r["offered"] <= WEEK_DROP * base and rise >= WEEK_RISE:
            r["signal"] = True
            first = first or r["week_start"].isoformat()
    return {"first_signal_week": first, "rows": [{**r, "week_start": r["week_start"].isoformat()} for r in rows]}
