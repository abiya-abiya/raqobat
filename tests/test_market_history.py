"""Synthetic history before the real data: determinism, smooth join, invented sellers only, calm tail."""

from datetime import date
from statistics import mean

import pytest

from ziyrak.market import history
from ziyrak.market.history import CALM_TAIL, MarketProfile

FIRST = date(2026, 11, 25)


def profile(code="lpg", sellers=8, level=8_000_000.0, beta=0.5, volume=400.0) -> MarketProfile:
    return MarketProfile(code, "Suyultirilgan gaz", "тонна", level, volume, sellers, FIRST, beta)


def rates_for(days, drift=0.0):
    r = 12_000.0
    out = {}
    for d in days + [FIRST]:
        r *= 1 + drift
        out[d] = r
    return out


def make(kind=None, **kw):
    p = profile(**kw)
    days = history.history_days(FIRST, 120)
    return p, history.generate(p, rates_for(days), 120, seed=3, kind=kind)


def test_days_end_on_the_trading_day_before_the_first_real_day():
    days = history.history_days(FIRST, 120)
    assert len(days) == 120 and days[-1] == date(2026, 11, 24) and all(d.weekday() < 5 for d in days)
    monday = history.history_days(date(2026, 11, 30), 5)
    assert monday[-1] == date(2026, 11, 27)  # skips the weekend


def test_deterministic_and_seed_changes_it():
    _, a = make("propane")
    _, b = make("propane")
    assert a.lots == b.lots and a.deals == b.deals
    c = history.generate(profile(), rates_for(a.days), 120, seed=4, kind="propane")
    assert c.lots != a.lots


def test_only_invented_sellers_and_marked_synthetic():
    _, w = make("propane")
    assert w.lots and w.deals
    assert all(x.synthetic and x.seller.startswith("Namuna ") for x in w.lots)
    assert all(d.synthetic for d in w.deals)
    assert all(x.lot_id.startswith(history.LOT_PREFIX) for x in w.lots)
    assert all(history.seller_tin(s).startswith("9") and len(history.seller_tin(s)) == 9 for s in {x.seller for x in w.lots})
    assert all(x.trade_day < FIRST for x in w.lots) and all(d.day < FIRST for d in w.deals)


@pytest.mark.parametrize("kind", [None, *history.PLANT_KINDS])
def test_level_arrives_smoothly_at_the_real_level(kind):
    p, w = make(kind)
    last = w.days[-5:]
    mean_last = mean(x.unit_price for x in w.lots if x.trade_day in last)
    assert abs(mean_last / p.level - 1) < 0.06


def test_scenarios_end_well_before_the_boundary_and_start_after_calm_days():
    for kind in history.PLANT_KINDS:
        _, w = make(kind)
        assert w.kind == kind and w.scenarios
        n = len(w.days)
        for sc in w.scenarios:
            assert sc.params["end_day"] <= n - 1 - CALM_TAIL + 3  # leadership steps may end 3 days into the margin
            assert sc.start_day >= 10
            assert sc.kind == "price_leadership" or sc.start_day >= history.CALM_HEAD
            assert all(s.startswith("Namuna ") for s in sc.members)


def test_series_is_calm_at_the_boundary():
    for kind in history.PLANT_KINDS:
        _, w = make(kind)
        by = {}
        for x in w.lots:
            by.setdefault(x.trade_day, {})[x.seller] = x.unit_price
        tail = w.days[-CALM_TAIL + 4 :]
        sellers = {s for d in tail for s in by[d]}
        for s in sellers:
            px = [by[d][s] for d in tail if s in by[d]]
            assert max(px) / min(px) < 1.12, (kind, s)


def test_propane_raises_prices_and_cuts_volume_inside_its_window():
    _, w = make("propane")
    sc = next(s for s in w.scenarios if s.kind == "parallel_price")
    members = set(sc.members)

    def day(d):
        return [x for x in w.lots if x.trade_day == d and x.seller in members]

    calm, hot = w.days[sc.start_day - 5], w.days[sc.start_day + 15]
    assert mean(x.unit_price for x in day(hot)) > 1.15 * mean(x.unit_price for x in day(calm))
    assert sum(x.contracts for x in day(hot)) < 0.7 * sum(x.contracts for x in day(calm))


def test_follows_the_real_dollar():
    days = history.history_days(FIRST, 120)
    p = profile(beta=1.0)
    flat = history.generate(p, rates_for(days, 0.0), 120, seed=1)
    rising = history.generate(p, rates_for(days, 0.001), 120, seed=1)
    # rates rise toward the real day, so the early prices sit below the flat-dollar ones
    assert mean(x.unit_price for x in rising.lots[:30]) < mean(x.unit_price for x in flat.lots[:30])
    # a market without exposure ignores the dollar
    zero = history.generate(profile(beta=0.0), rates_for(days, 0.001), 120, seed=1)
    assert zero.lots == history.generate(profile(beta=0.0), None, 120, seed=1).lots


def test_too_short_skips_the_scenario():
    short = history.generate(profile(), None, 60, seed=1, kind="propane")
    assert short.scenarios == [] and short.kind is None


def test_choose_markets_prefers_named_then_volume():
    ps = [profile(c, sellers=s, volume=v) for c, s, v in [("sugar", 6, 10), ("zzz", 6, 900), ("aaa", 6, 500), ("lpg", 6, 1), ("tiny", 2, 9999)]]
    assert history.choose_markets(ps, 3) == ["lpg", "sugar", "zzz"]
    assert history.choose_markets(ps, 4) == ["lpg", "sugar", "zzz", "aaa"]
    assert history.plan(["a", "b"]) == {"a": "propane", "b": "rigidity"}


def test_choose_markets_takes_named_with_few_sellers_and_skips_automatic():
    ps = [profile(c, sellers=s, volume=v) for c, s, v in [("lpg", 1, 1), ("auto:air", 9, 10**9), ("coal", 6, 50)]]
    assert history.choose_markets(ps, 3) == ["lpg", "coal"]
