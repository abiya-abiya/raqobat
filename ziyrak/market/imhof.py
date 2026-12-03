"""Imhof-style statistical screens on a daily market panel, and a small classifier on top of them.

Competition authorities (Swiss COMCO; D. Imhof, SES Working Paper 484, 2017; Huber & Imhof, 2019, "Machine
learning with screens for detecting bid-rigging cartels", Int. J. Industrial Organization) read collusion off the
distribution of competitors' prices. Under a cartel the spread falls (lower coefficient of variation, CV), the
distribution becomes peaked (higher kurtosis), and the gap between the two lowest prices relative to the rest
shows cover pricing. Huber & Imhof feed such screens into a classifier; this module does the same in pure Python.

Per market and trading day, across the sellers' factor-adjusted prices (see factors.adjust):

- cv: sample standard deviation / mean (needs 2 prices);
- spread: (max - min) / min (2 prices);
- kurtosis: m4 / m2^2 of the prices, 3 for a normal law (4 prices; None when all prices are equal);
- skewness: m3 / m2^1.5 (3 prices; None when all prices are equal);
- rel_distance: (second lowest - lowest) / sample standard deviation of all prices but the lowest
  (3 prices, so that the "others" are at least two; None when those others are all equal);
- sellers: how many prices the day has.

A screen that is not defined for a day (too few sellers, zero variance) is None, never a made-up number.

Features for the classifier are, per screen, the change of the median over the last RECENT days against the
median of the BASELINE days before them (log ratio for CV and spread, difference for the rest). The logistic
regression is trained by gradient descent on standardized features with an L2 penalty; every output carries
the coefficient x standardized value of each feature, so the probability can be explained.
The probability is a screen's lead for the inspector, not a finding, and it is only as good as the synthetic
worlds it was trained on.
"""

from __future__ import annotations

import json
import random
from collections.abc import Sequence
from functools import lru_cache
from math import exp, log
from pathlib import Path
from statistics import mean, median

RECENT = 10  # days of the rolling window
BASELINE = 30  # days before it, the reference
MIN_KNOWN = 0.5  # share of a window's days that must have the screen defined
EPS = 1e-3  # keeps log ratios finite when a CV or spread collapses to zero

SCREENS = ("cv", "spread", "kurtosis", "skewness", "rel_distance")
LOG_SCREENS = {"cv", "spread"}  # compared as log ratios; the others as differences
# The model takes the changes only. A first fit on levels too leaned on market structure (some markets simply have
# a wider spread) and caught fewer planted cartels at zero false alarms on the held-out worlds (10 of 24 against 15).
FEATURES = tuple(f"{s}_change" for s in SCREENS)
LABELS = {
    "cv": "Variatsiya koeffitsiyenti (CV)",
    "spread": "Narx tarqoqligi",
    "kurtosis": "Eksess (kurtosis)",
    "skewness": "Assimetriya (skewness)",
    "rel_distance": "Nisbiy masofa",
}
FEATURE_LABELS = {f"{s}_change": f"{LABELS[s]}: bazaga nisbatan özgariş" for s in SCREENS}
DEFAULT_MODEL = Path(__file__).resolve().parents[2] / "data" / "radar" / "imhof_model.json"


# ------------------------------------------------------------ the day's screens (pure, hand-checkable)


def _sd(vals: Sequence[float]) -> float:
    m = sum(vals) / len(vals)
    return (sum((v - m) ** 2 for v in vals) / (len(vals) - 1)) ** 0.5


def day_screens(prices: Sequence[float]) -> dict:
    """The five screens for one day's prices (None where not defined) and the number of sellers."""
    vals = sorted(p for p in prices if p is not None and p > 0)
    n = len(vals)
    out: dict = {s: None for s in SCREENS}
    out["sellers"] = n
    if n < 2:
        return out
    m = sum(vals) / n
    out["cv"] = _sd(vals) / m
    out["spread"] = (vals[-1] - vals[0]) / vals[0]
    m2 = sum((v - m) ** 2 for v in vals) / n
    if n >= 3 and m2 > 1e-18 * m * m:
        out["skewness"] = (sum((v - m) ** 3 for v in vals) / n) / m2**1.5
        if n >= 4:
            out["kurtosis"] = (sum((v - m) ** 4 for v in vals) / n) / m2**2
        others = _sd(vals[1:])
        if others > 1e-12 * m:
            out["rel_distance"] = (vals[1] - vals[0]) / others
    return out


