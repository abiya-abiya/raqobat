from pathlib import Path

from ziyrak.darkpattern import scan_html

HTML = (Path(__file__).parent / "fixtures" / "checkout.html").read_text(encoding="utf-8")


def test_scan_finds_preselected_consent():
    types = [f["type"] for f in scan_html(HTML)]
    assert types.count("preselected_consent") == 1


def test_scan_finds_hidden_fee_and_hard_cancel():
    found = {f["type"]: f for f in scan_html(HTML)}
    assert "Xizmat haqi" in found["hidden_fee"]["evidence"]
    assert "hard_cancel" in found


def test_clean_page_has_no_findings():
    html = "<html><body><label><input type='checkbox'> Yangiliklarga obuna boʻlishga rozilik</label><a href='/x'>Obunani bekor qilish</a></body></html>"
    assert scan_html(html) == []
