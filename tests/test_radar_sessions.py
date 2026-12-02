import pytest
from rest_framework.test import APIClient

pytestmark = pytest.mark.django_db


@pytest.fixture
def api_client():
    return APIClient()

URL = "/api/radar/sessions"


def _new(client, **over):
    body = {"scope": "market", "market_code": "cement_42", "title": "Portlandsement", "period_days": 90, "total_days": 90, **over}
    r = client.post(URL, body, format="json")
    assert r.status_code == 201, r.content
    return r.json()


def test_a_sitting_is_saved_and_listed_newest_first(api_client):
    a = _new(api_client)
    b = _new(api_client, scope="wall", market_code="", demo=True, title="")
    assert b["title"] == "Kuzatuv devori" and b["market_code"] == "" and b["demo"]
    ids = [s["id"] for s in api_client.get(URL).json()]
    assert ids[:2] == [b["id"], a["id"]]
    assert [s["id"] for s in api_client.get(URL + "?demo=1").json()] == [b["id"]]


def test_position_is_kept_and_the_furthest_day_only_grows(api_client):
    s = _new(api_client)
    url = f"{URL}/{s['id']}"
    r = api_client.patch(url, {"day": "2025-10-01", "day_index": 40, "speed": 8, "stopped_days": ["2025-10-01", "2025-09-20", "2025-10-01"]}, format="json")
    assert r.status_code == 200
    got = r.json()
    assert (got["day_index"], got["furthest_index"], got["speed"]) == (40, 40, 8)
    assert got["stopped_days"] == ["2025-09-20", "2025-10-01"]
    back = api_client.patch(url, {"day_index": 5}, format="json").json()
    assert (back["day_index"], back["furthest_index"]) == (5, 40)
    more = api_client.patch(url, {"stopped_days": ["2025-10-05"]}, format="json").json()
    assert more["stopped_days"] == ["2025-09-20", "2025-10-01", "2025-10-05"]
    assert api_client.get(url).json()["day"] == "2025-10-01"


def test_what_is_watched_cannot_change_and_bad_values_are_refused(api_client):
    url = f"{URL}/{_new(api_client)['id']}"
    assert api_client.patch(url, {"market_code": "sugar"}, format="json").status_code == 400
    assert api_client.patch(url, {"speed": 3}, format="json").status_code == 400
    assert api_client.patch(url, {"day_index": -1}, format="json").status_code == 400
    assert api_client.patch(url, {"stopped_days": ["kecha"]}, format="json").status_code == 400
    assert api_client.post(URL, {"scope": "market"}, format="json").status_code == 400
    assert api_client.post(URL, {"scope": "x"}, format="json").status_code == 400


def test_note_and_delete(api_client):
    url = f"{URL}/{_new(api_client)['id']}"
    assert api_client.patch(url, {"note": "Sement: 3 sotuvçi, tekşiriş kerak"}, format="json").json()["note"].startswith("Sement")
    assert api_client.delete(url).status_code == 204
    assert api_client.get(url).status_code == 404
