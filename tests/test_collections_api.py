from pathlib import Path

import pytest
from rest_framework.test import APIClient

from ziyrak.llm import FakeLLM

pytestmark = pytest.mark.django_db
FIX = Path(__file__).parent / "fixtures"
C1 = {
    "unfair": True,
    "category": "C1_unilateral_change",
    "law_refs": [],
    "severity": "high",
    "rationale": "r",
    "quote": "bir tomonlama oʻzgartirishi mumkin",
}


@pytest.fixture
def api():
    from core import services

    services.override_llm(FakeLLM({"bir tomonlama": C1}))
    yield APIClient()
    services.override_llm(None)


def _text_source(api, title, text):
    r = api.post("/api/sources", {"title": title, "text": text}, format="multipart")
    assert r.status_code == 201, r.content
    return r.json()


def test_sources_create_from_text_and_list(api):
    src = _text_source(api, "Ichki qoidalar", "1-modda. Narx\nNarxni bir tomonlama oʻzgartirish taqiqlanadi.\n2-modda. Rozilik\nMatn.")
    assert src["code"] == "ichki_qoidalar" and src["n_articles"] == 2 and src["kind"] == "text"
    codes = {s["code"] for s in api.get("/api/sources").json()}
    assert {"ichki_qoidalar", "competition"} <= codes  # built-in laws are imported on first use
    detail = api.get(f"/api/sources/{src['id']}").json()
    assert [a["article"] for a in detail["articles"]] == ["1", "2"]
    assert api.post("/api/sources", {"title": "X"}, format="multipart").status_code == 422


def test_delete_builtin_source_is_refused(api):
    sources = api.get("/api/sources").json()
    builtin = next(s for s in sources if s["kind"] == "builtin")
    assert api.delete(f"/api/sources/{builtin['id']}").status_code == 409
    own = _text_source(api, "Oʻchiriladigan", "1-modda. A\nMatn.")
    assert api.delete(f"/api/sources/{own['id']}").status_code == 204


def test_collections_crud(api):
    src = _text_source(api, "Qoidalar", "1-modda. A\nMatn.")
    r = api.post("/api/collections", {"name": "Mening toʻplamim", "description": "d", "source_ids": [src["id"]]}, format="json")
    assert r.status_code == 201, r.content
    col = r.json()
    assert col["name"] == "Mening toʻplamim" and [s["id"] for s in col["sources"]] == [src["id"]]
    listed = api.get("/api/collections").json()
    assert any(c["id"] == col["id"] and c["n_sources"] == 1 for c in listed)
    r = api.patch(f"/api/collections/{col['id']}", {"name": "Yangi nom", "source_ids": []}, format="json")
    assert r.json()["name"] == "Yangi nom" and r.json()["sources"] == []
    assert api.delete(f"/api/collections/{col['id']}").status_code == 204


def test_document_uses_selected_collection(api):
    src = _text_source(api, "Narx qoidasi", "1-modda. Narx\nNarxni bir tomonlama oʻzgartirish taqiqlanadi.")
    col = api.post("/api/collections", {"name": "Narx", "source_ids": [src["id"]]}, format="json").json()
    with open(FIX / "offer_numbered.txt", "rb") as fh:
        doc = api.post(
            "/api/documents",
            {"company": "Acme", "title": "Oferta", "profile": "consumer_offer", "file": fh, "collection": col["id"]},
            format="multipart",
        ).json()
    assert api.get(f"/api/documents/{doc['doc_id']}").json()["collection"]["id"] == col["id"]
    r = api.post(f"/api/versions/{doc['version_id']}/analyze?sync=1")
    assert r.status_code == 200
    # the fake LLM cites nothing; retrieval ran over the chosen collection only
    from core import services

    assert set(services.get_retriever(col["id"]).by_id) == {f"{src['code']}:1"}


def test_document_without_collection_uses_default(api):
    with open(FIX / "offer_numbered.txt", "rb") as fh:
        doc = api.post("/api/documents", {"company": "A", "title": "B", "profile": "consumer_offer", "file": fh}, format="multipart").json()
    detail = api.get(f"/api/documents/{doc['doc_id']}").json()
    assert detail["collection"]["name"] == "Asosiy töplam"


def test_analyze_rejects_empty_collection(api):
    col = api.post("/api/collections", {"name": "Boʻsh", "source_ids": []}, format="json").json()
    with open(FIX / "offer_numbered.txt", "rb") as fh:
        doc = api.post(
            "/api/documents",
            {"company": "A", "title": "B", "profile": "consumer_offer", "file": fh, "collection": col["id"]},
            format="multipart",
        ).json()
    r = api.post(f"/api/versions/{doc['version_id']}/analyze?sync=1")
    assert r.status_code == 422
    assert "manba" in r.json()["detail"]


def test_law_article_endpoint_reads_database(api):
    src = _text_source(api, "Maxsus", "3-modda. Maxsus qoida\nMaxsus matn.")
    r = api.get(f"/api/laws/{src['code']}:3")
    assert r.status_code == 200 and r.json()["title"] == "Maxsus qoida" and r.json()["law_title"] == "Maxsus"
