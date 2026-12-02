from pathlib import Path
from urllib.parse import quote

import pytest
from rest_framework.test import APIClient

from ziyrak.llm import FakeLLM

pytestmark = pytest.mark.django_db
FIX = Path(__file__).parent / "fixtures"
C1 = {
    "unfair": True,
    "category": "C1_unilateral_change",
    "law_refs": ["consumer:21"],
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


def _analyzed(api, company="Acme Market"):
    with open(FIX / "offer_numbered.txt", "rb") as fh:
        doc = api.post(
            "/api/documents", {"company": company, "title": "Oferta", "profile": "consumer_offer", "file": fh}, format="multipart"
        ).json()
    api.post(f"/api/versions/{doc['version_id']}/analyze?sync=1")
    findings = api.get(f"/api/versions/{doc['version_id']}/findings").json()
    return doc, next(f for f in findings if f["unfair"])


def test_set_law_refs_replaces_list(api):
    _, f = _analyzed(api)
    r = api.post(f"/api/findings/{f['id']}/laws", {"law_refs": ["competition:18", "consumer:21"]}, format="json")
    assert r.status_code == 200, r.content
    assert r.json()["law_refs"] == ["competition:18", "consumer:21"]
    assert [l["id"] for l in r.json()["laws"]] == ["competition:18", "consumer:21"]


def test_set_law_refs_can_empty_list(api):
    _, f = _analyzed(api)
    api.post(f"/api/findings/{f['id']}/review", {"decision": "confirmed"}, format="json")
    r = api.post(f"/api/findings/{f['id']}/laws", {"law_refs": []}, format="json")
    assert r.status_code == 200 and r.json()["law_refs"] == [] and r.json()["decision"] == "confirmed"


def test_set_law_refs_rejects_unknown_article(api):
    _, f = _analyzed(api)
    r = api.post(f"/api/findings/{f['id']}/laws", {"law_refs": ["competition:999"]}, format="json")
    assert r.status_code == 400
    assert api.get(f"/api/versions/{f['version_id']}/findings").json()[0]["law_refs"] == ["consumer:21"]


def test_company_graph_lists_documents_and_findings(api):
    doc, f = _analyzed(api)
    r = api.get("/api/companies/Acme%20Market")
    assert r.status_code == 200, r.content
    body = r.json()
    assert body["company"] == "Acme Market"
    [d] = body["documents"]
    assert d["id"] == doc["doc_id"] and d["version_id"] == doc["version_id"]
    assert any(x["id"] == f["id"] for x in d["findings"])
    assert d["collection"]["name"] == "Asosiy töplam"


def test_company_graph_handles_spaces(api):
    _analyzed(api, company="Oʻzbek Savdo Uyi")
    r = api.get("/api/companies/" + quote("Oʻzbek Savdo Uyi"))
    assert r.status_code == 200 and r.json()["company"] == "Oʻzbek Savdo Uyi"
    assert api.get("/api/companies/Yo%CA%BBq").status_code == 404


def test_version_detail_has_collection(api):
    doc, _ = _analyzed(api)
    v = api.get(f"/api/versions/{doc['version_id']}").json()
    assert v["document"]["collection"]["name"] == "Asosiy töplam"
