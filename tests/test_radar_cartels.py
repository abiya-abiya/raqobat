from datetime import date, datetime

import pytest
from rest_framework.test import APIClient

from ziyrak.market.schema import Lot

pytestmark = pytest.mark.django_db
D1, D2 = date(2026, 12, 1), date(2026, 12, 2)


def _lot(lot_id, seller, price, volume=10.0, day=D2, product="Сжиженный газ"):
    return Lot(
        source="uzex", lot_id=lot_id, product=product, seller=seller, unit="тонна", volume=volume,
        start_price=price * volume, contracts=1, warehouse="Namuna ombor", trade_day=day,
        trade_window="11:30-11:50", observed_at=datetime(2026, 12, 2, 9, 50),
    )


def _ingest(lots):
    from radar.store import ingest_lots

    ingest_lots(lots)


def _cartels():
    from radar import models as m
    from radar.cartels import market_cartels

    return market_cartels(m.Market.objects.get(code="lpg"))


def test_price_clusters_need_three_within_half_percent():
    from radar.cartels import price_clusters

    rows = [(100.0, 1), (100.4, 2), (100.5, 3), (120.0, 4), (130.0, 5), (130.1, 6)]
    assert price_clusters(rows) == [[1, 2, 3]]
    assert price_clusters([(100.0, 1), (100.0, 2)]) == []


def test_group_of_three_and_far_fourth_stays_out():
    _ingest([_lot("1", "Namuna A", 100.0), _lot("2", "Namuna B", 100.3), _lot("3", "Namuna C", 100.4), _lot("4", "Namuna D", 140.0)])
    groups = _cartels()
    assert len(groups) == 1
    g = groups[0]
    assert sorted(x["name"] for x in g["members"]) == ["Namuna A", "Namuna B", "Namuna C"]
    assert g["share"] == pytest.approx(0.75)
    assert g["spread"] == pytest.approx(0.004, abs=1e-6)
    assert g["days"] == 1 and g["window_days"] == 1
    assert g["ref"].startswith("lpg~") and g["law_ref"] == "competition:19"
    assert g["lots"] and {"lot_id", "day", "seller", "unit_price"} <= set(g["lots"][0])


def test_two_sellers_are_not_a_group():
    _ingest([_lot("1", "Namuna A", 100.0), _lot("2", "Namuna B", 100.0), _lot("3", "Namuna C", 150.0)])
    assert _cartels() == []


def test_repeated_days_counted():
    lots = []
    for d, base in ((D1, 90.0), (D2, 100.0)):
        for i, name in enumerate(("Namuna A", "Namuna B", "Namuna C")):
            lots.append(_lot(f"{d.day}{i}", name, base + i * 0.1, day=d))
    _ingest(lots)
    g = _cartels()[0]
    assert g["days"] == 2 and g["window_days"] == 2


def test_group_stats_for_any_member_set():
    from radar import models as m
    from radar.cartels import group_stats

    _ingest([_lot("1", "Namuna A", 100.0), _lot("2", "Namuna B", 100.2), _lot("3", "Namuna C", 100.3), _lot("4", "Namuna D", 140.0)])
    ids = sorted(m.Seller.objects.exclude(name="Namuna D").values_list("id", flat=True))
    g = group_stats(m.Market.objects.get(code="lpg"), ids)
    assert g["days"] == 1 and len(g["members"]) == 3
    assert group_stats(m.Market.objects.get(code="lpg"), ids[:2] + [m.Seller.objects.get(name="Namuna D").id])["days"] == 0


def test_api_lists_cartels_sorted():
    _ingest([_lot("1", "Namuna A", 100.0), _lot("2", "Namuna B", 100.3), _lot("3", "Namuna C", 100.4), _lot("4", "Namuna D", 140.0)])
    r = APIClient().get("/api/radar/cartels").json()
    assert len(r["items"]) == 1 and r["items"][0]["market"]["code"] == "lpg"
    assert APIClient().get("/api/radar/cartels", {"market": "lpg"}).json()["items"][0]["ref"] == r["items"][0]["ref"]
    assert APIClient().get("/api/radar/cartels", {"market": "nope"}).json()["items"] == []


