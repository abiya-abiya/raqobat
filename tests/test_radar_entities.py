from datetime import date, datetime

import pytest
from rest_framework.test import APIClient

from ziyrak.market.schema import Lot
from ziyrak.text.alifbo import to_new

pytestmark = pytest.mark.django_db
DAY = date(2026, 12, 2)


def _lot(lot_id, seller, volume, price=8_000_000.0, product="Сжиженный газ"):
    return Lot(
        source="uzex", lot_id=lot_id, product=product, seller=seller, unit="тонна", volume=volume,
        start_price=price * volume, contracts=1, warehouse="Namuna ombor", trade_day=DAY,
        trade_window="11:30-11:50", observed_at=datetime(2026, 12, 2, 9, 50),
    )


@pytest.fixture
def world():
    from radar import models as m
    from radar.store import ingest_lots

    ingest_lots([_lot("101", "Namuna A", 90), _lot("102", "Namuna B", 10)])
    a = m.Seller.objects.get(name="Namuna A")
    b = m.Seller.objects.get(name="Namuna B")
    mk = m.Market.objects.get(code="lpg")
    sig = m.Signal.objects.create(
        market=mk, kind="parallel", start=DAY, end=DAY, score=0.8, severity="high",
        law_refs=["competition:11"], explanation="Namuna izoh.",
    )
    sig.sellers.set([a, b])
    m.Affiliation.objects.create(a=a, b=b, kind="address", detail="Namuna manzil")
    return {"api": APIClient(), "a": a, "b": b, "sig": sig}


def _get(world, kind, ref):
    return world["api"].get(f"/api/radar/entities/{kind}/{ref}")


def _uzbek_ok(e):
    texts = [e["title"], e["subtitle"]] + [f["label"] for f in e["facts"]] + [x["label"] for x in e["flags"]] + [x["label"] for x in e["expand"]]
    for t in texts:
        assert to_new(t) == t, t


def test_one_day_market_has_hhi_fact_and_dominance_flag(world):
    r = _get(world, "market", "lpg")
    assert r.status_code == 200
    e = r.json()
    assert e["kind"] == "market" and e["ref"] == "lpg" and e["link"] == "/radar/bozor/lpg"
    hhi = next(f for f in e["facts"] if "HHI" in f["label"])
    assert "8200" in hhi["value"].replace(" ", "") and hhi["tone"] == "red" and hhi["source"]
    assert [x["law_ref"] for x in e["flags"]] == ["competition:13"]
    assert "Namuna A" in e["flags"][0]["label"]
    rels = {x["rel"]: x["count"] for x in e["expand"]}
    assert rels == {"leaders": 0, "sellers": 2, "cartels": 0, "signals": 1}
    _uzbek_ok(e)


def test_seller_facts_carry_lot_sources(world):
    e = _get(world, "seller", world["a"].id).json()
    share = next(f for f in e["facts"] if "lpg" in (f["source"] or "") or "101" in (f["source"] or ""))
    assert "101" in share["source"]
    assert "90" in share["value"]
    assert [x["law_ref"] for x in e["flags"]] == ["competition:13"]
    assert {x["rel"]: x["count"] for x in e["expand"]} == {"markets": 1, "cartels": 0, "signals": 1, "affiliates": 1, "followers": 0, "follows": 0}
    assert e["link"] == f"/radar/sotuvchi/{world['a'].id}"
    _uzbek_ok(e)


def test_small_seller_has_no_flag(world):
    assert _get(world, "seller", world["b"].id).json()["flags"] == []


def test_signal_flags_mirror_law_refs(world):
    e = _get(world, "signal", world["sig"].id).json()
    assert [x["law_ref"] for x in e["flags"]] == ["competition:11"]
    assert {x["rel"]: x["count"] for x in e["expand"]} == {"sellers": 2, "laws": 1, "market": 1}
    _uzbek_ok(e)


