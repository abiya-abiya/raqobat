"""The money side of the radar API: estimated harm per signal, per market and day by day in the replay.

The estimate itself is `ziyrak.market.harm` (framework-free); this module only feeds it stored panels and
frames and shapes the JSON. Everything is an estimate and is labelled as one by the clients.
"""

from __future__ import annotations

from ziyrak.market import factors, harm

from . import models as m
from . import replay
from .scan import _no_fetch, fx_dir, panel_for

TOTAL_KINDS = ("parallel_price", "price_rigidity", "supply_withholding", "dominant_spike", "variance_screen")


def market_total(panel, rates: list[float], market: m.Market, signals) -> dict | None:
    """Harm over the union of the windows of the market's price signals (a day in two signals counts once),
    for the whole market. Signals an inspector rejected are left out. None when there is no such signal."""
    pos = {d: i for i, d in enumerate(panel.days)}
    windows = []
    for s in signals:
        if s.kind not in TOTAL_KINDS or s.decision == "rejected":
            continue
        inside = [i for d, i in pos.items() if s.start <= d <= s.end]
        if inside:
            windows.append((min(inside), max(inside)))
    if not windows:
        return None
    return harm.estimate(panel, rates, market.fx_beta, windows, None, market.unit).to_dict()


def market_harm(market: m.Market) -> dict | None:
    """`market_total` for a stored market over its last 120 trading days."""
    panel, days, synthetic = panel_for(market, 120)
    if panel is None:
        return None
    return market_total(panel, rates_for(days, synthetic), market, list(market.signals.all()))


def rates_for(days: list, synthetic: bool) -> list[float]:
    got, _ = factors.usd_rates(days, fx_dir(synthetic), _no_fetch if synthetic else None)
    return [got[d] for d in days]


def alert_days(frames: list[dict], events: list[dict], table: dict | None) -> set[int]:
    """Frame indexes of the days on which an alert fired."""
    pos = {f["day"]: i for i, f in enumerate(frames)}
    return {pos[e["day"]] for e in events if e["day"] in pos and replay.is_alert(table, e["kind"], e["strength"])}


def track(code: str, frames: list[dict], events: list[dict], table: dict | None, rates: list[float], beta: float, unit: str) -> dict:
    """The running harm of one market's replay: cumulative low / central / high per frame."""
    panel = harm.frames_panel(code, frames)
    return harm.replay_track(panel, rates, beta, alert_days(frames, events, table), unit)


def wall_total(tracks: list[dict], n: int) -> dict:
    """The sum of the markets' running harm per day."""
    out = {k: [0] * n for k in ("cumulative", "low", "high")}
    for t in tracks:
        for k in out:
            out[k] = [a + b for a, b in zip(out[k], t[k])]
    notes = ["Har bozorning sanagichi alohida hisoblanadi (har birining ogohlantirish kunidan boshlab), jami ularning yiğindisi."]
    first = tracks[0]["assumptions"] if tracks else []
    return {**out, "total": out["cumulative"][-1] if n else 0, "method_label": harm.METHOD_LABEL, "assumptions": notes + first}
