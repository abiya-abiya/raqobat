from datetime import date

import pytest
from docx import Document
from rest_framework.test import APIClient

pytestmark = pytest.mark.django_db
END = date(2026, 11, 30)


@pytest.fixture
def api(tmp_path, settings):
    settings.RADAR_DATA = tmp_path
    from radar.management.commands.radar_seed import seed_world
    from radar.scan import scan_all

    seed_world(seed=7, days=110, end=END, markets=8)
    scan_all()
    return APIClient()


def _docx_text(content: bytes, tmp_path) -> str:
    p = tmp_path / "x.docx"
    p.write_bytes(content)
    d = Document(str(p))
    cells = [c.text for t in d.tables for r in t.rows for c in r.cells]
    return "\n".join([x.text for x in d.paragraphs] + cells)


def test_every_signal_carries_a_harm_field(api):
    j = api.get("/api/radar/markets/lpg").json()
    assert j["signals"]
    for s in j["signals"]:
        assert "harm" in s
    by_kind = {s["kind"]: s["harm"] for s in j["signals"]}
    h = by_kind["parallel_price"]
    assert h["status"] == "ok" and 0 < h["low"] <= h["central"] <= h["high"]
    assert h["unit"] and h["method"] == "before_after_fx" and h["assumptions"]
    assert h["scope"] == "sellers" and 0 < h["share"] < 1  # apportioned to the named sellers
    assert by_kind["supply_withholding"]["scope"] == "market"
    assert j["harm"]["status"] == "ok" and j["harm"]["central"] > 0  # the market total counts shared days once


def test_retail_signal_has_no_money_figure_and_says_why(api):
    sig = next(s for s in api.get("/api/radar/markets/flour_1").json()["signals"] if s["kind"] == "pass_through")
    assert sig["harm"]["status"] == "none" and sig["harm"]["reason"]


def test_quiet_market_has_no_harm_total(api):
    assert api.get("/api/radar/markets/wheat").json()["harm"] is None


def test_summary_and_memo_show_the_figure(api, tmp_path):
    assert api.get("/api/radar/markets/lpg/summary").json()["harm"]["status"] == "ok"
    r = api.get("/api/radar/markets/lpg/memo.docx")
    text = _docx_text(b"".join(r.streaming_content), tmp_path)
    assert "Taxminiy zarar" in text and "isbot emas" in text and "söm" in text


def test_replay_carries_a_growing_counter(api):
    j = api.get("/api/radar/replay/demo?days=60").json()
    h = j["harm"]
    n = len(j["days"])
    assert len(h["cumulative"]) == len(h["low"]) == len(h["high"]) == n
    assert h["cumulative"] == sorted(h["cumulative"]) and h["total"] == h["cumulative"][-1] > 0
    assert all(lo <= c <= hi for lo, c, hi in zip(h["low"], h["cumulative"], h["high"]))
    assert all(len(t["harm"]) == n for t in j["markets"])
    assert h["cumulative"] == [sum(t["harm"][i] for t in j["markets"]) for i in range(n)]
    code = j["events"][0]["market"]["code"]
    one = api.get(f"/api/radar/replay/demo/{code}?days=60").json()["harm"]
    assert len(one["cumulative"]) == n and one["assumptions"] and one["unit"] is not None
    assert one["cumulative"] == sorted(one["cumulative"])


def test_stored_market_replay_has_harm_series(api):
    j = api.get("/api/radar/replay/lpg?days=30").json()
    assert len(j["harm"]["cumulative"]) == len(j["days"]) == 30
    assert api.get("/api/radar/replay?days=30").json()["harm"]["total"] >= 0


def test_case_memo_shows_signal_harm(api, tmp_path):
    from radar import models as m

    sig = m.Signal.objects.get(market_id="lpg", kind="parallel_price")
    board = {"nodes": [{"id": "n1", "kind": "signal", "ref": str(sig.id), "x": 0, "y": 0}], "strings": [], "notes": []}
    c = m.Case.objects.create(title="Namuna iş", board=board, synthetic=True)
    r = api.get(f"/api/radar/cases/{c.id}/memo.docx")
    assert r.status_code == 200
    text = _docx_text(b"".join(r.streaming_content), tmp_path)
    assert "Taxminiy zarar" in text and "isbot emas" in text
