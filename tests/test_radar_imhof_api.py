from datetime import date

import pytest
from rest_framework.test import APIClient

pytestmark = pytest.mark.django_db
END = date(2026, 11, 30)


@pytest.fixture
def api(tmp_path, settings):
    settings.RADAR_DATA = tmp_path  # no model here: the view falls back to the one shipped with the repository
    from radar.management.commands.radar_seed import seed_world

    seed_world(seed=7, days=110, end=END, markets=8)
    return APIClient()


def test_imhof_series_for_a_stored_market(api):
    r = api.get("/api/radar/markets/cement_42/imhof?days=60")
    assert r.status_code == 200
    body = r.json()
    n = len(body["days"])
    assert n == 60 and body["synthetic"] is True
    assert set(body["screens"]) == {"cv", "spread", "kurtosis", "skewness", "rel_distance"}
    for col in body["screens"].values():
        assert len(col["value"]) == len(col["base_lo"]) == len(col["base_hi"]) == n
    assert len(body["probability"]) == len(body["drivers"]) == len(body["sellers"]) == n
    assert body["threshold"] > 0.5 and body["streak_days"] >= 3 and body["model"]["synthetic"] is True
    probs = [p for p in body["probability"] if p is not None]
    assert probs and all(0 <= p <= 1 for p in probs)
    # the planted agreed price: the spread collapses and the classifier notices
    assert max(probs[-20:]) >= body["threshold"]
    assert body["alarms"], "the planted cement cartel should raise an alarm run"
    top = next(d for d in reversed(body["drivers"]) if d)
    assert top[0]["push"] > 0 and top[0]["feature"].endswith("_change")


def test_imhof_quiet_market_stays_below_threshold(api):
    body = api.get("/api/radar/markets/wheat/imhof").json()
    assert body["alarms"] == []


def test_imhof_unknown_market_is_404(api):
    assert api.get("/api/radar/markets/nope/imhof").status_code == 404


def test_imhof_on_the_demo_archive(api):
    r = api.get("/api/radar/markets/cement_42/imhof?demo=1&days=40")
    assert r.status_code == 200
    body = r.json()
    assert body["synthetic"] is True and len(body["days"]) == 40 and len(body["probability"]) == 40
    assert api.get("/api/radar/markets/nope/imhof?demo=1").status_code == 404


def test_scan_raises_the_variance_signal_on_the_planted_cartel(api):
    from radar import models as m
    from radar.scan import scan_all

    scan_all()
    kinds = set(m.Signal.objects.filter(market__code="cement_42").values_list("kind", flat=True))
    assert "price_rigidity" in kinds and "variance_screen" in kinds
    sig = m.Signal.objects.get(market__code="cement_42", kind="variance_screen")
    assert "competition:19" in sig.law_refs and "ehtimol" in sig.explanation
