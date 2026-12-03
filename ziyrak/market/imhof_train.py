"""Train the Imhof-screen classifier on synthetic worlds.

Label of a market-day: 1 inside a planted coordinated scenario (a cartel kind, from the day it starts), else 0.
Innocent events (dollar shock, seasonal rise), the dominant seller and the retail gap are all label 0.

Two disjoint seed sets, both disjoint from the benchmark seeds: the weights are fitted on `fit_seeds`, and the
alarm threshold is chosen on `threshold_seeds` (worlds the weights have not seen). The benchmark never takes part.
"""

from __future__ import annotations

from datetime import date

from . import bench, catalog, imhof, synthetic
from .factors import adjust

FIT_SEEDS = list(range(1001, 1013))
THRESHOLD_SEEDS = list(range(1013, 1021))
END = date(2026, 11, 30)
COORDINATED_KINDS = {"parallel_price", "price_rigidity", "supply_withholding"}
STREAK = 5
GRID = [round(0.5 + 0.025 * k, 3) for k in range(0, 19)]  # 0.50 .. 0.95
FIT_DAY_STEP = 2  # every second day: neighbouring days are nearly the same row
L2, LR, ITERATIONS = 0.01, 0.5, 300


def world_rows(world) -> list[dict]:
    """Per market with at least one feature day: its day features, and the label of every day."""
    betas = {m.code: m.fx_beta for m in catalog.load()}
    rates = [world.usd[d] for d in world.days]
    start: dict[str, int] = {}
    for sc in world.scenarios:
        if sc.kind in COORDINATED_KINDS:
            start[sc.market] = min(start.get(sc.market, sc.start_day), sc.start_day)
    out = []
    for code, panel in bench.panels(world).items():
        adj = {s: adjust(panel.price[s], rates, betas.get(code, 0.3)) for s in panel.sellers}
        feats, _ = imhof.features(imhof.screen_series(adj, panel.sellers, len(panel.days)))
        labels = [1 if code in start and i >= start[code] else 0 for i in range(len(panel.days))]
        out.append({"market": code, "feats": feats, "labels": labels, "planted": code in start, "start": start.get(code)})
    return out


def _worlds(seeds: list[int], days: int, markets: int) -> list[list[dict]]:
    return [world_rows(synthetic.generate(seed=s, days=days, end=END, markets=markets)) for s in seeds]


def _flat(worlds: list[list[dict]], step: int) -> tuple[list[dict], list[int]]:
    rows, labels = [], []
    for w in worlds:
        for m in w:
            for i, f in enumerate(m["feats"]):
                if f is not None and i % step == 0:
                    rows.append(f)
                    labels.append(m["labels"][i])
    return rows, labels


def alarm_counts(worlds: list[list[dict]], model: dict, threshold: float, streak: int | None = None) -> dict:
    """On worlds with known labels: planted markets caught, planted markets in all, and runs that touch no planted window."""
    streak = streak or model["streak_days"]
    caught = planted = false_runs = 0
    for w in worlds:
        for m in w:
            probs = [imhof.predict(model, f)[0] if f else None for f in m["feats"]]
            runs = imhof.alarm_runs(probs, threshold, streak)
            if m["planted"]:
                planted += 1
                good = [r for r in runs if r[1] >= m["start"]]
                caught += bool(good)
                false_runs += len(runs) - len(good)
            else:
                false_runs += len(runs)
    return {"caught": caught, "planted": planted, "false_runs": false_runs}


def choose_threshold(worlds: list[list[dict]], model: dict) -> tuple[float, dict]:
    """The grid value with no false alarm run and the most planted markets caught (the higher one on a tie);
    when every value has false alarms, the one with the fewest, then the most caught."""
    table = {t: alarm_counts(worlds, model, t) for t in GRID}
    clean = [t for t in GRID if table[t]["false_runs"] == 0]
    if clean:
        best = max(clean, key=lambda t: (table[t]["caught"], t))
    else:
        best = min(GRID, key=lambda t: (table[t]["false_runs"], -table[t]["caught"], -t))
    return best, {str(t): table[t] for t in GRID}


def train(
    fit_seeds: list[int] | None = None, threshold_seeds: list[int] | None = None, days: int = 120, markets: int = 24,
    streak: int | None = None,
) -> dict:
    streak = streak or STREAK
    fit_seeds = fit_seeds or FIT_SEEDS
    threshold_seeds = threshold_seeds or THRESHOLD_SEEDS
    fit_worlds = _worlds(fit_seeds, days, markets)
    rows, labels = _flat(fit_worlds, FIT_DAY_STEP)
    matrix = [[r[f] for f in imhof.FEATURES] for r in rows]
    means, stds = imhof.standardizer(matrix)
    z = [[(v - m) / s for v, m, s in zip(r, means, stds)] for r in matrix]
    weights, bias = imhof.fit_logistic(z, labels, L2, LR, ITERATIONS)
    model = {
        "version": 1,
        "features": list(imhof.FEATURES),
        "weights": [round(w, 6) for w in weights],
        "bias": round(bias, 6),
        "means": [round(m, 8) for m in means],
        "stds": [round(s, 8) for s in stds],
        "windows": {"recent": imhof.RECENT, "baseline": imhof.BASELINE},
        "streak_days": streak,
        "threshold": 0.8,
    }
    held = _worlds(threshold_seeds, days, markets)
    model["threshold"], grid = choose_threshold(held, model)
    model["training"] = {
        "note": "Sintetik dunyolarda öqitilgan; haqiqiy kelişuvlarda sinalmagan",
        "synthetic": True,
        "fit_seeds": [fit_seeds[0], fit_seeds[-1]],
        "threshold_seeds": [threshold_seeds[0], threshold_seeds[-1]],
        "world": {"days": days, "markets": markets},
        "rows": len(rows),
        "positives": sum(labels),
        "l2": L2,
        "learning_rate": LR,
        "iterations": ITERATIONS,
        "labels": "inside a planted coordinated scenario (" + ", ".join(sorted(COORDINATED_KINDS)) + ") from its start day",
        "threshold_grid": grid,
    }
    return model
