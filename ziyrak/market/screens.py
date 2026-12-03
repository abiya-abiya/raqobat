"""Explainable screens for collusion and abuse of dominance on a daily market panel.

Every screen works on factor-adjusted prices (see factors.adjust), fires on a rule a person can check
by hand, and keeps the numbers behind it in `evidence`. A screen is a lead for the inspector, not a
finding: the inspector confirms or rejects it.

Window ends use the median of three days, so a single odd quote neither starts nor ends a signal.
"""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass, field, replace
from datetime import date
from math import exp, log
from statistics import mean, median, pstdev

from . import imhof, lawmap
from .factors import adjust
from .series import Panel

KINDS: dict[str, dict] = {
    "parallel_price": {"label": "Parallel narx", "law_refs": ["competition:19", "competition:29"]},
    "price_rigidity": {"label": "Narx qotişi", "law_refs": ["competition:29"]},
    "supply_withholding": {"label": "Hajmni uşlab qoliş", "law_refs": ["competition:19"]},
    "dominant_spike": {"label": "Ustun mavqe narxi", "law_refs": ["competition:11", "competition:18"]},
    "pass_through": {"label": "Çakana narx asimmetriyasi", "law_refs": ["competition:19", "competition:11"]},
    "variance_screen": {"label": "Statistik ekran (Imhof)", "law_refs": ["competition:19", "competition:29"]},
}

# parallel_price
PAR_WINDOW, PAR_MIN_RISE, PAR_SHARE, PAR_VOL_SHARE, MIN_SELLERS = 5, 0.05, 0.7, 0.65, 3
# price_rigidity
RIG_WINDOW, RIG_BASE, RIG_RATIO, RIG_MIN_RISE = 10, 30, 0.4, 0.03
# supply_withholding
WH_WINDOW, WH_BASE, WH_RATIO, WH_SELL_THROUGH, WH_MIN_RISE = 10, 30, 0.7, 0.9, 0.05
# dominant_spike
DOM_SHARE, DOM_WINDOW, DOM_MIN_RISE, DOM_BASE = 0.4, 10, 0.10, 30  # art. 13: 40% is dominance
# pass_through
PT_WINDOW, PT_LAG, PT_DROP, PT_RETAIL_MOVE = 14, 7, -0.05, -0.01
# trading days of history before the first screen (parallel price) and every screen can fire
FIRST_SCREEN_DAYS = PAR_WINDOW + 3
ALL_SCREENS_DAYS = max(RIG_WINDOW + RIG_BASE, WH_WINDOW + WH_BASE, DOM_WINDOW + DOM_BASE) + 1
GROUP_BOOST = 1.15


@dataclass
class SignalDraft:
    market: str
    kind: str
    start: date
    end: date
    score: float
    sellers: list[str]
    evidence: dict = field(default_factory=dict)
    law_refs: list[str] = field(default_factory=list)
    scope: str = ""  # a region for pass_through, empty otherwise
    span: tuple[int, int] = (0, 0)  # day indexes, for merging


def _end(vals: list[float | None], i: int) -> float | None:
    """Median of the last three known values at or before day i (within three days)."""
    got = [v for v in vals[max(0, i - 2) : i + 1] if v is not None]
    return median(got) if got else None


def _change(vals: list[float | None], i0: int, i1: int) -> float | None:
    a, b = _end(vals, i0), _end(vals, i1)
    if a is None or b is None or a <= 0:
        return None
    return b / a - 1


def _r(x: float, nd: int = 4) -> float:
    return round(float(x), nd)


def _index(adj: dict[str, list[float | None]], offered: dict[str, list[float]], n: int) -> list[float | None]:
    """A chained market index: each day moves by the volume-weighted mean log change of the sellers
    quoting both then and within the last three days. A big seller skipping a day does not move it."""
    out: list[float | None] = []
    last: dict[str, tuple[float, int]] = {}
    level: float | None = None
    for i in range(n):
        num = den = 0.0
        present = False
        for s, vals in adj.items():
            v = vals[i]
            if v is None or v <= 0:
                continue
            present = True
            prev = last.get(s)
            if prev and i - prev[1] <= 3:
                w = offered[s][i] or 1.0
                num += w * log(v / prev[0])
                den += w
            last[s] = (v, i)
        if present and level is None:
            level = 1.0
        elif den:
            level *= exp(num / den)
        out.append(level if present else None)
    return out