def screen_series(adj: dict[str, list[float | None]], sellers: Sequence[str], n_days: int) -> dict[str, list]:
    """Per screen, one value per trading day (None when undefined), plus the seller counts."""
    cols: dict[str, list] = {s: [] for s in (*SCREENS, "sellers")}
    for i in range(n_days):
        row = day_screens([adj[s][i] for s in sellers])
        for k in cols:
            cols[k].append(row[k])
    return cols


# ------------------------------------------------------------ rolling features


def _quantile(vals: list[float], q: float) -> float:
    v = sorted(vals)
    pos = q * (len(v) - 1)
    lo = int(pos)
    hi = min(lo + 1, len(v) - 1)
    return v[lo] + (v[hi] - v[lo]) * (pos - lo)


def _known(vals: Sequence, lo: int, hi: int) -> list[float]:
    return [v for v in vals[max(0, lo) : hi + 1] if v is not None]


def rolling(series: Sequence[float | None], recent: int | None = None, base: int | None = None) -> dict[str, list]:
    """Per day: the recent median, the baseline median and its quartile band; None where too few days are known."""
    recent, base = recent or RECENT, base or BASELINE
    out: dict[str, list] = {k: [] for k in ("recent", "base", "base_lo", "base_hi")}
    for i in range(len(series)):
        r = _known(series, i - recent + 1, i)
        b = _known(series, i - recent - base + 1, i - recent) if i - recent - base + 1 >= 0 else []
        ok_r = len(r) >= max(1, int(recent * MIN_KNOWN))
        ok_b = len(b) >= max(1, int(base * MIN_KNOWN))
        out["recent"].append(median(r) if ok_r else None)
        out["base"].append(median(b) if ok_b else None)
        out["base_lo"].append(_quantile(b, 0.25) if ok_b else None)
        out["base_hi"].append(_quantile(b, 0.75) if ok_b else None)
    return out


def _change(name: str, recent: float, base: float) -> float:
    if name in LOG_SCREENS:
        return log((max(recent, 0.0) + EPS) / (max(base, 0.0) + EPS))
    return recent - base


def features(cols: dict[str, list]) -> tuple[list[dict | None], dict[str, dict]]:
    """Per day a feature dict (None until CV and spread have a recent and a baseline value) and the rolling parts.
    A shape screen without enough defined days (equal prices, few sellers) counts as no change, not as a gap."""
    roll = {s: rolling(cols[s]) for s in SCREENS}
    out: list[dict | None] = []
    for i in range(len(cols["cv"])):
        row: dict[str, float] = {}
        for s in SCREENS:
            r, b = roll[s]["recent"][i], roll[s]["base"][i]
            if r is None or b is None:
                if s in LOG_SCREENS:  # CV and spread exist whenever two sellers quote: without them the day has no features
                    row = {}
                    break
                row[f"{s}_level"], row[f"{s}_change"] = 0.0, 0.0  # a shape that is undefined (equal prices) says nothing
                continue
            row[f"{s}_level"] = r
            row[f"{s}_change"] = _change(s, r, b)
        out.append(row or None)
    return out, roll


# ------------------------------------------------------------ the classifier


def _sigmoid(z: float) -> float:
    if z >= 0:
        return 1.0 / (1.0 + exp(-z))
    e = exp(z)
    return e / (1.0 + e)


def fit_logistic(
    rows: list[list[float]], labels: list[int], l2: float = 0.01, lr: float = 0.5, iterations: int = 300
) -> tuple[list[float], float]:
    """Full-batch gradient descent on the class-balanced log loss with an L2 penalty on the weights.
    Rows must be standardized. Starts from zero, so the result is deterministic."""
    n, d = len(rows), len(rows[0])
    pos = sum(labels)
    neg = n - pos
    wp = n / (2 * pos) if pos else 1.0
    wn = n / (2 * neg) if neg else 1.0
    w, b = [0.0] * d, 0.0
    for _ in range(iterations):
        gw, gb = [0.0] * d, 0.0
        for x, y in zip(rows, labels):
            p = _sigmoid(b + sum(wi * xi for wi, xi in zip(w, x)))
            e = (p - y) * (wp if y else wn)
            gb += e
            for j in range(d):
                gw[j] += e * x[j]
        w = [wi - lr * (g / n + l2 * wi) for wi, g in zip(w, gw)]
        b -= lr * gb / n
    return w, b


