from datetime import date, timedelta

import pytest

from ziyrak.market import harm
from ziyrak.market.series import Panel


def panel(prices: dict[str, list[float]], offered: float = 10.0, sold: float = 10.0) -> Panel:
    n = len(next(iter(prices.values())))
    days = [date(2026, 1, 1) + timedelta(days=i) for i in range(n)]
    p = Panel("t", days, sorted(prices))
    p.price = {s: list(v) for s, v in prices.items()}
    p.offered = {s: [offered] * n for s in prices}
    p.sold = [sold] * n
    p.deal_price = [None] * n
    return p


def flat(n: int, rise_from: int | None = None, to: float = 110.0, base: float = 100.0) -> list[float]:
    return [to if rise_from is not None and i >= rise_from else base for i in range(n)]


def test_hand_checked_market_harm():
    # 30 days at 100, then 5 days at 110, 10 units sold a day: but-for 100, overcharge 10 x 10 units x 5 days
    pn = panel({"a": flat(35, 30), "b": flat(35, 30)})
    h = harm.estimate(pn, [1.0] * 35, 0.0, [(30, 34)])
    assert h.status == "ok"
    assert h.central == pytest.approx(500)
    assert h.low == pytest.approx(500) and h.high == pytest.approx(500)  # flat baseline: no drift to widen the band
    assert h.volume == pytest.approx(50)
    assert h.overcharge_unit == pytest.approx(10)
    assert h.overcharge_pct == pytest.approx(500 / (100 * 50))
    assert h.scope == "market" and h.share == 1.0
    assert any("kartelsiz" in a.lower() for a in h.assumptions)


def test_dollar_rise_is_not_harm():
    # prices +10% while the dollar is +10% and the market follows it fully: nothing above the but-for price
    pn = panel({"a": flat(35, 30), "b": flat(35, 30)})
    rates = [1.0] * 30 + [1.1] * 5
    h = harm.estimate(pn, rates, 1.0, [(30, 34)])
    assert h.status == "none" and h.central == 0 and h.reason
    assert "dollar" in h.reason


def test_dollar_rise_partly_explains_the_price():
    # +10% price with beta 0.5 and the dollar +10%: the but-for price rises about 4.9%
    pn = panel({"a": flat(35, 30), "b": flat(35, 30)})
    rates = [1.0] * 30 + [1.1] * 5
    h = harm.estimate(pn, rates, 0.5, [(30, 34)])
    assert h.status == "ok"
    assert h.overcharge_pct == pytest.approx(110 / (100 * 1.1**0.5) - 1, rel=1e-6)


def test_price_not_above_baseline_gives_no_harm_and_says_why():
    pn = panel({"a": flat(35, 30, to=90.0), "b": flat(35, 30, to=90.0)})
    h = harm.estimate(pn, [1.0] * 35, 0.0, [(30, 34)])
    assert h.status == "none" and h.central == h.low == h.high == 0
    assert "yuqori emas" in h.reason


def test_no_baseline_no_harm():
    pn = panel({"a": flat(8, 3), "b": flat(8, 3)})
    h = harm.estimate(pn, [1.0] * 8, 0.0, [(3, 7)])
    assert h.status == "none" and "yetarli" in h.reason


def test_no_sold_volume_no_harm():
    pn = panel({"a": flat(35, 30), "b": flat(35, 30)}, sold=0.0)
    h = harm.estimate(pn, [1.0] * 35, 0.0, [(30, 34)])
    assert h.status == "none" and "hajm" in h.reason


def test_named_sellers_are_apportioned_by_offered_share():
    # two of four sellers (half of the offered volume) rise 20%: 20 so'm x (10 sold x 50%) x 5 days
    pn = panel({"a": flat(35, 30, 120), "b": flat(35, 30, 120), "c": flat(35), "d": flat(35)})
    h = harm.estimate(pn, [1.0] * 35, 0.0, [(30, 34)], sellers=["a", "b"])
    assert h.scope == "sellers"
    assert h.share == pytest.approx(0.5)
    assert h.central == pytest.approx(500)
    assert h.volume == pytest.approx(25)
    assert any("50%" in a for a in h.assumptions)


def test_all_sellers_named_is_the_market():
    pn = panel({"a": flat(35, 30), "b": flat(35, 30)})
    h = harm.estimate(pn, [1.0] * 35, 0.0, [(30, 34)], sellers=["a", "b"])
    assert h.scope == "market" and h.share == 1.0


def test_noisy_baseline_widens_the_band():
    base = [100, 104, 97, 103, 98, 102, 99, 105, 96, 101] * 3
    pn = panel({"a": [*base, *[130.0] * 5], "b": [*base, *[130.0] * 5]})
    h = harm.estimate(pn, [1.0] * 35, 0.0, [(30, 34)])
    assert h.status == "ok" and h.low < h.central < h.high


def test_retail_signals_have_no_money_figure():
    pn = panel({"a": flat(35, 30)})
    h = harm.for_signal(pn, [1.0] * 35, 0.0, "pass_through", (30, 34), [])
    assert h.status == "none" and "Çakana" in h.reason


def test_for_signal_uses_sellers_only_for_seller_kinds():
    pn = panel({"a": flat(35, 30, 120), "b": flat(35, 30, 120), "c": flat(35), "d": flat(35)})
    assert harm.for_signal(pn, [1.0] * 35, 0.0, "parallel_price", (30, 34), ["a", "b"]).scope == "sellers"
    assert harm.for_signal(pn, [1.0] * 35, 0.0, "supply_withholding", (30, 34), ["a", "b"]).scope == "market"


def test_to_dict_is_plain_json():
    import json

    pn = panel({"a": flat(35, 30), "b": flat(35, 30)})
    d = harm.estimate(pn, [1.0] * 35, 0.0, [(30, 34)], unit="tonna").to_dict()
    assert json.loads(json.dumps(d))["central"] == 500
    assert d["unit"] == "tonna" and d["method"] == harm.METHOD


def test_synthetic_world_estimate_is_near_the_planted_truth():
    from ziyrak.market import harm_bench, synthetic

    res = harm_bench.evaluate(synthetic.generate(seed=1, days=120, end=date(2026, 11, 30)))
    cases = [c for c in res["cases"] if c["found"]]
    assert cases and all(c["status"] == "ok" for c in cases)
    assert all(c["error"] < 1.0 for c in cases)  # within a factor of two of the truth
    assert not res["innocent_fired"]
