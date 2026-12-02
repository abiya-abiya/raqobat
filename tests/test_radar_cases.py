from datetime import datetime

import pytest
from rest_framework.test import APIClient

from ziyrak.market.schema import Lot

pytestmark = pytest.mark.django_db


def _lot(lot_id="1", seller="Namuna Savdo MÇJ 1", volume=1.0, price=8_000_000.0, day=None):
    from datetime import date

    return Lot(
        source="uzex", lot_id=lot_id, product="Сжиженный газ", seller=seller, unit="тонна", volume=volume,
        start_price=price, contracts=1, warehouse="Namuna ombor", trade_day=day or date(2026, 12, 2),
        trade_window="11:30-11:50", observed_at=datetime(2026, 12, 2, 9, 50),
    )


@pytest.fixture
def api():
    from radar.store import ingest_lots

    ingest_lots([_lot()])
    return APIClient()


def _create(api, kind="market", ref="lpg"):
    return api.post("/api/radar/cases", {"kind": kind, "ref": ref}, format="json")


def test_create_case_from_market_seeds_one_node(api):
    r = _create(api)
    assert r.status_code == 201
    c = r.json()
    assert c["board"]["nodes"] == [{"id": "market:lpg", "kind": "market", "ref": "lpg", "x": 0, "y": 0, "pinned": False}]
    assert c["board"]["strings"] == [] and c["board"]["notes"] == []
    assert c["status"] == "open" and c["version"] == 1 and c["size"] == 1
    assert c["title"]


def test_create_case_from_seller_uses_its_name(api):
    from radar import models as m

    sid = m.Seller.objects.get().id
    c = _create(api, "seller", str(sid)).json()
    assert c["title"] == "Namuna Savdo MÇJ 1"


def test_create_case_unknown_entity_404(api):
    assert _create(api, "market", "nope").status_code == 404
    assert _create(api, "planet", "x").status_code == 404


def test_patch_board_bumps_version(api):
    c = _create(api).json()
    board = {**c["board"], "notes": [{"id": "n1", "text": "tekşiriş", "x": 10, "y": 20}]}
    r = api.patch(f"/api/radar/cases/{c['id']}", {"version": 1, "board": board, "status": "review"}, format="json")
    assert r.status_code == 200
    assert r.json()["version"] == 2 and r.json()["status"] == "review"
    assert api.get(f"/api/radar/cases/{c['id']}").json()["board"]["notes"][0]["text"] == "tekşiriş"


def test_patch_with_stale_version_409(api):
    c = _create(api).json()
    api.patch(f"/api/radar/cases/{c['id']}", {"version": 1, "title": "A"}, format="json")
    r = api.patch(f"/api/radar/cases/{c['id']}", {"version": 1, "title": "B"}, format="json")
    assert r.status_code == 409 and r.json() == {"version": 2}
    assert api.get(f"/api/radar/cases/{c['id']}").json()["title"] == "A"


def test_patch_rejects_bad_status(api):
    c = _create(api).json()
    r = api.patch(f"/api/radar/cases/{c['id']}", {"version": 1, "status": "lost"}, format="json")
    assert r.status_code == 400


def test_list_newest_first(api):
    a = _create(api).json()
    b = _create(api).json()
    api.patch(f"/api/radar/cases/{a['id']}", {"version": 1, "title": "Yangilandi"}, format="json")
    ids = [x["id"] for x in api.get("/api/radar/cases").json()]
    assert ids == [a["id"], b["id"]]
    assert "board" not in api.get("/api/radar/cases").json()[0]


def test_delete(api):
    c = _create(api).json()
    assert api.delete(f"/api/radar/cases/{c['id']}").status_code == 204
    assert api.get(f"/api/radar/cases/{c['id']}").status_code == 404
