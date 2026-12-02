from datetime import date, datetime
from pathlib import Path

import pytest

from ziyrak.market import uzex

FIX = Path(__file__).parent / "fixtures"
NOW = datetime(2026, 12, 2, 9, 55)


def _read(name: str) -> str:
    return (FIX / name).read_text(encoding="utf-8")


def test_parse_spot_table_reads_rows():
    lots = uzex.parse_spot_table(_read("uzex_spot.html"), NOW)
    assert len(lots) == 6
    first = lots[0]
    assert first.lot_id == "125793"
    assert first.start_price == 5400000.0
    assert first.contracts == 400
    assert first.volume == 1.0
    assert first.unit == "тонна"
    assert first.trade_day == date(2026, 12, 2)
    assert first.trade_window == "11:30-11:50"
    assert first.seller == "NAMUNA SAVDO MCHJ 1"
    assert first.observed_at == NOW
    assert first.source == "uzex"


def test_parse_spot_table_unescapes_cyrillic():
    lots = uzex.parse_spot_table(_read("uzex_spot.html"), NOW)
    assert "&#x" not in lots[1].product
    assert lots[1].product == "Мука пшеничная 1 сорт"


def test_parse_spot_table_masks_individuals():
    lots = uzex.parse_spot_table(_read("uzex_spot.html"), NOW)
    masked = lots[4].seller
    assert masked.startswith("YaTT #") and len(masked) == len("YaTT #") + 6
    assert masked == uzex.mask_person("YATT NAMUNA SHAXS")
    assert "NAMUNA SHAXS" not in masked


def test_mask_person_leaves_companies():
    assert uzex.mask_person("NAMUNA SAVDO MCHJ 1") == "NAMUNA SAVDO MCHJ 1"
    assert uzex.mask_person("ИП Иванов").startswith("YaTT #")
    assert uzex.mask_person("XK Namuna").startswith("YaTT #")


def test_parse_spot_table_layout_change_raises():
    with pytest.raises(uzex.LayoutChanged):
        uzex.parse_spot_table(_read("uzex_empty.html"), NOW)


def test_parse_spot_table_empty_body_is_not_an_error():
    html = _read("uzex_spot.html")
    head_only = html[: html.index("<td>")].rsplit("<tr", 1)[0] + "</table></body></html>"
    assert uzex.parse_spot_table(head_only, NOW) == []


def test_parse_deals_reads_rows():
    deals = uzex.parse_deals(_read("uzex_deals.html"))
    assert len(deals) == 6
    d = deals[0]
    assert d.total == 2872500000.0
    assert d.qty == 750.0
    assert d.price == pytest.approx(3830000.0)
    assert d.day == date(2026, 12, 1)
    assert d.contract_no == "473877"
    assert d.kind == "внутренний"
    assert d.product == "Аммиачная селитра «А» (навал)"


def test_parse_numbers_handle_comma_and_space():
    assert uzex.number("5 400 000,0") == 5400000.0
    assert uzex.number("116000000.0000") == 116000000.0
    assert uzex.number("") is None


def test_parse_day_formats():
    assert uzex.parse_day("01/12/2026 00:00:00") == date(2026, 12, 1)
    assert uzex.parse_day("01.12.2026 0:00:00") == date(2026, 12, 1)
