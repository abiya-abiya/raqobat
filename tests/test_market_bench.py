from datetime import date, timedelta

import pytest

from ziyrak.market import bench, synthetic

END = date(2026, 11, 30)


def test_evaluate_reports_metrics_on_small_world():
    res = bench.evaluate(synthetic.generate(seed=3, days=60, end=END, markets=8))
    for key in ("precision", "recall", "fp_innocent", "median_delay_days", "by_kind"):
        assert key in res
    assert 0 <= res["precision"] <= 1 and 0 <= res["recall"] <= 1


def test_full_world_finds_planted_and_ignores_innocent():
    res = bench.evaluate(synthetic.generate(seed=7, days=120, end=END))
    assert res["recall"] >= 0.8
    assert res["fp_innocent"] == 0


def _csv(tmp_path, rows):
    p = tmp_path / "w.csv"
    lines = ["week_start,avg_price_uzs_t,offered_t,sold_t,source_url"]
    lines += [",".join(map(str, r)) for r in rows]
    p.write_text("\n".join(lines), encoding="utf-8")
    return p


def test_backtest_weekly_finds_first_signal(tmp_path):
    w = [date(2025, 10, 6) + timedelta(weeks=i) for i in range(7)]
    rows = [(w[i], 8_000_000, 10_000, 9_000, "https://example.org/w") for i in range(4)]
    rows += [(w[4], 8_100_000, 9_500, 9_000, "https://example.org/w")]
    rows += [(w[5], 8_900_000, 6_000, 6_000, "https://example.org/w")]
    rows += [(w[6], 9_500_000, 5_500, 5_500, "https://example.org/w")]
    res = bench.backtest_weekly(_csv(tmp_path, rows))
    assert res["first_signal_week"] == w[5].isoformat()


def test_backtest_rows_require_source_url(tmp_path):
    with pytest.raises(ValueError):
        bench.backtest_weekly(_csv(tmp_path, [(date(2025, 10, 6), 1, 1, 1, "")]))
