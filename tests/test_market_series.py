import json
from datetime import date, timedelta

import pytest

from ziyrak.market import factors, series
from ziyrak.market.series import DealPoint, PricePoint, RetailPoint

D = [date(2026, 11, 2) + timedelta(days=i) for i in range(5)]


def test_build_panel_median_price_per_seller_day():
    pts = [PricePoint(D[0], "A", 100, 10), PricePoint(D[0], "A", 120, 10), PricePoint(D[0], "A", 200, 5), PricePoint(D[1], "B", 50, 1)]
    p = series.build_panel("lpg", D, pts, [], [])
    assert p.sellers == ["A", "B"]
    assert p.price["A"][:2] == [120, None]
    assert p.price["B"][1] == 50


def test_build_panel_offered_volume():
    pts = [PricePoint(D[0], "A", 100, 10), PricePoint(D[0], "A", 100, 5), PricePoint(D[2], "A", 100, 7)]
    p = series.build_panel("lpg", D, pts, [], [])
    assert p.offered["A"] == [15, 0, 7, 0, 0]


def test_build_panel_sold_and_deal_price():
    deals = [DealPoint(D[1], 100, 10), DealPoint(D[1], 200, 30)]
    p = series.build_panel("lpg", D, [], deals, [])
    assert p.sold == [0, 40, 0, 0, 0]
    assert p.deal_price[1] == pytest.approx(175)
    assert p.deal_price[0] is None


def test_odd_deal_does_not_set_the_day_price():
    """One deal typed in the wrong unit (a huge quantity at a token price) must not become the day's price or volume."""
    deals = [DealPoint(D[1], 3600, 1000), DealPoint(D[1], 3700, 1000), DealPoint(D[1], 3650, 800), DealPoint(D[1], 133, 11_576_944)]
    p = series.build_panel("lpg", D, [], deals, [])
    assert 3600 <= p.deal_price[1] <= 3700
    assert p.sold[1] == 2800
    # two rows alone: no telling which is odd, both stay
    two = series.build_panel("lpg", D, [], [DealPoint(D[2], 100, 1), DealPoint(D[2], 2000, 1)], [])
    assert two.deal_price[2] == pytest.approx(1050)


def test_build_panel_retail_median_by_region():
    rp = [RetailPoint(D[0], "Toşkent", 10), RetailPoint(D[0], "Toşkent", 12), RetailPoint(D[0], "Toşkent", 30), RetailPoint(D[3], "Samarqand", 9)]
    p = series.build_panel("flour_1", D, [], [], rp)
    assert p.retail["Toşkent"][0] == 12
    assert p.retail["Samarqand"][3] == 9


def test_index_weights_by_volume():
    pts = [PricePoint(D[0], "A", 100, 30), PricePoint(D[0], "B", 200, 10)]
    p = series.build_panel("lpg", D, pts, [], [])
    assert series.index(p)[0] == pytest.approx(125)
    assert series.index(p)[1] is None


def test_adjust_removes_pure_fx_move():
    rates = [10_000, 11_000, 12_000]
    prices = [100, 110, 120]
    assert factors.adjust(prices, rates, 1.0) == pytest.approx([100, 100, 100])
    assert factors.adjust([None, 110, 120], rates, 0.0) == [None, 110, 120]


def test_usd_rates_reads_cbu_json_and_caches(tmp_path):
    calls = []

    def get(url):
        calls.append(url)
        day = url.rstrip("/").rsplit("/", 1)[1]
        y, m, d = day.split("-")
        return json.dumps([{"Ccy": "USD", "Rate": "12029.22", "Date": f"{d}.{m}.{y}"}]).encode()

    rates, ok = factors.usd_rates(D[:2], tmp_path, get)
    assert ok and rates[D[0]] == 12029.22
    assert calls[0] == "https://cbu.uz/uz/arkhiv-kursov-valyut/json/USD/2026-11-02/"
    calls.clear()
    rates, ok = factors.usd_rates(D[:2], tmp_path, get)
    assert ok and not calls


def test_usd_rates_falls_back_when_offline(tmp_path):
    def get(url):
        raise OSError("offline")

    rates, ok = factors.usd_rates(D, tmp_path, get)
    assert ok is False
    assert len(set(rates.values())) == 1 and set(rates) == set(D)


def test_usd_rates_carries_last_known_forward(tmp_path):
    def get(url):
        if url.endswith("2026-11-03/"):
            raise OSError("gap")
        return json.dumps([{"Rate": "100"}]).encode()

    rates, ok = factors.usd_rates(D[:3], tmp_path, get)
    assert rates[D[1]] == 100 and ok