def standardizer(rows: list[list[float]]) -> tuple[list[float], list[float]]:
    d = len(rows[0])
    means = [mean(r[j] for r in rows) for j in range(d)]
    stds = []
    for j in range(d):
        var = mean((r[j] - means[j]) ** 2 for r in rows)
        stds.append(var**0.5 if var > 1e-18 else 1.0)
    return means, stds


def vector(row: dict, model: dict) -> list[float]:
    return [(row[f] - m) / s for f, m, s in zip(model["features"], model["means"], model["stds"])]


def predict(model: dict, row: dict, top: int = 3) -> tuple[float, list[dict]]:
    """Probability and the features that pushed it up (coefficient x standardized value, largest first)."""
    z = vector(row, model)
    parts = [w * x for w, x in zip(model["weights"], z)]
    p = _sigmoid(model["bias"] + sum(parts))
    ranked = sorted(zip(model["features"], parts, [row[f] for f in model["features"]]), key=lambda t: -t[1])
    drivers = [
        {"feature": f, "label": FEATURE_LABELS.get(f, f), "push": round(c, 3), "value": round(v, 4)}
        for f, c, v in ranked[:top]
        if c > 0
    ]
    return p, drivers


def alarm_runs(probs: Sequence[float | None], threshold: float, streak: int) -> list[tuple[int, int]]:
    """(first day, last day) of every run of at least `streak` days with probability >= threshold."""
    runs, start = [], None
    for i, p in enumerate([*probs, None]):
        if p is not None and p >= threshold:
            start = i if start is None else start
        else:
            if start is not None and i - start >= streak:
                runs.append((start, i - 1))
            start = None
    return runs


# ------------------------------------------------------------ model file


def load_model(path: Path | str | None = None) -> dict | None:
    """The saved model, or None when there is none (the screen is then off, not guessed)."""
    p = Path(path) if path else DEFAULT_MODEL
    try:
        return _load(str(p), p.stat().st_mtime_ns)
    except (OSError, ValueError):
        return None


@lru_cache(maxsize=8)
def _load(path: str, _stamp: int) -> dict:
    model = json.loads(Path(path).read_text(encoding="utf-8"))
    if list(model.get("features", [])) != list(FEATURES):
        raise ValueError("imhof model does not match the feature list: retrain it")
    return model


def analyse(adj: dict[str, list[float | None]], sellers: Sequence[str], days: Sequence, model: dict | None) -> dict:
    """Everything the market page and the signal need: screens, baseline bands, probability, drivers, alarms."""
    n = len(days)
    cols = screen_series(adj, sellers, n)
    feats, roll = features(cols)
    prob: list[float | None] = [None] * n
    drivers: list[list[dict]] = [[] for _ in range(n)]
    if model:
        for i, row in enumerate(feats):
            if row is not None:
                prob[i], drivers[i] = predict(model, row)
    rnd = lambda v: None if v is None else round(v, 4)  # noqa: E731
    out = {
        "days": [d.isoformat() for d in days],
        "sellers": cols["sellers"],
        "screens": {
            s: {
                "label": LABELS[s],
                "value": [rnd(v) for v in cols[s]],
                "recent": [rnd(v) for v in roll[s]["recent"]],
                "base_lo": [rnd(v) for v in roll[s]["base_lo"]],
                "base_hi": [rnd(v) for v in roll[s]["base_hi"]],
            }
            for s in SCREENS
        },
        "probability": [rnd(p) for p in prob],
        "drivers": drivers,
        "threshold": model["threshold"] if model else None,
        "streak_days": model["streak_days"] if model else None,
        "alarms": [],
        "model": None,
    }
    if model:
        out["alarms"] = [
            {"start": days[a].isoformat(), "end": days[b].isoformat()}
            for a, b in alarm_runs(prob, model["threshold"], model["streak_days"])
        ]
        out["model"] = {"trained_on": model.get("training", {}).get("note", ""), "synthetic": True}
    return out


# ------------------------------------------------------------ helper for training: a deterministic subsample


def subsample(rows: list, keep: float, seed: int) -> list:
    rng = random.Random(seed)
    return [r for r in rows if rng.random() < keep]