@pytest.fixture
def group():
    _ingest([_lot("1", "Namuna A", 100.0), _lot("2", "Namuna B", 100.3), _lot("3", "Namuna C", 100.4), _lot("4", "Namuna D", 140.0)])
    return _cartels()[0]["ref"]


def test_cartel_entity_facts_flag_and_expansions(group):
    from ziyrak.text.alifbo import to_new

    api = APIClient()
    r = api.get(f"/api/radar/entities/cartel/{group}")
    assert r.status_code == 200
    e = r.json()
    assert e["kind"] == "cartel" and "Ehtimoliy kartel" in e["title"]
    assert [f["law_ref"] for f in e["flags"]] == ["competition:19"]
    assert {x["rel"]: x["count"] for x in e["expand"]} == {"members": 3, "market": 1, "laws": 1}
    share = next(f for f in e["facts"] if f["label"] == "Umumiy uluş")
    assert share["value"] == "75,0%" and share["source"]
    for t in [e["title"], e["subtitle"]] + [f["label"] for f in e["facts"]] + [x["label"] for x in e["expand"]] + [x["label"] for x in e["flags"]]:
        assert to_new(t) == t, t
    members = api.get(f"/api/radar/entities/cartel/{group}/expand/members").json()
    assert len(members["items"]) == 3 and {x["label"] for x in members["edges"]} == {"bir narx"}


def test_unknown_cartel_404(group):
    api = APIClient()
    assert api.get("/api/radar/entities/cartel/lpg~1").status_code == 404
    assert api.get("/api/radar/entities/cartel/nope~1.2.3").status_code == 404
    assert api.get("/api/radar/entities/cartel/lpg~999998.999999").status_code == 404


def test_market_expands_into_cartels_and_seller_shows_membership(group):
    from radar import models as m

    api = APIClient()
    e = api.get("/api/radar/entities/market/lpg").json()
    assert {x["rel"]: x["count"] for x in e["expand"]}["cartels"] == 1
    x = api.get("/api/radar/entities/market/lpg/expand/cartels").json()
    assert x["items"][0]["kind"] == "cartel" and x["edges"][0]["label"] == "kartel"
    sid = m.Seller.objects.get(name="Namuna A").id
    s = api.get(f"/api/radar/entities/seller/{sid}").json()
    assert any(f["label"].startswith("Ehtimoliy kartel") for f in s["facts"])
    assert {x["rel"]: x["count"] for x in s["expand"]}["cartels"] == 1


def test_case_from_cartel_seeds_members_and_market(group):
    c = APIClient().post("/api/radar/cases", {"kind": "cartel", "ref": group, "with": ["members", "market"]}, format="json").json()
    kinds = sorted(n["kind"] for n in c["board"]["nodes"])
    assert kinds == ["cartel", "market", "seller", "seller", "seller"]
    assert sorted(s["label"] for s in c["board"]["strings"]) == ["bir narx", "bir narx", "bir narx", "bozor"]
    ids = [n["id"] for n in c["board"]["nodes"]]
    assert len(set((n["x"], n["y"]) for n in c["board"]["nodes"])) == len(ids)
    assert "Ehtimoliy kartel" in c["title"]


def _three_days(moves):
    """Namuna A/B/C over three days; `moves[i]` is each member's price on day i."""
    days = (date(2026, 11, 30), D1, D2)
    lots = []
    for d, prices in zip(days, moves):
        for i, (name, price) in enumerate(zip(("Namuna A", "Namuna B", "Namuna C"), prices)):
            lots.append(_lot(f"{d.isoformat()}-{i}", name, price, day=d))
    _ingest(lots)
    return _cartels()[0]


def test_moving_together_is_counted():
    g = _three_days([(100.0, 100.1, 100.2), (110.0, 110.2, 110.3), (110.0, 110.2, 110.3)])
    assert g["days"] == 3 and g["moved_together"] == 1


def test_one_member_moving_alone_is_not_together():
    g = _three_days([(100.0, 100.1, 100.2), (100.0, 100.1, 100.2), (100.0, 100.1, 100.3)])
    assert g["moved_together"] == 0


