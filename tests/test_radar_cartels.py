from datetime import date, datetime

import pytest
from rest_framework.test import APIClient

from ziyrak.market.schema import Lot

pytestmark = pytest.mark.django_db
D1, D2 = date(2026, 12, 1), date(2026, 12, 2)


def _lot(lot_id, seller, price, volume=10.0, day=D2, product="Сжиженный газ"):
    return Lot(
        source="uzex", lot_id=lot_id, product=product, seller=seller, unit="тонна", volume=volume,
        start_price=price * volume, contracts=1, warehouse="Namuna ombor", trade_day=day,
        trade_window="11:30-11:50", observed_at=datetime(2026, 12, 2, 9, 50),
    )


def _ingest(lots):
    from radar.store import ingest_lots

    ingest_lots(lots)


def _cartels():
    from radar import models as m
    from radar.cartels import market_cartels

    return market_cartels(m.Market.objects.get(code="lpg"))


def test_price_clusters_need_three_within_half_percent():
    from radar.cartels import price_clusters

    rows = [(100.0, 1), (100.4, 2), (100.5, 3), (120.0, 4), (130.0, 5), (130.1, 6)]
    assert price_clusters(rows) == [[1, 2, 3]]
    assert price_clusters([(100.0, 1), (100.0, 2)]) == []


def test_group_of_three_and_far_fourth_stays_out():
    _ingest([_lot("1", "Namuna A", 100.0), _lot("2", "Namuna B", 100.3), _lot("3", "Namuna C", 100.4), _lot("4", "Namuna D", 140.0)])
    groups = _cartels()
    assert len(groups) == 1
    g = groups[0]
    assert sorted(x["name"] for x in g["members"]) == ["Namuna A", "Namuna B", "Namuna C"]
    assert g["share"] == pytest.approx(0.75)
    assert g["spread"] == pytest.approx(0.004, abs=1e-6)
    assert g["days"] == 1 and g["window_days"] == 1
    assert g["ref"].startswith("lpg~") and g["law_ref"] == "competition:19"
    assert g["lots"] and {"lot_id", "day", "seller", "unit_price"} <= set(g["lots"][0])


def test_two_sellers_are_not_a_group():
    _ingest([_lot("1", "Namuna A", 100.0), _lot("2", "Namuna B", 100.0), _lot("3", "Namuna C", 150.0)])
    assert _cartels() == []


def test_repeated_days_counted():
    lots = []
    for d, base in ((D1, 90.0), (D2, 100.0)):
        for i, name in enumerate(("Namuna A", "Namuna B", "Namuna C")):
            lots.append(_lot(f"{d.day}{i}", name, base + i * 0.1, day=d))
    _ingest(lots)
    g = _cartels()[0]
    assert g["days"] == 2 and g["window_days"] == 2


def test_group_stats_for_any_member_set():
    from radar import models as m
    from radar.cartels import group_stats

    _ingest([_lot("1", "Namuna A", 100.0), _lot("2", "Namuna B", 100.2), _lot("3", "Namuna C", 100.3), _lot("4", "Namuna D", 140.0)])
    ids = sorted(m.Seller.objects.exclude(name="Namuna D").values_list("id", flat=True))
    g = group_stats(m.Market.objects.get(code="lpg"), ids)
    assert g["days"] == 1 and len(g["members"]) == 3
    assert group_stats(m.Market.objects.get(code="lpg"), ids[:2] + [m.Seller.objects.get(name="Namuna D").id])["days"] == 0


def test_api_lists_cartels_sorted():
    _ingest([_lot("1", "Namuna A", 100.0), _lot("2", "Namuna B", 100.3), _lot("3", "Namuna C", 100.4), _lot("4", "Namuna D", 140.0)])
    r = APIClient().get("/api/radar/cartels").json()
    assert len(r["items"]) == 1 and r["items"][0]["market"]["code"] == "lpg"
    assert APIClient().get("/api/radar/cartels", {"market": "lpg"}).json()["items"][0]["ref"] == r["items"][0]["ref"]
    assert APIClient().get("/api/radar/cartels", {"market": "nope"}).json()["items"] == []
