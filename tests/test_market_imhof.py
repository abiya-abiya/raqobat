import json
from datetime import date, timedelta
from math import isclose, sqrt

import pytest

from ziyrak.market import bench, imhof, imhof_train, lawmap, screens
from ziyrak.market.series import Panel


# ------------------------------------------------------------ the day's screens, by hand


def test_three_sellers():
    s = imhof.day_screens([10, 20, 30])
    assert s["sellers"] == 3
    assert isclose(s["cv"], 0.5)  # sample sd 10 / mean 20
    assert isclose(s["spread"], 2.0)  # (30 - 10) / 10
    assert isclose(s["skewness"], 0.0, abs_tol=1e-12)
    assert s["kurtosis"] is None  # needs four prices
    assert isclose(s["rel_distance"], 10 / sqrt(50))  # gap 10, sd of [20, 30] is sqrt(50)


def test_four_sellers_kurtosis_and_relative_distance():
    s = imhof.day_screens([40, 10, 30, 20])  # order does not matter
    assert isclose(s["kurtosis"], 1.64)  # m4 = 25625 / 15625 of m2 = 125
    assert isclose(s["rel_distance"], 1.0)  # gap 10, sd of [20, 30, 40] is 10


def test_skewness_of_one_high_price():
    assert isclose(imhof.day_screens([1, 1, 4])["skewness"], 2 / 2**1.5)


def test_two_sellers_only_cv_and_spread():
    s = imhof.day_screens([10, 12])
    assert isclose(s["spread"], 0.2)
    assert isclose(s["cv"], sqrt(2) / 11)
    assert s["skewness"] is None and s["kurtosis"] is None and s["rel_distance"] is None


def test_one_seller_and_none_prices():
    assert all(imhof.day_screens([5.0])[k] is None for k in imhof.SCREENS)
    s = imhof.day_screens([None, 10.0, None, 12.0])
    assert s["sellers"] == 2 and s["spread"] == 0.2


def test_zero_variance_is_undefined_not_a_number():
    s = imhof.day_screens([10, 10, 10, 10])
    assert s["cv"] == 0 and s["spread"] == 0
    assert s["skewness"] is None and s["kurtosis"] is None and s["rel_distance"] is None


def test_equal_others_leave_relative_distance_undefined():
    s = imhof.day_screens([10, 20, 20, 20])
    assert s["rel_distance"] is None and s["kurtosis"] is not None


# ------------------------------------------------------------ rolling features


def test_rolling_needs_history_and_gives_a_band():
    series = [1.0] * 30 + [3.0] * 10 + [3.0] * 5
    r = imhof.rolling(series, recent=10, base=30)
    assert r["recent"][3] is None and r["base"][30] is None
    assert r["recent"][39] == 3.0 and r["base"][39] == 1.0 and r["base_lo"][39] == r["base_hi"][39] == 1.0


def test_change_is_log_ratio_for_cv_and_difference_for_kurtosis():
    assert isclose(imhof._change("cv", 1.0, 4.0), -1.386, rel_tol=1e-2)  # log(1/4), eps aside
    assert imhof._change("cv", 0.0, 0.05) < -1
    assert imhof._change("kurtosis", 4.0, 3.0) == 1.0


# ------------------------------------------------------------ classifier


def test_logistic_separates_a_tiny_dataset():
    rows = [[-2.0], [-1.5], [-1.0], [1.0], [1.5], [2.0]]
    labels = [0, 0, 0, 1, 1, 1]
    w, b = imhof.fit_logistic(rows, labels)
    assert w[0] > 0
    probs = [imhof._sigmoid(b + w[0] * x[0]) for x in rows]
    assert all(p < 0.5 for p in probs[:3]) and all(p > 0.5 for p in probs[3:])


def test_logistic_is_deterministic_and_balances_classes():
    rows = [[float(i % 7) - 3, float(i % 3) - 1] for i in range(60)]
    labels = [1 if r[0] > 1 else 0 for r in rows]
    assert imhof.fit_logistic(rows, labels) == imhof.fit_logistic(rows, labels)


def test_predict_explains_with_coefficient_times_value():
    model = {
        "features": list(imhof.FEATURES), "weights": [2.0, -1.0, 0.5, 0.0, 0.0], "bias": -1.0,
        "means": [0.0] * 5, "stds": [1.0] * 5,
    }
    row = {f: 0.0 for f in imhof.FEATURES}
    row["cv_change"], row["spread_change"], row["kurtosis_change"] = 1.0, 1.0, 2.0
    p, drivers = imhof.predict(model, row)
    assert isclose(p, imhof._sigmoid(-1.0 + 2.0 - 1.0 + 1.0))
    assert [d["feature"] for d in drivers] == ["cv_change", "kurtosis_change"]  # the negative push is not listed
    assert drivers[0]["push"] == 2.0


