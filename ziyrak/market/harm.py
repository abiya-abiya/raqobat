"""Estimated harm ("Taxminiy zarar"): what buyers may have overpaid in a signal's window, in so'm.

Method "before and during" (kursga tuzatilgan), in two sentences for a lawyer: take the market's price level in
the trading days before the signal window, move it through the window only with the dollar (by the market's
fx_beta, the same factor the screens use), and call that the but-for ("kartelsiz") price. The overcharge of a day
is the actual price minus the but-for price; harm is that overcharge times the volume sold that day, summed over
the window.

Details that matter:

- The price level is the chained market index of `screens._index` (a big seller skipping a day does not move it),
  FX-adjusted with `factors.adjust`. The overcharge share of a day is `1 - B / index_t`, applied to the day's actual
  price level, so the estimate is in so'm per unit of the market and does not depend on the index's arbitrary start.
- Low / central / high: central uses a 20-trading-day baseline. The range adds two things: baselines of 10 and 30
  days, and the but-for price wandering on its own by one standard deviation (the baseline's own day-to-day volatility
  of the index, grown with the square root of the days since the baseline, as a random walk does). It is a rough
  band for how loose the but-for price is, not a statistical confidence interval.
- Deals carry no seller on UZEX, so the sold volume is the market's. When a signal names sellers (parallel price,
  dominant seller) the price level is theirs and the harm is apportioned: it is multiplied by their share of the
  volume offered in the window. Other kinds use the whole market.
- Days in which the price is below the but-for price count with their negative sign (noise cancels), the total is
  floored at zero. No harm is reported (status "none", with the reason) when the window's price is not above the
  baseline, when there is no baseline, no sold volume, or no volume at all (retail signals).

Limits, stated in every result: costs other than the dollar (raw material, season, tax) are not controlled for and
no comparable markets are used, so a justified rise is counted as harm. The figure is an estimate to size a lead,
not proof, and no fine or legal rule is derived from it.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass, field
from math import exp, log, sqrt
from statistics import mean, pstdev

from .factors import adjust
from .screens import _index
from .series import Panel

METHOD = "before_after_fx"
METHOD_LABEL = "Oldin va keyin (kursga tuzatilgan)"
BASELINES = (10, 20, 30)  # trading days before the window; the middle one is the central estimate
MIN_BASELINE = 5  # known index days needed for a baseline to count
MARKET_LEVEL_KINDS = {"supply_withholding", "price_rigidity"}
SELLER_KINDS = {"parallel_price", "dominant_spike"}
NO_VOLUME_KINDS = {"pass_through"}

LIMITS = (
    "Dollardan boşqa xarajatlar (xomaşyo, mavsum, soliq) hisobga olinmagan va boşqa bozorlar bilan solişturilmadi: "
    "asosli narx ösişi ham zarar sifatida sanalişi mumkin."
)


@dataclass
class Harm:
    """A harm estimate. All sums are in UZS; `unit` is the market's unit (per tonne, per litre, ...)."""

    status: str  # "ok" or "none"
    method: str = METHOD
    method_label: str = METHOD_LABEL
    low: float = 0.0
    central: float = 0.0
    high: float = 0.0
    overcharge_pct: float = 0.0  # central: sold-weighted mean overcharge over the window, as a share of the but-for price
    overcharge_unit: float = 0.0  # central: so'm per unit, sold-weighted
    volume: float = 0.0  # units sold in the window (after apportioning)
    unit: str = ""
    scope: str = "market"  # "market" or "sellers"
    share: float = 1.0  # sellers' share of offered volume when scope is "sellers"
    days: int = 0
    baseline_days: int = 0
    reason: str = ""  # why there is no harm
    assumptions: list[str] = field(default_factory=list)

    def to_dict(self) -> dict:
        d = asdict(self)
        for k in ("low", "central", "high", "overcharge_unit"):
            d[k] = round(d[k])
        d["overcharge_pct"] = round(d["overcharge_pct"], 4)
        d["volume"] = round(d["volume"], 2)
        d["share"] = round(d["share"], 4)
        return d


