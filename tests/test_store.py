from datetime import datetime, timezone

import pytest

from ziyrak.models import Clause, Finding

pytestmark = pytest.mark.django_db


@pytest.fixture
def store():
    from core.store import DjangoStore

    return DjangoStore()


def _now():
    return datetime(2026, 11, 25, 10, 0, tzinfo=timezone.utc)


def _finding(version_id, clause_id, **kw):
    base = dict(
        version_id=version_id,
        clause_id=clause_id,
        unfair=True,
        category="C1_unilateral_change",
        law_refs=["consumer:4"],
        severity="high",
        rationale="r",
        quote="q",
        model="fake",
    )
    base.update(kw)
    return Finding(**base)


def test_add_version_same_hash_returns_existing(store):
    doc = store.add_document("Acme", "Oferta", "consumer_offer", "https://example.com/oferta")
    v1, created1 = store.add_version(doc, "Band 1.\n\nBand   2.", _now())
    v2, created2 = store.add_version(doc, "Band 1. Band 2.", _now())
    assert created1 is True
    assert (v2, created2) == (v1, False)
    assert len(store.versions(doc)) == 1


def test_review_updates_decision(store):
    doc = store.add_document("Acme", "Oferta", "consumer_offer", None)
    vid, _ = store.add_version(doc, "1. Matn", _now())
    store.save_clauses(vid, [Clause(id=f"{vid}:0", doc_id=doc, version_id=vid, number="1", text="Matn", start=0, end=7)])
    fid = store.save_finding(_finding(vid, f"{vid}:0"))
    store.review(fid, "confirmed", "ok")
    [f] = store.findings(vid)
    assert (f.id, f.decision, f.note) == (fid, "confirmed", "ok")
    with pytest.raises(ValueError):
        store.review(fid, "maybe")


def test_analyzed_clause_ids(store):
    doc = store.add_document("Acme", "Oferta", "consumer_offer", None)
    vid, _ = store.add_version(doc, "1. A\n2. B\n3. C", _now())
    clauses = [
        Clause(id=f"{vid}:{i}", doc_id=doc, version_id=vid, number=str(i + 1), text=t, start=0, end=1)
        for i, t in enumerate("ABC")
    ]
    store.save_clauses(vid, clauses)
    assert store.analyzed_clause_ids(vid) == set()
    store.save_finding(_finding(vid, f"{vid}:0"))
    store.mark_analyzed(vid, [f"{vid}:2"])
    assert store.analyzed_clause_ids(vid) == {f"{vid}:0", f"{vid}:2"}
    assert [c.id for c in store.clauses(vid)] == [c.id for c in clauses]


def test_run_status_and_documents(store):
    doc = store.add_document("Acme", "Oferta", "consumer_offer", None, synthetic=True)
    vid, _ = store.add_version(doc, "x", _now())
    store.set_run_status(vid, "partial")
    assert store.versions(doc)[0]["run_status"] == "partial"
    [d] = store.list_documents()
    assert d["company"] == "Acme" and d["synthetic"] is True and d["versions"] == 1
    assert store.version_text(vid) == "x"