def test_regulated_market_marked_and_not_flagged(group):
    from radar import models as m

    api = APIClient()
    r = api.patch("/api/radar/markets/lpg/regulated", {"regulated": True, "note": "Narx qaror bilan belgilangan (namuna)"}, format="json")
    assert r.status_code == 200 and r.json()["regulated"] is True
    assert m.Market.objects.get(code="lpg").regulated_note.startswith("Narx qaror")
    g = api.get("/api/radar/cartels").json()["items"][0]
    assert g["regulated"] is True and g["regulated_note"]
    e = api.get(f"/api/radar/entities/cartel/{group}").json()
    assert e["flags"] == [] and any(f["label"] == "Tartibga solingan narx" for f in e["facts"])
    assert api.patch("/api/radar/markets/lpg/regulated", {"regulated": "x"}, format="json").status_code == 400
    assert api.patch("/api/radar/markets/nope/regulated", {"regulated": True}, format="json").status_code == 404


def test_regulated_groups_sort_last():
    from radar import models as m

    _ingest([_lot("1", "Namuna A", 100.0), _lot("2", "Namuna B", 100.1), _lot("3", "Namuna C", 100.2)])
    _ingest([_lot("4", "Namuna D", 50.0, product="Дизельное топливо"), _lot("5", "Namuna E", 50.1, product="Дизельное топливо"), _lot("6", "Namuna F", 50.2, product="Дизельное топливо")])
    m.Market.objects.filter(code="lpg").update(regulated=True)
    from radar.cartels import all_cartels

    codes = [g["market"]["code"] for g in all_cartels()]
    assert codes[-1] == "lpg" and len(codes) == 2


def _docx_text(body: bytes) -> str:
    import io

    from docx import Document

    d = Document(io.BytesIO(body))
    parts = [p.text for p in d.paragraphs]
    for t in d.tables:
        for row in t.rows:
            parts.extend(c.text for c in row.cells)
    return "\n".join(parts)


def test_case_memo_docx_has_cards_strings_notes_and_summary(group):
    from radar import models as m

    api = APIClient()
    c = api.post("/api/radar/cases", {"kind": "cartel", "ref": group, "with": ["members", "market"]}, format="json").json()
    board = c["board"]
    board["nodes"].append({"id": "custom:k1", "kind": "custom", "ref": "k1", "x": 900, "y": 0, "pinned": False, "title": "Namuna rahbar", "text": "Ikki sotuvçining umumiy rahbari (namuna)", "ctype": "person"})
    seller = next(n for n in board["nodes"] if n["kind"] == "seller")
    board["strings"].append({"id": "s:x", "a": "custom:k1", "b": seller["id"], "label": "rahbari"})
    board["notes"].append({"id": "n1", "text": "Ombor manzillarini tekşiriş kerak", "x": 0, "y": 400})
    assert api.patch(f"/api/radar/cases/{c['id']}", {"version": c["version"], "board": board}, format="json").status_code == 200

    r = api.get(f"/api/radar/cases/{c['id']}/memo.docx")
    assert r.status_code == 200 and r["Content-Type"].startswith("application/vnd.openxmlformats")
    text = _docx_text(b"".join(r.streaming_content))
    for expected in ("Ehtimoliy kartel", "Namuna A", "Namuna rahbar", "rahbari", "Ombor manzillarini", "19-modda", "Xulosa", "Manba"):
        assert expected in text, expected
    assert api.get("/api/radar/cases/999999/memo.docx").status_code == 404


def test_case_summary_template_names_cards_and_strings():
    from ziyrak.llm import KeywordLLM

    out = KeywordLLM().case_summary(
        "Namuna iş",
        [{"kind": "Ehtimoliy kartel", "title": "Gaz", "facts": ["Umumiy uluş: 75,0%"], "flags": ["19-modda"]}],
        [{"a": "Gaz", "b": "Namuna A", "label": "bir narx"}],
        ["Tekşiriş kerak"],
    )
    assert "Namuna iş" in out and "1 ta karta" in out and "1 ta boğlaniş" in out
