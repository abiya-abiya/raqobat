from datetime import date

from ziyrak.diff import check_notice, diff_versions


def test_diff_detects_changed_commission():
    old = "1. Umumiy qoidalar\n2. Sotuvchi komissiya 10% toʻlaydi."
    new = "1. Umumiy qoidalar\n2. Sotuvchi komissiya 15% toʻlaydi."
    items = diff_versions(old, new)
    assert items == [
        {"op": "changed", "old": "2. Sotuvchi komissiya 10% toʻlaydi.", "new": "2. Sotuvchi komissiya 15% toʻlaydi."}
    ]


def test_diff_added_and_removed():
    items = diff_versions("A\nB", "A\nC\nD")
    ops = [i["op"] for i in items]
    assert ops == ["changed", "added"]
    assert diff_versions("A\nB", "A") == [{"op": "removed", "old": "B", "new": ""}]


def test_diff_identical_empty():
    assert diff_versions("A\n\nB  ", "A\nB") == []


def test_check_notice_violation():
    assert check_notice(date(2026, 3, 1), date(2026, 3, 11)) == {"ok": False, "days": 10}


def test_check_notice_ok_at_15():
    assert check_notice(date(2026, 3, 1), date(2026, 3, 16)) == {"ok": True, "days": 15}


def test_check_notice_unknown_effective():
    assert check_notice(date(2026, 3, 1), None) == {"ok": None, "days": None}