def _draft(panel: Panel, kind: str, i0: int, i1: int, score: float, sellers, evidence, scope="") -> SignalDraft:
    return SignalDraft(
        market=panel.market,
        kind=kind,
        start=panel.days[i0],
        end=panel.days[i1],
        score=max(0.0, min(1.0, score)),
        sellers=sorted(sellers),
        evidence={"window": [panel.days[i0].isoformat(), panel.days[i1].isoformat()], **evidence},
        law_refs=list(KINDS[kind]["law_refs"]),
        scope=scope,
        span=(i0, i1),
    )


def parallel_price(panel: Panel, adj) -> list[SignalDraft]:
    out = []
    for i in range(PAR_WINDOW + 2, len(panel.days)):
        i0 = i - PAR_WINDOW
        changes = {s: c for s in panel.sellers if (c := _change(adj[s], i0, i)) is not None}
        if len(changes) < MIN_SELLERS:
            continue
        rises = {s: c for s, c in changes.items() if c >= PAR_MIN_RISE}
        share = len(rises) / len(changes)
        # most sellers, or fewer sellers who hold most of the supply (in the propane case 12 of 31 colluded)
        vol = {s: sum(panel.offered[s][i0 : i + 1]) for s in changes}
        vol_share = sum(vol[s] for s in rises) / (sum(vol.values()) or 1.0)
        if len(rises) < MIN_SELLERS or (share < PAR_SHARE and vol_share < PAR_VOL_SHARE):
            continue
        share = max(share, vol_share)
        mid = median(rises.values())
        score = share * min(1.0, mid / 0.15)
        out.append(
            _draft(panel, "parallel_price", i0, i, score, rises, {
                "share": _r(share), "volume_share": _r(vol_share), "median_rise": _r(mid), "active": len(changes),
                "changes": {s: _r(c) for s, c in changes.items()},
            })
        )
    return out


def price_rigidity(panel: Panel, adj) -> list[SignalDraft]:
    n = len(panel.days)
    cv: list[float | None] = []
    for i in range(n):
        vals = [adj[s][i] for s in panel.sellers if adj[s][i] is not None]
        cv.append(pstdev(vals) / mean(vals) if len(vals) >= MIN_SELLERS and mean(vals) > 0 else None)
    idx = _index(adj, panel.offered, n)
    out = []
    for i in range(RIG_WINDOW + RIG_BASE, n):
        recent = [c for c in cv[i - RIG_WINDOW + 1 : i + 1] if c is not None]
        base = [c for c in cv[i - RIG_WINDOW - RIG_BASE + 1 : i - RIG_WINDOW + 1] if c is not None]
        if len(recent) < RIG_WINDOW // 2 or len(base) < RIG_BASE // 2:
            continue
        cv_now, cv_base = median(recent), median(base)
        rise = _change(idx, i - RIG_WINDOW, i)
        if cv_base <= 0 or rise is None or rise < RIG_MIN_RISE:
            continue
        ratio = cv_now / cv_base
        if ratio >= RIG_RATIO:
            continue
        score = (1 - ratio / RIG_RATIO) + 0.5
        active = [s for s in panel.sellers if adj[s][i] is not None]
        out.append(
            _draft(panel, "price_rigidity", i - RIG_WINDOW, i, score, active, {
                "cv_now": _r(cv_now), "cv_base": _r(cv_base), "cv_ratio": _r(ratio), "index_rise": _r(rise),
            })
        )
    return out