def test_law_entity_has_article_title(world):
    e = _get(world, "law", "competition:13").json()
    assert "13-modda" in e["title"]
    assert any("Ustun mavqe" in f["value"] for f in e["facts"])
    assert e["expand"] == [] and e["link"] is None


def test_unknown_entity_404(world):
    assert _get(world, "market", "nope").status_code == 404
    assert _get(world, "seller", "999999").status_code == 404
    assert _get(world, "seller", "abc").status_code == 404
    assert _get(world, "law", "competition:9999").status_code == 404
    assert _get(world, "planet", "1").status_code == 404


def _expand(world, kind, ref, rel):
    return world["api"].get(f"/api/radar/entities/{kind}/{ref}/expand/{rel}")


def test_expand_market_sellers_ordered_by_share(world):
    r = _expand(world, "market", "lpg", "sellers").json()
    assert [x["title"] for x in r["items"]] == ["Namuna A", "Namuna B"]
    assert r["total"] == 2
    a = world["a"].id
    assert r["edges"][0] == {"a": "market:lpg", "b": f"seller:{a}", "label": "uluş 90,0%"}
    assert r["items"][0] == {"kind": "seller", "ref": str(a), "title": "Namuna A", "subtitle": "uluş 90,0%"}


def test_expand_signal_laws_and_affiliates(world):
    r = _expand(world, "signal", world["sig"].id, "laws").json()
    assert [x["ref"] for x in r["items"]] == ["competition:11"]
    assert r["edges"][0]["label"] == "modda"
    r = _expand(world, "seller", world["a"].id, "affiliates").json()
    assert r["items"][0]["title"] == "Namuna B" and r["edges"][0]["label"] == "bir manzil"


def test_expand_caps_at_25_with_total(world):
    from radar.store import ingest_lots

    ingest_lots([_lot(str(200 + i), f"Namuna Kiçik {i:02d}", 1) for i in range(30)])
    r = _expand(world, "market", "lpg", "sellers").json()
    assert len(r["items"]) == 25 and len(r["edges"]) == 25 and r["total"] == 32


def test_expand_unknown_rel_400(world):
    assert _expand(world, "market", "lpg", "planets").status_code == 400
    assert _expand(world, "market", "nope", "sellers").status_code == 404


def test_search_finds_market_seller_and_article(world):
    api = world["api"]
    r = api.get("/api/radar/search", {"q": "namuna a"}).json()
    assert [x["title"] for x in r["sellers"]] == ["Namuna A"]
    r = api.get("/api/radar/search", {"q": "lpg"}).json()
    assert r["markets"][0]["ref"] == "lpg"
    r = api.get("/api/radar/search", {"q": "ustun mavqe"}).json()
    assert "competition:13" in [x["ref"] for x in r["laws"]]
    r = api.get("/api/radar/search", {"q": "13"}).json()
    assert "competition:13" in [x["ref"] for x in r["laws"]]


def test_search_folds_the_uzbek_letters(world):
    """Titles are in the new alphabet, UZEX seller names in the old one: an inspector types either, or plain letters."""
    from radar import models as m

    m.Market.objects.filter(code="lpg").update(title="Şakar")
    m.Seller.objects.filter(name="Namuna A").update(name="O'ZBEKNEFTGAZ AJ")
    api = world["api"]
    for q in ("şakar", "shakar", "sakar", "ŞAKAR"):
        assert [x["ref"] for x in api.get("/api/radar/search", {"q": q}).json()["markets"]] == ["lpg"], q
    for q in ("özbekneftgaz", "o'zbekneftgaz", "oʻzbekneftgaz", "ozbekneft"):
        assert [x["title"] for x in api.get("/api/radar/search", {"q": q}).json()["sellers"]] == ["O'ZBEKNEFTGAZ AJ"], q


def test_search_short_query_empty(world):
    r = world["api"].get("/api/radar/search", {"q": "n"}).json()
    assert r == {"markets": [], "sellers": [], "laws": []}
