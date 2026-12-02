from datetime import date, datetime

import pytest

from ziyrak.market.schema import Lot

pytestmark = pytest.mark.django_db
D1, D2 = date(2026, 12, 1), date(2026, 12, 2)


def _lot(lot_id, seller, volume, price=8_000_000.0, day=D2):
    return Lot(
        source="uzex", lot_id=lot_id, product="Сжиженный газ", seller=seller, unit="тонна", volume=volume,
        start_price=price * volume, contracts=1, warehouse="Namuna ombor", trade_day=day,
        trade_window="11:30-11:50", observed_at=datetime(2026, 12, 2, 9, 50),
    )


def _structure(lots):
    from radar import models as m
    from radar.store import ingest_lots
    from radar.structure import market_structure

    ingest_lots(lots)
    return market_structure(m.Market.objects.get(code="lpg"))


def _by_name(st):
    return {s["name"]: s for s in st["sellers"]}


def test_one_day_market_has_shares_hhi_and_flag():
    st = _structure([_lot("1", "Namuna A", 90), _lot("2", "Namuna B", 10)])
    s = _by_name(st)
    assert s["Namuna A"]["share"] == pytest.approx(0.9) and s["Namuna B"]["share"] == pytest.approx(0.1)
    assert st["hhi"] == 8200 and st["level"] == "high"
    assert st["dominant"] == [s["Namuna A"]["id"]]
    assert st["days"] == [D2]
    assert [x["name"] for x in st["sellers"]] == ["Namuna A", "Namuna B"]


def test_share_below_threshold_not_dominant():
    st = _structure([_lot("1", "Namuna A", 39), _lot("2", "Namuna B", 31), _lot("3", "Namuna C", 30)])
    assert st["dominant"] == []
    assert st["hhi"] == 39**2 + 31**2 + 30**2 and st["level"] == "high"


def test_hhi_levels():
    from radar.structure import hhi_level

    assert hhi_level(1499) == "low" and hhi_level(1500) == "medium" and hhi_level(2499) == "medium" and hhi_level(2500) == "high"


def test_vs_index():
    st = _structure([_lot("1", "Namuna A", 50, price=110.0), _lot("2", "Namuna B", 50, price=90.0)])
    assert st["index"] == pytest.approx(100.0)
    s = _by_name(st)
    assert s["Namuna A"]["price"] == pytest.approx(110.0)
    assert s["Namuna A"]["vs_index"] == pytest.approx(0.10)


def test_price_is_from_sellers_last_day():
    st = _structure([_lot("1", "Namuna A", 10, price=50.0, day=D1), _lot("2", "Namuna A", 10, price=70.0, day=D2)])
    assert _by_name(st)["Namuna A"]["price"] == pytest.approx(70.0)


def test_lots_are_sources():
    lots = [_lot(str(i), "Namuna A", 1, day=D1 if i < 4 else D2) for i in range(1, 8)]
    st = _structure(lots)
    src = _by_name(st)["Namuna A"]["lots"]
    assert len(src) == 5
    assert src[0]["day"] == D2 and src[-1]["day"] == D1
    assert {"lot_id", "day", "warehouse", "unit_price", "offered"} <= set(src[0])


def test_empty_market():
    from radar import models as m
    from radar.structure import market_structure

    mk = m.Market.objects.create(code="empty", title="Bösh")
    st = market_structure(mk)
    assert st["sellers"] == [] and st["hhi"] == 0 and st["index"] is None and st["dominant"] == []