def _none(reason: str, unit: str = "", days: int = 0) -> Harm:
    return Harm(status="none", reason=reason, unit=unit, days=days, assumptions=[LIMITS])


def _assumptions(baseline: int, scope: str, share: float) -> list[str]:
    out = [
        f"Kartelsiz narx: signaldan oldingi {baseline} savdo kunining bozor narxi, dollar kursi bilan birga "
        "özgargan holda signal davri böyiça davom ettirildi.",
        "Har kunning ortiqça tölovi: (haqiqiy narx − kartelsiz narx) × şu kuni sotilgan hajm, kunlar yiğindisi.",
        "Birja bitimlarida sotuvçi körsatilmaydi, şuning uçun sotilgan hajm butun bozor böyiça olindi.",
    ]
    if scope == "sellers":
        out.append(
            "Signalda sotuvçilar nomlangan: narx ularning narxi böyiça olindi, zarar esa ularning taklif hajmi uluşiga "
            f"({share * 100:.0f}%) köpaytirildi."
        )
    out += [
        "Past va yuqori qiymat: taqqoslash davri uzunligi (10, 20, 30 kun) va bozorning odatdagi kunlik narx tebranişi "
        "(bir standart oğiş) hisobga olingan; bu statistik işonç oralığı emas.",
        LIMITS,
    ]
    return out


@dataclass
class _Run:
    baseline: int
    known: int
    harm: float = 0.0  # UZS
    volume: float = 0.0  # units, after apportioning
    but_for_value: float = 0.0  # UZS the same volume would have cost at the but-for price
    harm_lo: float = 0.0  # the same with the but-for price one drift-sd higher
    harm_hi: float = 0.0  # ... one drift-sd lower


def _daily_sd(known: list[float]) -> float:
    """Standard deviation of the baseline's day-to-day log changes of the index (0 when there are too few)."""
    steps = [log(b / a) for a, b in zip(known, known[1:]) if a > 0 and b > 0]
    return pstdev(steps) if len(steps) >= 3 else 0.0


def _level(panel: Panel, sellers: list[str], i: int) -> float | None:
    """The actual (nominal) price level of the given sellers on day i: offer-weighted mean of their prices."""
    num = den = 0.0
    for s in sellers:
        p = panel.price[s][i]
        if p is not None:
            w = panel.offered[s][i] or 1.0
            num += p * w
            den += w
    return num / den if den else None


