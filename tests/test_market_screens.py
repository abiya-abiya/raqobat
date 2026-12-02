from datetime import date, timedelta

import pytest

from ziyrak.market import risk, screens
from ziyrak.market.series import Panel

N = 60
DAYS = [date(2026, 8, 3) + timedelta(days=i) for i in range(N)]
FLAT = [12_000.0] * N


def _panel(prices: dict[str, list], offered: dict[str, list] | None = None, sold=None, retail=None) -> Panel:
    sellers = sorted(prices)
    p = Panel("m", DAYS, sellers)
    p.price = {s: list(prices[s]) for s in sellers}
    p.offered = {s: list((offered or {}).get(s, [10.0] * N)) for s in sellers}
    p.sold = list(sold) if sold is not None else [sum(p.offered[s][i] for s in sellers) for i in range(N)]
    p.deal_price = [None] * N
    p.retail = retail or {}
    return p


def _noisy(base: float, k: int, amp: float = 0.01) -> list[float]:
    """A steady price with a small deterministic wiggle that differs by seller k."""
    return [base * (1 + amp * (((i * (k + 3)) % 7) - 3) / 3) for i in range(N)]


def _step(series: list[float], at: int, factor: float) -> list[float]:
    return [v * factor if i >= at else v for i, v in enumerate(series)]


def _kinds(drafts):
    return {d.kind for d in drafts}


def test_kinds_carry_labels_and_laws():
    assert screens.KINDS["parallel_price"]["law_refs"] == ["competition:19", "competition:29"]
    assert screens.KINDS["dominant_spike"]["law_refs"] == ["competition:11", "competition:18"]
    assert all(k["label"] for k in screens.KINDS.values())


def test_parallel_price_fires_on_coordinated_rise():
    prices = {f"S{k}": _noisy(100, k) for k in range(5)}
    for k in range(4):
        prices[f"S{k}"] = _step(prices[f"S{k}"], 40 + (k % 3), 1.12)
    drafts = [d for d in screens.run_all(_panel(prices), FLAT, 0.3, {}) if d.kind == "parallel_price"]
    assert len(drafts) == 1
    d = drafts[0]
    assert set(d.sellers) == {"S0", "S1", "S2", "S3"}
    assert d.law_refs == ["competition:19", "competition:29"]
    assert DAYS[38] <= d.start <= DAYS[42] and d.end >= DAYS[42]
    assert 0.5 <= d.score <= 1


def test_screens_silent_below_three_sellers():
    prices = {"A": _step(_noisy(100, 1), 40, 1.2), "B": _step(_noisy(100, 2), 40, 1.2)}
    kinds = _kinds(screens.run_all(_panel(prices), FLAT, 0.3, {}))
    assert "parallel_price" not in kinds and "price_rigidity" not in kinds


def test_fx_shock_is_not_a_signal():
    rates = [12_000.0 if i < 40 else 12_000.0 * 1.12 for i in range(N)]
    prices = {f"S{k}": [v * (1.12**0.6 if i >= 40 else 1) for i, v in enumerate(_noisy(100, k))] for k in range(5)}
    kinds = _kinds(screens.run_all(_panel(prices), rates, 0.6, {}))
    assert "parallel_price" not in kinds
    # the same move with no factor adjustment would fire
    assert "parallel_price" in _kinds(screens.run_all(_panel(prices), FLAT, 0.6, {}))


def test_independent_noise_is_quiet():
    prices = {f"S{k}": _noisy(100 + 7 * k, k, 0.03) for k in range(6)}
    assert screens.run_all(_panel(prices), FLAT, 0.3, {}) == []


def test_price_rigidity_fires():
    prices = {f"S{k}": _noisy(100 + 8 * k, k, 0.02) for k in range(5)}
    for k in range(5):
        prices[f"S{k}"] = [v if i < 45 else 125 * (1 + 0.001 * k) for i, v in enumerate(prices[f"S{k}"])]
    assert "price_rigidity" in _kinds(screens.run_all(_panel(prices), FLAT, 0.3, {}))


def test_supply_withholding_fires():
    prices = {f"S{k}": _step(_noisy(100, k), 45, 1.08) for k in range(4)}
    offered = {f"S{k}": [10.0 if i < 45 else 5.0 for i in range(N)] for k in range(4)}
    sold = [sum(o[i] for o in offered.values()) for i in range(N)]
    drafts = [d for d in screens.run_all(_panel(prices, offered, sold), FLAT, 0.3, {}) if d.kind == "supply_withholding"]
    assert drafts and drafts[0].evidence["volume_ratio"] < 0.7
    assert drafts[0].law_refs == ["competition:19", "competition:29"]
    assert "4 ta mustaqil" in drafts[0].evidence["law_why"]["competition:19"]