def supply_withholding(panel: Panel, adj) -> list[SignalDraft]:
    n = len(panel.days)
    total = [sum(panel.offered[s][i] for s in panel.sellers) for i in range(n)]
    idx = _index(adj, panel.offered, n)
    out = []
    for i in range(WH_WINDOW + WH_BASE, n):
        recent = sum(total[i - WH_WINDOW + 1 : i + 1])
        base_days = total[i - WH_WINDOW - WH_BASE + 1 : i - WH_WINDOW + 1]
        base = mean(base_days) * WH_WINDOW if base_days else 0
        if base <= 0:
            continue
        ratio = recent / base
        rise = _change(idx, i - WH_WINDOW, i)
        if ratio > WH_RATIO or rise is None or rise < WH_MIN_RISE:
            continue
        sold = sum(panel.sold[i - WH_WINDOW + 1 : i + 1]) if panel.sold else 0
        through = sold / recent if recent and sold else None
        if through is not None and through < WH_SELL_THROUGH:
            continue
        cutters = []
        for s in panel.sellers:
            own_recent = sum(panel.offered[s][i - WH_WINDOW + 1 : i + 1])
            own_base = mean(panel.offered[s][i - WH_WINDOW - WH_BASE + 1 : i - WH_WINDOW + 1]) * WH_WINDOW
            if own_base > 0 and own_recent <= own_base * WH_RATIO:
                cutters.append(s)
        score = (WH_RATIO - ratio) / 0.4 + 0.5
        out.append(
            _draft(panel, "supply_withholding", i - WH_WINDOW, i, score, cutters, {
                "volume_ratio": _r(ratio), "sell_through": None if through is None else _r(through),
                "index_rise": _r(rise), "offered_recent": _r(recent, 2), "offered_base": _r(base, 2),
            })
        )
    return out


def dominant_spike(panel: Panel, adj) -> list[SignalDraft]:
    n = len(panel.days)
    out = []
    for i in range(DOM_WINDOW + 2, n):
        lo = max(0, i - DOM_BASE + 1)
        vol = {s: sum(panel.offered[s][lo : i + 1]) for s in panel.sellers}
        total = sum(vol.values())
        if total <= 0:
            continue
        top = max(vol, key=vol.get)
        share = vol[top] / total
        rise = _change(adj[top], i - DOM_WINDOW, i)
        if share < DOM_SHARE or rise is None or rise < DOM_MIN_RISE:
            continue
        out.append(
            _draft(panel, "dominant_spike", i - DOM_WINDOW, i, rise / 0.25, [top], {"share": _r(share), "rise": _r(rise)})
        )
    return out


def variance_screen(panel: Panel, adj) -> list[SignalDraft]:
    """The Imhof screens' classifier (imhof.py): fires when its probability holds above the threshold chosen on
    training worlds for several days in a row. Off when no trained model file exists."""
    model = imhof.load_model()
    if model is None:
        return []
    res = imhof.analyse(adj, panel.sellers, panel.days, model)
    prob, k, thr = res["probability"], model["streak_days"], model["threshold"]
    out = []
    for i in range(k - 1, len(panel.days)):
        win = prob[i - k + 1 : i + 1]
        if any(p is None or p < thr for p in win):
            continue
        shown = {s: {"recent": res["screens"][s]["recent"][i], "base_lo": res["screens"][s]["base_lo"][i], "base_hi": res["screens"][s]["base_hi"][i]} for s in imhof.SCREENS}
        out.append(
            _draft(panel, "variance_screen", i - k + 1, i, mean(win), panel.active(i), {
                "probability": _r(mean(win), 3), "threshold": thr, "streak_days": k, "drivers": res["drivers"][i], "screens": shown,
            })
        )
    return out