def estimate(
    panel: Panel,
    rates: list[float],
    beta: float,
    windows: list[tuple[int, int]],
    sellers: list[str] | None = None,
    unit: str = "",
    baselines: tuple[int, ...] = BASELINES,
) -> Harm:
    """Harm over `windows` (inclusive day-index ranges of `panel`), for `sellers` or the whole market."""
    n = len(panel.days)
    days = sorted({i for a, b in windows for i in range(max(0, a), min(n - 1, b) + 1)})
    if not days:
        return _none("Signal davri bozor maʼlumotlari ichida emas.", unit)
    named = [s for s in (sellers or []) if s in panel.price]
    scope_sellers = named or list(panel.sellers)
    scope = "sellers" if named and len(named) < len(panel.sellers) else "market"
    adj = {s: adjust(panel.price[s], rates, beta) for s in scope_sellers}
    idx = _index(adj, panel.offered, n)
    start = days[0]
    share = 1.0
    if scope == "sellers":
        total = sum(panel.offered[s][i] for s in panel.sellers for i in days)
        own = sum(panel.offered[s][i] for s in scope_sellers for i in days)
        share = own / total if total > 0 else 0.0
    sold = {i: panel.sold[i] for i in days if panel.sold and panel.sold[i] and panel.sold[i] > 0}
    if not sold:
        return _none("Bitimlar hajmi maʼlum emas.", unit, len(days))
    level = {i: _level(panel, scope_sellers, i) for i in sold}

    runs: list[_Run] = []
    for length in baselines:
        known = [v for v in idx[max(0, start - length) : start] if v is not None]
        if len(known) < MIN_BASELINE:
            continue
        base = mean(known)
        sigma = _daily_sd(known)
        run = _Run(length, len(known))
        for i in sold:
            x, p = idx[i], level[i]
            if x is None or p is None or x <= 0:
                continue
            q = sold[i] * share
            but_for = p * base / x  # the baseline level moved only with the dollar
            drift = exp(sigma * sqrt(i - start + 1))  # how far the level may have wandered on its own by day i
            run.harm += (p - but_for) * q
            run.harm_lo += (p - but_for * drift) * q
            run.harm_hi += (p - but_for / drift) * q
            run.volume += q
            run.but_for_value += but_for * q
        runs.append(run)
    if not runs:
        return _none(f"Taqqoslash uçun signaldan oldin yetarli kun yöq (kamida {MIN_BASELINE}).", unit, len(days))

    mid = baselines[len(baselines) // 2]
    central = next((r for r in runs if r.baseline == mid), runs[-1])
    if central.harm <= 0 or central.volume <= 0:
        return _none(
            "Signal davridagi narx taqqoslash davridagi narxdan (dollar tuzatilgan) yuqori emas: zarar hisoblanmadi.",
            unit,
            len(days),
        )
    return Harm(
        status="ok",
        low=max(0.0, min(r.harm_lo for r in runs)),
        central=central.harm,
        high=max(r.harm_hi for r in runs),
        overcharge_pct=central.harm / central.but_for_value if central.but_for_value else 0.0,
        overcharge_unit=central.harm / central.volume,
        volume=central.volume,
        unit=unit,
        scope=scope,
        share=share,
        days=len(days),
        baseline_days=central.known,
        assumptions=_assumptions(central.baseline, scope, share),
    )


def for_signal(
    panel: Panel,
    rates: list[float],
    beta: float,
    kind: str,
    span: tuple[int, int],
    sellers: list[str],
    unit: str = "",
) -> Harm:
    """Harm of one signal: the right scope for its kind; retail signals have none."""
    if kind in NO_VOLUME_KINDS:
        return _none("Çakana savdo hajmi maʼlum emas, şuning uçun söm hisobidagi zarar hisoblanmadi.", unit)
    return estimate(panel, rates, beta, [span], sellers if kind in SELLER_KINDS else None, unit)


# ------------------------------------------------------------ text helpers


def som(x: float) -> str:
    """A so'm amount the Uzbek way: "2,3 mlrd söm", "850 mln söm", "12 mln söm", "40 ming söm"."""
    x = float(x)
    for size, name in ((1e9, "mlrd"), (1e6, "mln"), (1e3, "ming")):
        if abs(x) >= size:
            v = x / size
            text = f"{v:.0f}" if abs(v) >= 100 or (size == 1e6 and abs(v) >= 10) else f"{v:.1f}"
            if text.endswith(".0"):
                text = text[:-2]
            return f"{text.replace('.', ',')} {name} söm"
    return f"{x:.0f} söm"


def line(h: dict) -> str:
    """One plain sentence for a memo: the figure, its range, and what it is."""
    if h.get("status") != "ok":
        return f"Taxminiy zarar hisoblanmadi: {h.get('reason') or 'maʼlumot yetarli emas'}"
    pct = str(round(h["overcharge_pct"] * 100, 1)).replace(".", ",")
    return (
        f"Taxminiy zarar: {som(h['central'])} ({som(h['low'])} – {som(h['high'])}); narx kartelsiz narxdan "
        f"{pct}% yuqori. Bu taxmin, isbot emas."
    )


# ------------------------------------------------------------ replay: a running total, day by day

REPLAY_BASELINES = (5, 10, 15)  # a replay holds about 30 days
REPLAY_MIN_BASELINE = 3
RUN_END_RISE = 0.02  # an alert run goes on while the adjusted index stays this far above its baseline


def frames_panel(code: str, frames: list[dict]) -> Panel:
    """A Panel out of replay frames (see backend/radar/replay.py), so the same estimate code runs on them."""
    ids = sorted({str(s["id"]) for f in frames for s in f["sellers"]})
    n = len(frames)
    panel = Panel(code, [f["day"] for f in frames], ids)
    panel.price = {s: [None] * n for s in ids}
    panel.offered = {s: [0.0] * n for s in ids}
    panel.sold = [0.0] * n
    for i, f in enumerate(frames):
        for r in f["sellers"]:
            panel.price[str(r["id"])][i] = r["price"]
            panel.offered[str(r["id"])][i] = r["offered"]
            panel.sold[i] += r.get("sold") or 0.0
    panel.deal_price = [f.get("deal_price") for f in frames]
    return panel


def replay_track(panel: Panel, rates: list[float], beta: float, alert_days: set[int], unit: str = "") -> dict:
    """Harm so far, for every day of a replay. An alert starts a run: the baseline is the days before it, the run
    lasts while the adjusted price stays above that baseline, and each day of the run adds its overcharge. Only
    the past is used, so the number on a day is what a viewer could have computed on that day. A day adds zero or
    more (the counter never falls). Same low / central / high idea as `estimate`, with baselines of 5, 10, 15 days."""
    n = len(panel.days)
    adj = {s: adjust(panel.price[s], rates, beta) for s in panel.sellers}
    idx = _index(adj, panel.offered, n)
    level = [_level(panel, panel.sellers, i) for i in range(n)]
    tracks: dict[int, tuple[list[float], list[float], list[float]]] = {}
    for length in REPLAY_BASELINES:
        base = sigma = None
        start = 0
        total = lo = hi = 0.0
        cen_t, lo_t, hi_t = [0.0] * n, [0.0] * n, [0.0] * n
        tracks[length] = (cen_t, lo_t, hi_t)
        for i in range(n):
            if base is not None and i not in alert_days and (idx[i] is None or idx[i] / base - 1 < RUN_END_RISE):
                base = None  # the price is back: the run is over
            if base is None and i in alert_days:
                known = [v for v in idx[max(0, i - length) : i] if v is not None]
                if len(known) >= REPLAY_MIN_BASELINE:
                    base, sigma, start = mean(known), _daily_sd(known), i
            x, p, q = idx[i], level[i], panel.sold[i] if panel.sold else 0.0
            if base is not None and x and p and q and q > 0:
                but_for = p * base / x
                drift = exp(sigma * sqrt(i - start + 1))
                total += max(0.0, p - but_for) * q
                lo += max(0.0, p - but_for * drift) * q
                hi += max(0.0, p - but_for / drift) * q
            cen_t[i], lo_t[i], hi_t[i] = total, lo, hi
    central = tracks[REPLAY_BASELINES[len(REPLAY_BASELINES) // 2]][0]
    out = {
        "central": central,
        "low": [min([t[1][i] for t in tracks.values()] + [central[i]]) for i in range(n)],
        "high": [max([t[2][i] for t in tracks.values()] + [central[i]]) for i in range(n)],
    }
    return {
        "unit": unit,
        "method": METHOD,
        "method_label": METHOD_LABEL,
        "cumulative": [round(v) for v in out["central"]],
        "low": [round(v) for v in out["low"]],
        "high": [round(v) for v in out["high"]],
        "total": round(out["central"][-1]) if n else 0,
        "assumptions": [
            "Ogohlantirish kuni signal boşlanadi: kartelsiz narx — şu kundan oldingi 10 savdo kunining bozor narxi, "
            "dollar kursi bilan birga özgargan holda davom ettirilgan.",
            "Narx kartelsiz narxdan kamida 2% yuqori turgan har bir kun uçun: (haqiqiy narx − kartelsiz narx) × şu kuni sotilgan hajm; "
            "sanagiç faqat ösadi.",
            "Birja bitimlarida sotuvçi körsatilmaydi, şuning uçun hajm butun bozor böyiça olingan.",
            "Past va yuqori qiymat: taqqoslash davri 5 va 15 kun, hamda baza davridagi kunlik narx tebranişi.",
            LIMITS,
        ],
    }
