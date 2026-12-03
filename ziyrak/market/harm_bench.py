"""The harm estimate (ziyrak.market.harm) against the truth the synthetic generator recorded.

A planted case is matched to its strongest signal of the same market and kind, as in `bench.evaluate`; the estimate
and the truth cover that signal's window. Retail cases have no volume and are counted, not estimated.
Innocent events (currency shock, seasonal rise) are also run through the method as if a signal stood there, to see
how much harm it would put on them, and any signal that really fired near one is listed.
"""

from __future__ import annotations

from statistics import mean, median

from . import bench, catalog, harm, screens
from .groups import affiliation_groups
from .synthetic import World


def _true_harm(world: World, code: str, panel, i0: int, i1: int) -> float:
    """What buyers really overpaid in the window: the planted per-unit overcharge times the units sold."""
    over = world.overcharge.get(code, [])
    return sum(over[i] * panel.sold[i] for i in range(i0, min(i1, len(over) - 1) + 1))


def evaluate(world: World) -> dict:
    betas = {m.code: m.fx_beta for m in catalog.load()}
    rates = [world.usd[d] for d in world.days]
    groups = affiliation_groups(world.registry)
    pans = bench.panels(world)
    pos = {d: i for i, d in enumerate(world.days)}
    drafts = {code: screens.run_all(p, rates, betas.get(code, 0.3), groups) for code, p in pans.items()}
    cases, skipped = [], 0
    for sc in world.scenarios:
        if sc.kind in harm.NO_VOLUME_KINDS:
            skipped += 1
            continue
        panel = pans[sc.market]
        found = [
            d for d in drafts.get(sc.market, [])
            if d.kind == sc.kind and pos[d.end] >= sc.start_day and pos[d.start] <= sc.start_day + bench.DETECT_WITHIN
            and (not sc.members or set(sc.members) & set(d.sellers))
        ]
        if not found:
            cases.append({"market": sc.market, "kind": sc.kind, "found": False})
            continue
        d = max(found, key=lambda x: x.score)
        h = harm.for_signal(panel, rates, betas.get(sc.market, 0.3), d.kind, d.span, d.sellers)
        truth = _true_harm(world, sc.market, panel, *d.span)
        cases.append(
            {
                "market": sc.market, "kind": sc.kind, "found": True, "status": h.status, "low": h.low, "central": h.central,
                "high": h.high, "truth": truth,
                "error": abs(h.central - truth) / truth if truth > 0 else None,
                "inside": h.low <= truth <= h.high,
                "signed_error": (h.central - truth) / truth if truth > 0 else None,
            }
        )
    planted_markets = {sc.market for sc in world.scenarios}
    innocent = []
    for ev in world.innocent:
        panel = pans.get(ev.market)
        if panel is None or ev.market in planted_markets:  # a planted market has real harm in the same days
            continue
        end = min(len(world.days) - 1, ev.start_day + bench.INNOCENT_SPAN)
        h = harm.estimate(panel, rates, betas.get(ev.market, 0.3), [(ev.start_day, end)])
        innocent.append({"kind": ev.kind, "market": ev.market, "status": h.status, "central": h.central, "pct": h.overcharge_pct})
    fired = []
    for ev in world.innocent:
        for d in drafts.get(ev.market, []):
            if ev.market not in planted_markets and ev.start_day <= pos[d.end] and pos[d.start] <= ev.start_day + bench.INNOCENT_SPAN:
                h = harm.for_signal(pans[ev.market], rates, betas.get(ev.market, 0.3), d.kind, d.span, d.sellers)
                fired.append({"kind": ev.kind, "market": ev.market, "central": h.central})
    return {"cases": cases, "retail_skipped": skipped, "innocent": innocent, "innocent_fired": fired}


def summarize(runs: list[dict]) -> dict:
    """Pool the per-world results into the figures the benchmark page reports."""
    cases = [c for r in runs for c in r["cases"]]
    est = [c for c in cases if c["found"] and c["status"] == "ok" and c["error"] is not None]
    by_kind: dict[str, dict] = {}
    for k in sorted({c["kind"] for c in est}):
        sub = [c for c in est if c["kind"] == k]
        by_kind[k] = {
            "n": len(sub),
            "median_abs_error": round(median(c["error"] for c in sub), 3),
            "inside": round(mean(c["inside"] for c in sub), 3),
            "median_signed_error": round(median(c["signed_error"] for c in sub), 3),
        }
    innocent = [i for r in runs for i in r["innocent"]]
    by_inn: dict[str, dict] = {}
    for k in sorted({i["kind"] for i in innocent}):
        sub = [i for i in innocent if i["kind"] == k]
        by_inn[k] = {
            "n": len(sub),
            "none_share": round(mean(i["status"] == "none" for i in sub), 3),
            "median_pct": round(median(i["pct"] for i in sub), 4),
            "max_pct": round(max(i["pct"] for i in sub), 4),
        }
    return {
        "planted": len(cases),
        "found": sum(c["found"] for c in cases),
        "estimated": len(est),
        "retail_skipped": sum(r["retail_skipped"] for r in runs),
        "median_abs_error": round(median(c["error"] for c in est), 3) if est else None,
        "median_signed_error": round(median(c["signed_error"] for c in est), 3) if est else None,
        "inside_range": round(mean(c["inside"] for c in est), 3) if est else None,
        "by_kind": by_kind,
        "innocent": by_inn,
        "innocent_fired": sum(len(r["innocent_fired"]) for r in runs),
        "innocent_fired_harm": sum(1 for r in runs for f in r["innocent_fired"] if f["central"] > 0),
    }