def test_alarm_runs_need_a_streak():
    probs = [0.1, 0.9, 0.9, None, 0.9, 0.9, 0.9, 0.9, 0.2, 0.95, 0.95, 0.95]
    assert imhof.alarm_runs(probs, 0.8, 3) == [(4, 7), (9, 11)]
    assert imhof.alarm_runs(probs, 0.8, 5) == []


def test_training_is_deterministic():
    kw = dict(fit_seeds=[1001], threshold_seeds=[1013], days=120, markets=8)
    a, b = imhof_train.train(**kw), imhof_train.train(**kw)
    assert a == b
    assert a["features"] == list(imhof.FEATURES) and len(a["weights"]) == len(imhof.FEATURES)
    assert 0.5 <= a["threshold"] <= 0.95
    assert a["training"]["synthetic"] is True and a["training"]["positives"] > 0


def test_training_seeds_do_not_overlap_the_benchmark():
    bench_seeds = set(range(1, 31)) | {7, 11}
    assert not bench_seeds & (set(imhof_train.FIT_SEEDS) | set(imhof_train.THRESHOLD_SEEDS))
    assert not set(imhof_train.FIT_SEEDS) & set(imhof_train.THRESHOLD_SEEDS)


def test_the_shipped_model_matches_the_feature_list():
    model = imhof.load_model()
    assert model is not None and model["features"] == list(imhof.FEATURES)
    assert 0 < model["threshold"] < 1 and model["streak_days"] >= 3


def test_missing_model_means_screen_off(tmp_path):
    assert imhof.load_model(tmp_path / "nope.json") is None


# ------------------------------------------------------------ the signal


def _panel(n=60, sellers=5, converge_from=45):
    days = [date(2026, 1, 1) + timedelta(days=i) for i in range(n)]
    names = [f"S{i}" for i in range(sellers)]
    price = {}
    for k, s in enumerate(names):
        price[s] = [100.0 * (1 + 0.05 * k) if i < converge_from else 110.0 for i in range(n)]
    return Panel("m", days, names, price=price, offered={s: [10.0] * n for s in names}, sold=[0.0] * n, deal_price=[None] * n)


def _model(tmp_path, monkeypatch, weight=-8.0):
    model = {
        "features": list(imhof.FEATURES), "weights": [0.0, weight, 0.0, 0.0, 0.0], "bias": 0.0,
        "means": [0.0] * 5, "stds": [1.0] * 5, "threshold": 0.8, "streak_days": 3,
    }
    path = tmp_path / "m.json"
    path.write_text(json.dumps(model), encoding="utf-8")
    monkeypatch.setattr(imhof, "DEFAULT_MODEL", path)
    return model


def test_variance_screen_fires_when_prices_converge(tmp_path, monkeypatch):
    _model(tmp_path, monkeypatch)
    panel = _panel()
    adj = {s: panel.price[s] for s in panel.sellers}
    drafts = screens.variance_screen(panel, adj)
    assert drafts and all(d.kind == "variance_screen" for d in drafts)
    merged = screens._merge(drafts)
    assert len(merged) == 1 and merged[0].start >= panel.days[45]
    assert merged[0].evidence["probability"] >= 0.8 and merged[0].evidence["drivers"][0]["feature"] == "spread_change"
    full = screens.run_all(panel, [1.0] * len(panel.days), 0.0, {})
    assert "variance_screen" in {d.kind for d in full}
    assert next(d for d in full if d.kind == "variance_screen").law_refs[:1] == ["competition:19"]


def test_variance_screen_quiet_on_constant_spread_and_without_model(tmp_path, monkeypatch):
    _model(tmp_path, monkeypatch)
    quiet = _panel(converge_from=10_000)
    assert screens.variance_screen(quiet, {s: quiet.price[s] for s in quiet.sellers}) == []
    monkeypatch.setattr(imhof, "DEFAULT_MODEL", tmp_path / "missing.json")
    p = _panel()
    assert screens.variance_screen(p, {s: p.price[s] for s in p.sellers}) == []


def test_law_pick_for_the_new_kind():
    assert "variance_screen" in lawmap.COORDINATED
    assert lawmap.pick("variance_screen", 3, 0.3).refs == [lawmap.ART19, lawmap.ART29]
    assert lawmap.pick("variance_screen", 1, 0.3).refs == []  # one group cannot agree with itself
    assert bench.law_right("variance_screen", [lawmap.ART19, lawmap.ART29])
    assert not bench.law_right("variance_screen", [])
    assert "variance_screen" in screens.KINDS
