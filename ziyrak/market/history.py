"""Synthetic history before the real data of a real market.

A real market only has a few days of collected UZEX data. This module invents the trading days before the
first real one: invented sellers ("Namuna ..." names, tax ids starting with 9), lots and deals, all marked
synthetic. The price level is built backward from the real level, so the series arrives smoothly at the first
real day, and it follows the real Central Bank dollar for those dates (by the market's fx_beta).

Some markets also get a planted scenario (a parallel rise with a volume cut, one agreed price, a dominant
seller's jump, supply withholding, one price leader with followers). Every scenario ends at least
CALM_TAIL trading days before the boundary and starts after a calm stretch, so the series is calm where it
meets the real data and the screens have a baseline before the scenario.

Framework-free and deterministic by seed. It reuses the building blocks of `synthetic` (trading days, names,
scenario ramps); `synthetic.generate` is not touched.
"""

from __future__ import annotations

import hashlib
import random
from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta

from . import synthetic
from .schema import Deal, Lot
from .synthetic import NAME_WORDS, Scenario, _ramp, trading_days

HISTORY_DAYS = 120
CALM_TAIL = 30  # trading days without any scenario right before the first real day
CALM_HEAD = 40  # trading days of calm before a scenario starts (the screens' baseline)
MIN_SCENARIO_DAYS = CALM_HEAD + CALM_TAIL + 10
MIN_SELLERS, MAX_SELLERS = 4, 10
WALK_SIGMA = 0.006
PRICE_NOISE = 0.004
LOT_PREFIX = "HIS-"
DEAL_PREFIX = "hist-"
# the planted kinds, in the order they are handed to the chosen markets
PLANT_KINDS = ["propane", "rigidity", "dominant", "parallel", "withhold", "leader"]
# markets that carry a scenario first, when present
PREFERRED = ["lpg", "cement_42", "sugar", "flour_1", "rebar", "sunflower_oil", "diesel"]


@dataclass(frozen=True)
class MarketProfile:
    """What the stored real data says about one market."""

    code: str
    product: str  # the name lots carry (the market's title)
    unit: str  # the market unit, such as "тонна"
    level: float  # real price per unit at the start of the real data
    daily_offered: float  # units offered per day in total
    sellers: int  # sellers seen per day
    first_real_day: date
    fx_beta: float = 0.3
    sell_through: float = 0.75


@dataclass
class HistoryWorld:
    code: str
    lots: list[Lot]
    deals: list[Deal]
    days: list[date]
    scenarios: list[Scenario] = field(default_factory=list)
    usd: dict[date, float] = field(default_factory=dict)  # the dollar rates used, for the history days
    kind: str | None = None


def history_days(first_real_day: date, n: int = HISTORY_DAYS) -> list[date]:
    """The n trading days ending on the trading day before `first_real_day`."""
    return trading_days(n, first_real_day - timedelta(days=1))


def seller_tin(name: str) -> str:
    """A tax id for an invented seller: always starts with 9, as the synthetic worlds do."""
    return "9" + str(int(hashlib.sha1(name.encode("utf-8")).hexdigest()[:12], 16) % 10**8).zfill(8)


def lot_id(code: str, n: int) -> str:
    return f"{LOT_PREFIX}{hashlib.sha1(code.encode('utf-8')).hexdigest()[:8]}-{n}"


def deal_key(code: str, n: int) -> str:
    return DEAL_PREFIX + hashlib.sha1(f"{code}|{n}".encode("utf-8")).hexdigest()[:30]


def choose_markets(profiles: list[MarketProfile], k: int) -> list[str]:
    """Codes that get a planted scenario: the named markets first (when present, whatever their real seller
    count, since the history invents its own sellers), then other catalog markets with at least MIN_SELLERS
    sellers, largest by real daily volume. Automatic markets (one odd product each) never get one. Deterministic."""
    by_code = {p.code: p for p in profiles}
    chosen = [c for c in PREFERRED if c in by_code][:k]
    ok = [p for p in profiles if p.sellers >= MIN_SELLERS and not p.code.startswith("auto:")]
    rest = sorted((p for p in ok if p.code not in chosen), key=lambda p: (-p.daily_offered, p.code))
    return chosen + [p.code for p in rest[: max(0, k - len(chosen))]]


def plan(codes: list[str]) -> dict[str, str]:
    """Which scenario kind each chosen market gets (round robin over PLANT_KINDS)."""
    return {c: PLANT_KINDS[i % len(PLANT_KINDS)] for i, c in enumerate(codes)}


def _bump(i: int, start: int, up: int, hold: int, down: int, size: float) -> float:
    """1 before `start`, up to 1+size over `up` days, held `hold` days, back to 1 over `down` days, 1 after."""
    return _ramp(i, start, up, size) - (_ramp(i, start + up + hold, down, size) - 1.0)


