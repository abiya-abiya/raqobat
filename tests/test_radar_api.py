from datetime import date, datetime
from urllib.parse import quote

import pytest
from rest_framework.test import APIClient

from ziyrak.market.schema import Deal, Lot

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


def test_overview_sorted_by_risk(api):
    r = api.get("/api/radar/overview").json()
    risks = [x["risk"] for x in r["markets"]]
    assert risks == sorted(risks, reverse=True) and risks[0] > 0
    assert r["totals"]["markets"] == 8 and r["totals"]["signals_open"] > 0
    row = r["markets"][0]
    for key in ("code", "title", "group", "unit", "auto", "synthetic_share", "last_price", "change_7d", "change_30d", "spark", "retail"):
        assert key in row
    assert r["live"]["demo"] is False
    assert r["groups"]["energy"] == "Yoqilği va energetika"
    h = r["history"]
    assert h["days"] > 0 and h["first_screen_days"] == 8 and h["all_screens_days"] == 41


def test_market_detail_series_lengths_match_days(api):
    r = api.get("/api/radar/markets/lpg").json()
    n = len(r["days"])
    assert n > 60
    assert all(len(v) == n for v in r["price"].values())
    assert all(len(v) == n for v in r["offered"].values())
    assert len(r["index"]) == len(r["sold"]) == len(r["usd"]) == n
    assert r["factor_ok"] is True
    assert {s["kind"] for s in r["signals"]} >= {"parallel_price", "supply_withholding"}
    assert r["sellers"][0]["share"] >= r["sellers"][-1]["share"]
    assert api.get("/api/radar/markets/flour_1").json()["retail"]


def _signal(api, market="lpg"):
    return api.get(f"/api/radar/markets/{market}").json()["signals"][0]


def test_review_signal(api):
    sig = _signal(api)
    r = api.post(f"/api/radar/signals/{sig['id']}/review", {"decision": "confirmed", "note": "Dalil yetarli"}, format="json")
    assert r.status_code == 200
    body = r.json()
    assert body["decision"] == "confirmed" and body["reviewed_at"] and body["note"] == "Dalil yetarli"
    assert api.get("/api/radar/overview").json()["totals"]["reviewed"] == 1


def test_set_law_refs_rejects_unknown_article(api):
    sig = _signal(api)
    r = api.post(f"/api/radar/signals/{sig['id']}/laws", {"law_refs": ["competition:999"]}, format="json")
    assert r.status_code == 400
    r = api.post(f"/api/radar/signals/{sig['id']}/laws", {"law_refs": ["competition:11", "competition:11"]}, format="json")
    assert r.status_code == 200 and r.json()["law_refs"] == ["competition:11"]
    assert r.json()["laws"][0]["article"] == "11"


def test_set_law_refs_can_empty_list(api):
    sig = _signal(api)
    r = api.post(f"/api/radar/signals/{sig['id']}/laws", {"law_refs": []}, format="json")
    assert r.status_code == 200 and r.json()["law_refs"] == []


def test_seller_and_affiliations(api):
    sig = next(s for s in api.get("/api/radar/markets/rebar").json()["signals"] if s["kind"] == "parallel_price")
    aff = api.get("/api/radar/markets/rebar/affiliations").json()
    assert aff and {"a", "b", "kind", "detail"} <= set(aff[0])
    seller = api.get(f"/api/radar/sellers/{aff[0]['a']}").json()
    assert seller["affiliates"] and seller["markets"][0]["code"] == "rebar"
    assert any(x["id"] == sig["id"] for x in seller["markets"][0]["signals"])


def test_stats(api):
    r = api.get("/api/radar/stats").json()
    assert r["by_kind"]["parallel_price"] >= 2 and "pending" in r["by_decision"]


def test_simulate_404_without_demo(api):
    assert api.post("/api/radar/simulate", {"market": "lpg"}, format="json").status_code == 404
    assert api.delete("/api/radar/simulate").status_code == 404


def test_simulate_then_delete_leaves_real_rows(api, settings):
    from radar import models as m

    settings.RADAR_DEMO = True
    before = (m.LotObs.objects.count(), m.Signal.objects.count())
    r = api.post("/api/radar/simulate", {"market": "wheat", "members": 4}, format="json")
    assert r.status_code == 201, r.content
    assert r.json()["signals"] >= 1 and len(r.json()["sellers"]) == 4
    assert m.Signal.objects.filter(market_id="wheat").exists()
    assert api.delete("/api/radar/simulate").status_code == 200
    assert (m.LotObs.objects.count(), m.Signal.objects.count()) == before
    assert not m.Seller.objects.filter(simulated=True).exists()


def test_every_row_has_synthetic_flag(api):
    r = api.get("/api/radar/markets/lpg").json()
    assert all("synthetic" in s for s in r["signals"])
    assert all(s["synthetic"] for s in r["signals"])
    assert all(x["synthetic_share"] == 1.0 for x in api.get("/api/radar/overview").json()["markets"])


def test_market_code_with_colon_and_slash_safe(api):
    from radar.store import ingest_deals, ingest_lots

    product = "Изделие редкое опытное партия"
    ingest_lots([Lot("uzex", "L1", product, "Namuna A", "штука", 1, 5000, 3, "", END, "", datetime(2026, 11, 30, 10))])
    ingest_deals([Deal("1", "2", product, 3, "штука", 15000, "внутренний", "", END)])
    from radar import models as m

    code = m.Market.objects.get(auto=True).code
    assert code.startswith("auto:")
    r = api.get(f"/api/radar/markets/{quote(code, safe='')}")
    assert r.status_code == 200 and r.json()["market"]["code"] == code
    assert api.get(f"/api/radar/markets/{quote(code, safe='')}/affiliations").status_code == 200
    assert api.get("/api/radar/markets/nope%2Fx").status_code == 404


def test_summary_is_a_draft_until_something_is_confirmed(api):
    r = api.get("/api/radar/markets/lpg/summary").json()
    assert r["draft"] is True and r["summary"] and len(r["signals"]) >= 2
    sid = r["signals"][0]
    api.post(f"/api/radar/signals/{sid}/review", {"decision": "confirmed", "note": ""}, format="json")
    r = api.get("/api/radar/markets/lpg/summary").json()
    assert r["draft"] is False and r["signals"] == [sid]


def test_market_detail_period_comes_from_local_db(api):
    full = api.get("/api/radar/markets/lpg").json()
    short = api.get("/api/radar/markets/lpg", {"days": 30}).json()
    assert len(short["days"]) == 30 and short["days"][-1] == full["days"][-1]
    assert all(len(v) == 30 for v in short["price"].values())
    assert short["period_days"] == 30 and full["period_days"] == 120
    assert len(api.get("/api/radar/markets/lpg", {"days": 9999}).json()["days"]) == len(full["days"])  # clamped, all there is
    assert api.get("/api/radar/markets/lpg", {"days": "x"}).json()["period_days"] == 120


def test_cartels_period_param(api):
    r = api.get("/api/radar/cartels", {"days": 7}).json()
    assert r["days"] == 7
    assert all(g["window_days"] <= 7 for g in r["items"])
