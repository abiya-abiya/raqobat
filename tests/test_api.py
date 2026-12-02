from pathlib import Path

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
    "rationale": "Shartni bir tomonlama oʻzgartirish isteʼmolchi huquqini cheklaydi.",
    "quote": "bir tomonlama oʻzgartirishi mumkin",
}


@pytest.fixture
def api():
    from core import services

    services.override_llm(FakeLLM({"bir tomonlama": C1}))
    yield APIClient()
    services.override_llm(None)


def _upload(api, name="offer_numbered.txt", **extra):
    with open(FIX / name, "rb") as fh:
        data = {"company": "Acme", "title": "Oferta", "profile": "consumer_offer", "file": fh, **extra}
        return api.post("/api/documents", data, format="multipart")


def test_health(api):
    assert api.get("/api/health").json() == {"status": "ok"}


def test_profiles(api):
    names = {p["name"] for p in api.get("/api/profiles").json()}
    assert names == {"consumer_offer", "seller_agreement", "privacy_policy"}


def test_upload_analyze_review_directive_flow(api):
    r = _upload(api)
    assert r.status_code == 201, r.content
    body = r.json()
    assert body["created"] is True
    vid = body["version_id"]

    r = api.post(f"/api/versions/{vid}/analyze?sync=1")
    assert r.status_code == 200, r.content
    assert r.json()["status"] == "done"
    findings = api.get(f"/api/versions/{vid}/findings").json()
    unfair = [f for f in findings if f["unfair"]]
    assert len(unfair) >= 1
    f = unfair[0]
    assert f["category_label"] and f["laws"][0]["id"] == "consumer:21"
    assert f["clause"]["text"]

    r = api.post(f"/api/findings/{f['id']}/review", {"decision": "confirmed", "note": "ok"}, format="json")
    assert r.status_code == 200 and r.json()["decision"] == "confirmed"
    assert api.post(f"/api/findings/{f['id']}/review", {"decision": "x"}, format="json").status_code == 400

    r = api.get(f"/api/versions/{vid}/directive.docx")
    assert r.status_code == 200
    assert r["Content-Type"].startswith("application/vnd.openxmlformats-officedocument.wordprocessingml")

    docs = api.get("/api/documents").json()
    assert docs[0]["company"] == "Acme" and docs[0]["latest_version"]["id"] == vid
    stats = api.get("/api/stats").json()
    assert stats["by_category"]["C1_unilateral_change"] >= 1


def test_same_upload_twice_creates_no_new_version(api):
    first = _upload(api).json()
    r = api.post(f"/api/documents/{first['doc_id']}/versions", {"text": Path(FIX / 'offer_numbered.txt').read_text(encoding='utf-8')}, format="json")
    assert r.status_code == 200 and r.json() == {"version_id": first["version_id"], "created": False}


def test_documents_requires_exactly_one_source(api):
    r = api.post("/api/documents", {"company": "A", "title": "B", "profile": "consumer_offer"}, format="multipart")
    assert r.status_code == 422
    with open(FIX / "offer_numbered.txt", "rb") as fh:
        r = api.post(
            "/api/documents",
            {"company": "A", "title": "B", "profile": "consumer_offer", "url": "https://example.com", "file": fh},
            format="multipart",
        )
    assert r.status_code == 422


def test_unknown_profile_rejected(api):
    r = _upload(api, profile="nope")
    assert r.status_code == 400


def test_diff_endpoint(api):
    first = _upload(api).json()
    doc_id = first["doc_id"]
    new_text = "1. Umumiy qoidalar\n1.1. Komissiya 15% boʻladi."
    r = api.post(f"/api/documents/{doc_id}/versions", {"text": new_text, "effective_date": "2026-12-01"}, format="json")
    assert r.status_code == 201
    second = r.json()["version_id"]
    diff = api.get(f"/api/documents/{doc_id}/diff", {"from_id": first["version_id"], "to_id": second}).json()
    assert any(d["op"] == "changed" for d in diff["items"])
    versions = api.get(f"/api/documents/{doc_id}/versions").json()
    assert len(versions) == 2
    assert versions[1]["notice"]["days"] is not None


def test_law_article(api):
    r = api.get("/api/laws/competition:18")
    assert r.status_code == 200 and "Ustun" in r.json()["title"]
    assert api.get("/api/laws/competition:999").status_code == 404


def test_stats_count_only_latest_version_of_each_document(api):
    first = _upload(api).json()
    api.post(f"/api/versions/{first['version_id']}/analyze?sync=1")
    text = (FIX / "offer_numbered.txt").read_text(encoding="utf-8") + "\n3. Qoʻshimcha band."
    second = api.post(f"/api/documents/{first['doc_id']}/versions", {"text": text}, format="json").json()
    api.post(f"/api/versions/{second['version_id']}/analyze?sync=1")
    stats = api.get("/api/stats").json()
    # the same unfair clause exists in both versions; it is counted once
    assert stats["by_category"] == {"C1_unilateral_change": 1}
    assert stats["totals"]["unfair"] == 1


def test_stats_count_notice_violations(api):
    first = _upload(api).json()
    late = api.post(
        f"/api/documents/{first['doc_id']}/versions",
        {"text": "1. Yangi tahrir.", "effective_date": "2000-01-05"},
        format="json",
    )
    assert late.status_code == 201
    # a document's first edition is not a change, so its date never counts
    with open(FIX / "offer_numbered.txt", "rb") as fh:
        api.post(
            "/api/documents",
            {"company": "B", "title": "C", "profile": "consumer_offer", "file": fh, "effective_date": "2000-01-01"},
            format="multipart",
        )
    stats = api.get("/api/stats").json()
    assert stats["totals"]["notice_violations"] == 1
