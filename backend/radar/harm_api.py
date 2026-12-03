"""The money side of the radar API: estimated harm per signal, per market and day by day in the replay.

The estimate itself is `ziyrak.market.harm` (framework-free); this module only feeds it stored panels and
frames and shapes the JSON. Everything is an estimate and is labelled as one by the clients.
"""

from __future__ import annotations

from ziyrak.market import factors, harm

from . import models as m
from . import replay
from .scan import _no_fetch, fx_dir, segment_rates, segments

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


def market_harm(market: m.Market, days: int = 120, signals=None) -> dict | None:
    """`market_total` for a stored market over its last trading days. A mixed market is estimated on its real part
    and, when that part has no price signal, on its synthetic history; never on both together. The answer says
    which: "part" and "synthetic"."""
    segs = segments(market, days)
    signals = list(market.signals.all()) if signals is None else list(signals)
    for seg in reversed(segs):  # the real part first
        rates, _ = segment_rates(seg)
        lo, hi = seg.days[0], seg.days[-1]
        own = [s for s in signals if not seg.mixed or (s.start >= lo and s.end <= hi)]
        res = market_total(seg.panel, rates, market, own)
        if res:
            return {**res, "part": seg.part, "synthetic": seg.synthetic}
    return None


def rates_for(days: list, synthetic: bool) -> list[float]:
    got, _ = factors.usd_rates(days, fx_dir(synthetic), _no_fetch if synthetic else None)
    return [got[d] for d in days]


def alert_days(frames: list[dict], events: list[dict], table: dict | None) -> set[int]:
    """Frame indexes of the days on which an alert fired."""
    pos = {f["day"]: i for i, f in enumerate(frames)}
    return {pos[e["day"]] for e in events if e["day"] in pos and replay.is_alert(table, e["kind"], e["strength"])}


SYNTHETIC_PART_NOTE = "Sintetik tarix kunlariga zarar hisoblanmaydi: sanagich faqat haqiqiy maʼlumot kunlaridan boshlanadi."


def track(
    code: str, frames: list[dict], events: list[dict], table: dict | None, rates: list[float], beta: float, unit: str,
    cut: int | None = None,
) -> dict:
    """The running harm of one market's replay: cumulative low / central / high per frame.

    `cut`: the frame index where the real data of a mixed market starts. Harm is counted on the real part only;
    the synthetic history before it stays at zero, so no run, baseline or total spans the boundary and no invented
    money is added to a real figure."""
    if not cut or not 0 < cut < len(frames):
        panel = harm.frames_panel(code, frames)
        return harm.replay_track(panel, rates, beta, alert_days(frames, events, table), unit)
    real = frames[cut:]
    out = harm.replay_track(harm.frames_panel(code, real), rates[cut:], beta, alert_days(real, events, table), unit)
    for k in ("cumulative", "low", "high"):
        out[k] = [0] * cut + out[k]
    return {**out, "boundary": cut, "assumptions": [SYNTHETIC_PART_NOTE, *out["assumptions"]]}


def wall_total(tracks: list[dict], n: int) -> dict:
    """The sum of the markets' running harm per day."""
    out = {k: [0] * n for k in ("cumulative", "low", "high")}
    for t in tracks:
        for k in out:
            out[k] = [a + b for a, b in zip(out[k], t[k])]
    notes = ["Har bozorning sanagichi alohida hisoblanadi (har birining ogohlantirish kunidan boshlab), jami ularning yiğindisi."]
    first = tracks[0]["assumptions"] if tracks else []
    return {**out, "total": out["cumulative"][-1] if n else 0, "method_label": harm.METHOD_LABEL, "assumptions": notes + first}