def pass_through(panel: Panel, adj, rates: list[float], beta: float) -> list[SignalDraft]:
    if not panel.retail:
        return []
    n = len(panel.days)
    idx = _index(adj, panel.offered, n)
    out = []
    for region, prices in panel.retail.items():
        radj = adjust(prices, rates, beta)
        for i in range(PT_WINDOW + PT_LAG + 2, n):
            # wholesale over a window that ends a lag ago, against retail since that window began:
            # a shop may answer a cost change any time within the lag, so retail is measured from its
            # highest point while the cost was still high
            i0 = i - PT_WINDOW
            drop = _change(idx, i0 - PT_LAG, i - PT_LAG)
            if drop is None or drop > PT_DROP:
                continue
            before = [v for v in radj[i0 - PT_LAG : i0 + 1] if v is not None]
            now = _end(radj, i)
            if not before or now is None:
                continue
            move = now / max(before) - 1
            if move <= PT_RETAIL_MOVE:
                continue
            out.append(
                _draft(panel, "pass_through", i0, i, abs(drop) / 0.15, [], {
                    "region": region, "wholesale_change": _r(drop), "retail_change": _r(move), "lag_days": PT_LAG,
                }, scope=region)
            )
    return out


def _merge(drafts: list[SignalDraft]) -> list[SignalDraft]:
    """Overlapping or adjacent windows of one kind and scope become one signal over their span."""
    out: list[SignalDraft] = []
    groups: dict[tuple[str, str], list[SignalDraft]] = defaultdict(list)
    for d in drafts:
        groups[(d.kind, d.scope)].append(d)
    for items in groups.values():
        items.sort(key=lambda d: d.span)
        cur = best = first = items[0]
        for d in items[1:]:
            if d.span[0] <= cur.span[1] + 1:
                best = d if d.score > best.score else best
                cur = replace(
                    cur,
                    end=max(cur.end, d.end),
                    span=(cur.span[0], max(cur.span[1], d.span[1])),
                    sellers=sorted(set(cur.sellers) | set(d.sellers)),
                )
                continue
            out.append(_finish(cur, best, first))
            cur = best = first = d
        out.append(_finish(cur, best, first))
    return out


def _finish(span: SignalDraft, best: SignalDraft, first: SignalDraft) -> SignalDraft:
    """The merged window, the strongest window's numbers, and the day the screen first fired."""
    window = [span.start.isoformat(), span.end.isoformat()]
    evidence = {**best.evidence, "window": window, "peak": best.evidence["window"], "first_fired": first.end.isoformat()}
    return replace(span, score=best.score, evidence=evidence)


def _boost(d: SignalDraft, groups: dict[str, str]) -> SignalDraft:
    members: dict[str, list[str]] = defaultdict(list)
    for s in d.sellers:
        if s in groups:
            members[groups[s]].append(s)
    shared = {g: sorted(v) for g, v in members.items() if len(v) >= 2}
    if not shared:
        return d
    return replace(d, score=min(1.0, d.score * GROUP_BOOST), evidence={**d.evidence, "groups": shared})


def run_all(panel: Panel, rates: list[float], beta: float, groups: dict[str, str]) -> list[SignalDraft]:
    """Every screen on one panel; merged windows, the affiliation boost applied, strongest first."""
    if len(panel.days) < PAR_WINDOW + 3:
        return []
    adj = {s: adjust(panel.price[s], rates, beta) for s in panel.sellers}
    drafts = (
        parallel_price(panel, adj)
        + price_rigidity(panel, adj)
        + supply_withholding(panel, adj)
        + dominant_spike(panel, adj)
        + pass_through(panel, adj, rates, beta)
        + variance_screen(panel, adj)
    )
    merged = [_laws(_boost(d, groups), panel, groups) for d in _merge(drafts)]
    return sorted(merged, key=lambda d: (-d.score, d.start))


def _laws(d: SignalDraft, panel: Panel, groups: dict[str, str]) -> SignalDraft:
    """The articles this signal points to, from who is in it and how much of the market they hold."""
    i0, i1 = d.span
    volume = {s: sum(panel.offered[s][i0 : i1 + 1]) for s in panel.sellers}
    parties, share = lawmap.parties_and_share(d.sellers, volume, groups)
    if d.kind == "dominant_spike":
        share = max(share, d.evidence.get("share", 0.0))
    p = lawmap.pick(d.kind, parties, share)
    return replace(d, law_refs=p.refs, evidence={**d.evidence, **p.evidence()})