def test_withholding_by_one_dominant_seller_is_abuse_not_agreement():
    prices = {f"S{k}": _step(_noisy(100, k), 45, 1.08) for k in range(4)}
    offered = {"S0": [70.0 if i < 45 else 20.0 for i in range(N)], **{f"S{k}": [10.0] * N for k in range(1, 4)}}
    sold = [sum(o[i] for o in offered.values()) for i in range(N)]
    d = next(d for d in screens.run_all(_panel(prices, offered, sold), FLAT, 0.3, {}) if d.kind == "supply_withholding")
    assert d.sellers == ["S0"]
    assert d.law_refs == ["competition:13", "competition:18"]


def test_sellers_in_one_group_are_one_party():
    prices = {f"S{k}": _noisy(100, k) for k in range(5)}
    for k in range(4):
        prices[f"S{k}"] = _step(prices[f"S{k}"], 40 + (k % 3), 1.12)
    one_group = {f"S{k}": "G" for k in range(4)}
    d = next(d for d in screens.run_all(_panel(prices), FLAT, 0.3, one_group) if d.kind == "parallel_price")
    assert d.law_refs == []
    assert "guruh" in d.evidence["law_note"]


def test_pass_through_names_no_article():
    whole = {f"S{k}": _step(_noisy(100, k), 35, 0.88) for k in range(3)}
    retail = {"Toşkent": [130.0] * N}
    d = next(d for d in screens.run_all(_panel(whole, retail=retail), FLAT, 0.3, {}) if d.kind == "pass_through")
    assert d.law_refs == [] and d.evidence["law_note"]


def test_dominant_spike_fires_for_monopoly():
    prices = {"Big": _step(_noisy(100, 1), 45, 1.15), "Small": _noisy(100, 2)}
    offered = {"Big": [80.0] * N, "Small": [20.0] * N}
    drafts = [d for d in screens.run_all(_panel(prices, offered), FLAT, 0.3, {}) if d.kind == "dominant_spike"]
    assert drafts and drafts[0].sellers == ["Big"]
    assert drafts[0].evidence["share"] == pytest.approx(0.8)
    assert drafts[0].law_refs == ["competition:13", "competition:18", "competition:11"]


def test_pass_through_asymmetry_fires():
    whole = {f"S{k}": _step(_noisy(100, k), 35, 0.88) for k in range(3)}
    retail = {
        "Toşkent": [130.0] * N,  # does not follow the fall
        "Samarqand": [130.0 if i < 40 else 115.0 for i in range(N)],  # follows it
    }
    drafts = [d for d in screens.run_all(_panel(whole, retail=retail), FLAT, 0.3, {}) if d.kind == "pass_through"]
    assert [d.evidence["region"] for d in drafts] == ["Toşkent"]
    assert drafts[0].scope == "Toşkent"


def test_affiliated_boost_and_note():
    prices = {f"S{k}": _noisy(100, k) for k in range(5)}
    for k in range(4):
        prices[f"S{k}"] = _step(prices[f"S{k}"], 40, 1.08)
    plain = [d for d in screens.run_all(_panel(prices), FLAT, 0.3, {}) if d.kind == "parallel_price"][0]
    grouped = [d for d in screens.run_all(_panel(prices), FLAT, 0.3, {"S0": "g1", "S1": "g1"}) if d.kind == "parallel_price"][0]
    assert grouped.score == pytest.approx(min(1, plain.score * 1.15))
    assert grouped.evidence["groups"] == {"g1": ["S0", "S1"]}


def test_windows_merge():
    prices = {f"S{k}": _noisy(100, k) for k in range(4)}
    for k in range(4):
        prices[f"S{k}"] = _step(_step(prices[f"S{k}"], 30, 1.1), 33, 1.1)
    drafts = [d for d in screens.run_all(_panel(prices), FLAT, 0.3, {}) if d.kind == "parallel_price"]
    assert len(drafts) == 1


def test_short_panel_is_quiet():
    p = _panel({f"S{k}": _noisy(100, k) for k in range(4)})
    p.days = p.days[:3]
    for s in p.sellers:
        p.price[s] = p.price[s][:3]
        p.offered[s] = p.offered[s][:3]
    p.sold = p.sold[:3]
    assert screens.run_all(p, FLAT[:3], 0.3, {}) == []


def test_severity_thresholds():
    assert risk.severity(0.8) == "high" and risk.severity(0.75) == "high"
    assert risk.severity(0.6) == "medium" and risk.severity(0.3) == "low"


def test_market_risk_combines():
    assert risk.market_risk([0.5, 0.5]) == pytest.approx(0.75)
    assert risk.market_risk([]) == 0
