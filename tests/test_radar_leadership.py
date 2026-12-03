from datetime import date

import pytest
from rest_framework.test import APIClient

from ziyrak.text.alifbo import to_new

pytestmark = pytest.mark.django_db
END = date(2026, 11, 30)


@pytest.fixture(autouse=True)
def _radar_dir(tmp_path, settings):
    settings.RADAR_DATA = tmp_path


@pytest.fixture
def world():
    from radar import leadership
    from radar import models as m
    from radar.management.commands.radar_seed import seed_world
    from ziyrak.market import synthetic

    leadership._cache.clear()
    seed_world(seed=1, days=120, end=END, markets=24, leadership=True)
    sc = synthetic.plant_leadership(synthetic.generate(seed=1, days=120, end=END, markets=24), 1).leadership[0]
    names = {n: m.Seller.objects.get(name=n) for n in sc.members}
    return {"api": APIClient(), "code": sc.market, "leader": names[sc.members[0]], "followers": [names[n] for n in sc.members[1:]]}


def test_endpoint_returns_leader_edges_with_pairs(world):
    r = world["api"].get(f"/api/radar/markets/{world['code']}/leaders")
    assert r.status_code == 200
    d = r.json()
    assert d["synthetic"] and d["market"]["code"] == world["code"]
    assert d["leaders"][0]["seller"] == world["leader"].name and d["leaders"][0]["id"] == world["leader"].id
    got = {e["follower_id"] for e in d["edges"] if e["leader_id"] == world["leader"].id}
    assert len(got) >= 2 and got <= {f.id for f in world["followers"]}
    e = d["edges"][0]
    assert e["count"] >= 5 and e["lift"] >= 2 and e["pairs"]
    p = e["pairs"][0]
    assert p["leader_day"] < p["follower_day"] and 1 <= p["lag"] <= 3 and p["leader_lots"] and p["follower_lots"]
    assert "isbot emas" in d["note"]
    for t in (e["text"], d["note"]):
        assert to_new(t) == t


def test_endpoint_quiet_market_and_missing(world):
    api = world["api"]
    assert api.get("/api/radar/markets/nope/leaders").status_code == 404
    assert api.get("/api/radar/markets/wheat/leaders").json()["edges"] == []


def test_seller_expansions_are_directed_strings(world):
    api, lead = world["api"], world["leader"]
    card = api.get(f"/api/radar/entities/seller/{lead.id}").json()
    rels = {x["rel"]: x for x in card["expand"]}
    assert rels["followers"]["label"] == "Ergaşuvçilar" and rels["followers"]["count"] >= 2
    assert rels["follows"]["label"] == "Kimga ergaşadi" and rels["follows"]["count"] == 0
    r = api.get(f"/api/radar/entities/seller/{lead.id}/expand/followers").json()
    assert r["total"] == len(r["edges"]) >= 2
    src = f"seller:{lead.id}"
    for e in r["edges"]:
        assert e["directed"] and e["b"] == src and e["a"] != src  # follower -> leader
        assert e["label"].startswith("ergaşadi · ~") and e["label"].endswith(" marta") and " kun · " in e["label"]
        assert to_new(e["label"]) == e["label"]
    f = world["followers"][0]
    out = api.get(f"/api/radar/entities/seller/{f.id}/expand/follows").json()
    assert out["edges"] and all(e["a"] == f"seller:{f.id}" and e["b"] == src and e["directed"] for e in out["edges"])


def test_seller_facts_say_indicator_and_carry_no_article(world):
    card = world["api"].get(f"/api/radar/entities/seller/{world['leader'].id}").json()
    facts = [x for x in card["facts"] if x["label"].startswith("Narx yetakçiligi")]
    assert facts and "ta sotuvçiga yetakçilik qiladi" in facts[0]["value"] and "isbot emas" in facts[0]["value"]
    assert "UZEX lotlari #" in facts[0]["source"]
    assert not [fl for fl in card["flags"] if "yetakçi" in fl["label"].lower()]
    follower = world["api"].get(f"/api/radar/entities/seller/{world['followers'][0].id}").json()
    assert any("ergaşadi" in x["value"] for x in follower["facts"] if x["label"].startswith("Narx yetakçiligi"))


def test_market_expansion_lists_leaders(world):
    api = world["api"]
    card = api.get(f"/api/radar/entities/market/{world['code']}").json()
    assert {x["rel"]: x["label"] for x in card["expand"]}["leaders"] == "Narx yetakçilari"
    assert any(x["label"] == "Narx yetakçisi" for x in card["facts"])
    r = api.get(f"/api/radar/entities/market/{world['code']}/expand/leaders").json()
    assert r["items"][0]["ref"] == str(world["leader"].id)
    assert all("directed" not in e for e in r["edges"])
    for x in card["expand"]:
        assert to_new(x["label"]) == x["label"]


def test_new_case_seeded_with_followers_keeps_the_arrows(world):
    r = world["api"].post("/api/radar/cases", {"kind": "seller", "ref": str(world["leader"].id), "with": ["followers"]}, format="json")
    assert r.status_code in (200, 201)
    strings = r.json()["board"]["strings"]
    assert len(strings) >= 2 and all(s["directed"] and s["b"] == f"seller:{world['leader'].id}" for s in strings)


def test_undirected_relations_are_unchanged(world):
    r = world["api"].get(f"/api/radar/entities/market/{world['code']}/expand/sellers").json()
    assert r["edges"] and all("directed" not in e for e in r["edges"])