def _window(rng: random.Random, n: int, length: int) -> int | None:
    """A start index so that the scenario (length days) leaves CALM_HEAD calm days before and CALM_TAIL after."""
    lo, hi = CALM_HEAD, n - CALM_TAIL - length
    if hi < lo:
        return None
    return rng.randint(lo, min(hi, lo + 9))


def _fx_series(profile: MarketProfile, dlist: list[date], rates: dict[date, float] | None) -> tuple[list[float], list[float]]:
    """USD rate per history day and the factor (rate / rate at the first real day) for each day."""
    rates = rates or {}
    known = [rates[d] for d in dlist if d in rates]
    ref = rates.get(profile.first_real_day) or (known[-1] if known else None)
    out, last = [], known[0] if known else ref
    for d in dlist:
        last = rates.get(d, last)
        out.append(last or 0.0)
    if not ref:
        return [1.0] * len(dlist), [0.0] * len(dlist)
    return [r / ref for r in out], out


def generate(
    profile: MarketProfile,
    rates: dict[date, float] | None,
    days: int = HISTORY_DAYS,
    seed: int = 7,
    kind: str | None = None,
) -> HistoryWorld:
    """Synthetic lots and deals for the `days` trading days before the market's first real day.

    `rates`: Central Bank USD/UZS by date (history days and, if known, the first real day); missing dates carry
    the last known rate, and with none at all the dollar is left out. `kind`: one of PLANT_KINDS, or None for a
    calm market. A scenario that does not fit (too few days or sellers) is skipped, not squeezed in."""
    rng = random.Random(f"history-{seed}-{profile.code}")
    dlist = history_days(profile.first_real_day, days)
    n = len(dlist)
    fx, usd = _fx_series(profile, dlist, rates)
    k = max(MIN_SELLERS if kind else 3, min(MAX_SELLERS, profile.sellers))

    # the market's common walk, built backward from the real level: 1.0 at the first real day
    walk, cur = [1.0] * n, 1.0
    for i in range(n - 1, -1, -1):
        walk[i] = cur
        cur = min(1.5, max(0.67, cur / (1 + rng.gauss(0, WALK_SIGMA))))

    names: list[str] = []
    while len(names) < k:
        cand = f"Namuna {rng.choice(NAME_WORDS)} MÇJ {rng.randint(100, 999)}"
        if cand not in names:
            names.append(cand)
    prem_raw = [rng.uniform(0.95, 1.05) for _ in range(k)]
    if kind == "rigidity":
        prem_raw = [rng.choice([0.88, 0.94, 1.0, 1.06, 1.12]) for _ in range(k)]
    mean_p = sum(prem_raw) / k
    premium = {s: p / mean_p for s, p in zip(names, prem_raw)}  # mean 1: the market's price is the level
    weight = {s: rng.uniform(0.6, 1.4) for s in names}
    if kind == "dominant":
        weight[names[0]] = 2.3 * sum(weight[s] for s in names[1:])
    total_w = sum(weight.values())
    capacity = {s: profile.daily_offered * weight[s] / total_w / 0.9 for s in names}

    pm = {s: [1.0] * n for s in names}  # price multiplier per seller and day
    vm = [1.0] * n  # volume multiplier for the members (market-wide for "withhold")
    vol_members: list[str] = []
    blend = [0.0] * n  # rigidity: weight of the agreed price
    agreed = 1.0
    through = [rng.uniform(0.62, 0.85) for _ in range(n)]
    through = [min(0.95, t * profile.sell_through / 0.74) for t in through]
    scenarios: list[Scenario] = []
    planted: str | None = None

    def end_date(start: int, length: int) -> date:
        return dlist[start + length - 1]

    def note(name: str, sc_kind: str, members: list[str], start: int, length: int, **params) -> None:
        scenarios.append(Scenario(name, profile.code, sc_kind, list(members), start, {**params, "start": dlist[start], "end": end_date(start, length), "end_day": start + length - 1}))

    if kind and n >= MIN_SCENARIO_DAYS:
        if kind == "propane":  # the shape of the public propane case: price up, volume down, then back
            up, hold, down = 10, 22, 8
            start = _window(rng, n, up + hold + down)
            if start is not None:
                members = names[: max(3, round(k * 0.75))]
                for s in members:
                    pm[s] = [_bump(i, start, up, hold, down, 0.25) for i in range(n)]
                for i in range(start, start + up + hold):
                    vm[i] = 0.5
                    through[i] = rng.uniform(0.96, 1.0)
                vol_members = members
                length = up + hold + down
                note("propan", "parallel_price", members, start, length, rise=0.25)
                note("propan", "supply_withholding", members, start, up + hold, volume=-0.5)
                planted = kind
        elif kind == "rigidity":
            up, hold, down = 6, 24, 6
            start = _window(rng, n, up + hold + down)
            if start is not None:
                agreed = 1.06
                blend = [_bump(i, start, up, hold, down, 1.0) - 1.0 for i in range(n)]
                note("sement", "price_rigidity", names, start, up + hold + down, level=agreed)
                planted = kind
        elif kind == "dominant":
            up, hold, down = 8, 20, 8
            start = _window(rng, n, up + hold + down)
            if start is not None:
                big = names[0]
                pm[big] = [_bump(i, start, up, hold, down, 0.18) for i in range(n)]
                note("şakar", "dominant_spike", [big], start, up + hold + down, rise=0.18, share=0.7)
                planted = kind
        elif kind == "parallel":
            up, hold, down = 4, 20, 6
            start = _window(rng, n, up + hold + down)
            if start is not None:
                members = names[:4]
                for s in members:
                    pm[s] = [_bump(i, start, up, hold, down, 0.12) for i in range(n)]
                note("armatura", "parallel_price", members, start, up + hold + down, rise=0.12)
                planted = kind
        elif kind == "withhold":
            up, hold, down = 5, 18, 7
            start = _window(rng, n, up + hold + down)
            if start is not None:
                for s in names:
                    pm[s] = [_bump(i, start, up, hold, down, 0.07) for i in range(n)]
                for i in range(start, start + up + hold):
                    vm[i] = 0.5
                    through[i] = rng.uniform(0.96, 1.0)
                vol_members = list(names)
                note("taklif", "supply_withholding", names, start, up + hold, volume=-0.5)
                planted = kind
        elif kind == "leader":
            members = list(names[: min(k, 4)])
            steps, day, total = [], rng.randint(10, 16), 0.0
            while day <= n - CALM_TAIL - 4:
                size = rng.uniform(0.04, 0.08) * rng.choice([-1, 1])
                if abs(total + size) > 0.15:
                    size = -size  # keep the offset to the market small
                total += size
                steps.append((day, size))
                day += rng.randint(9, 14)
            raw = {s: [1.0] * n for s in members}
            for day, size in steps:
                for j, s in enumerate(members):
                    at = day if j == 0 else day + rng.randint(1, 2)
                    f = 1 + size * (1 if j == 0 else rng.uniform(0.9, 1.1))
                    for i in range(min(at, n), n):
                        raw[s][i] *= f
            for s in members:
                pm[s] = [v / raw[s][-1] for v in raw[s]]  # anchored: 1.0 over the calm tail
            if steps:
                scenarios.append(
                    Scenario("yetakçi", profile.code, "price_leadership", members, steps[0][0], {"steps": len(steps), "lags": [1, 2], "start": dlist[steps[0][0]], "end": dlist[steps[-1][0] + 2], "end_day": steps[-1][0] + 2})
                )
                planted = kind

    lots: list[Lot] = []
    deals: list[Deal] = []
    deal_no = 0
    for i, d in enumerate(dlist):
        day_value = day_qty = 0.0
        for s in names:
            if rng.random() > 0.9:
                continue  # a seller skips some days
            if blend[i] > 0:
                f = premium[s] * (1 - blend[i]) + agreed * blend[i]
                noise = 1 + rng.gauss(0, PRICE_NOISE * (1 - blend[i]) + 0.0008 * blend[i])
            else:
                f = premium[s] * pm[s][i]
                noise = 1 + rng.gauss(0, PRICE_NOISE)
            p = profile.level * walk[i] * f * noise * fx[i] ** profile.fx_beta
            cut = vm[i] if s in vol_members else 1.0
            contracts = max(1, round(capacity[s] * cut * rng.uniform(0.9, 1.1)))
            lots.append(
                Lot(
                    source="synthetic", lot_id=lot_id(profile.code, len(lots)), product=profile.product, seller=s, unit=profile.unit,
                    volume=1.0, start_price=round(p, 2), contracts=contracts, warehouse="Namuna ombor", trade_day=d,
                    trade_window="11:00-11:20", observed_at=datetime.combine(d, time(10, 0)), synthetic=True,
                )
            )
            day_value += p * contracts
            day_qty += contracts
        if not day_qty:
            continue
        index = day_value / day_qty
        sold = day_qty * through[i]
        for part in (0.5, 0.3, 0.2):
            q = round(sold * part, 3)
            if q <= 0:
                continue
            deal_no += 1
            deals.append(
                Deal(str(deal_no), f"9{deal_no:06d}", profile.product, q, profile.unit, round(q * index * rng.uniform(1.0, 1.03), 2), "внутренний", "", d, synthetic=True)
            )
    return HistoryWorld(profile.code, lots, deals, dlist, scenarios, dict(zip(dlist, usd)), planted)


__all__ = ["HistoryWorld", "MarketProfile", "choose_markets", "generate", "history_days", "plan", "seller_tin", "synthetic"]
