from datetime import datetime, timezone
from pathlib import Path

import pytest

from ziyrak.analyze import analyze_version
from ziyrak.laws.corpus import load_corpus
from ziyrak.laws.retrieve import Retriever
from ziyrak.llm import FakeLLM, KeywordLLM, LLMError, Recorder, ReplayLLM
from ziyrak.memstore import MemoryStore
from ziyrak.profiles import load_profile

MINI = Path(__file__).parent / "fixtures" / "laws_mini"
NOW = datetime(2026, 11, 25, tzinfo=timezone.utc)

C1_TEXT = "Kompaniya shartlarni istalgan vaqtda bir tomonlama oʻzgartirishi mumkin."
C2_TEXT = "Kompaniya yetkazib berishdagi kechikish uchun javobgar emas."
OFFER = f"1. Umumiy qoidalar.\n2. {C1_TEXT}\n3. {C2_TEXT}\n4. Toʻlov naqd yoki karta orqali."

C1_RESULT = {
    "unfair": True,
    "category": "C1_unilateral_change",
    "law_refs": ["consumer:21"],
    "severity": "high",
    "rationale": "Bu band isteʼmolchi roziligisiz shartlarni o'zgartirishga yo'l qo'yadi.",
    "quote": "bir tomonlama oʻzgartirishi mumkin",
}
C2_RESULT = {
    "unfair": True,
    "category": "C2_liability_exclusion",
    "law_refs": ["consumer:21"],
    "severity": "medium",
    "rationale": "Javobgarlikdan voz kechish.",
    "quote": "javobgar emas",
}


@pytest.fixture(scope="module")
def retriever():
    return Retriever(load_corpus(MINI))


@pytest.fixture
def setup():
    store = MemoryStore()
    doc = store.add_document("Acme", "Oferta", "consumer_offer", None)
    vid, _ = store.add_version(doc, OFFER, NOW)
    return store, vid, load_profile("consumer_offer")


def test_analyze_flags_unilateral_change(setup, retriever):
    store, vid, profile = setup
    llm = FakeLLM({"bir tomonlama": C1_RESULT})
    findings = analyze_version(store, vid, profile, retriever, llm)
    assert len(findings) == 1
    f = findings[0]
    assert f.unfair and f.category == "C1_unilateral_change"
    assert f.law_refs == ["consumer:21"]
    assert store.findings(vid)[0].category == "C1_unilateral_change"
    assert store.run_status(vid) == "done"
    # every clause counts as analyzed, also the ones triage passed over
    assert store.analyzed_clause_ids(vid) == {c.id for c in store.clauses(vid)}


def test_classify_rejects_unretrieved_law_ref(setup, retriever):
    store, vid, profile = setup
    bad = dict(C1_RESULT, law_refs=["competition:999", "consumer:21"])
    [f] = analyze_version(store, vid, profile, retriever, FakeLLM({"bir tomonlama": bad}))
    assert f.law_refs == ["consumer:21"]
    worse = dict(C1_RESULT, law_refs=["competition:999"])
    store2 = MemoryStore()
    doc = store2.add_document("Acme", "Oferta", "consumer_offer", None)
    vid2, _ = store2.add_version(doc, OFFER, NOW)
    [f2] = analyze_version(store2, vid2, profile, retriever, FakeLLM({"bir tomonlama": worse}))
    assert f2.law_refs == []


def test_classify_rejects_category_outside_profile(setup, retriever):
    store, vid, profile = setup
    seller_cat = dict(C1_RESULT, category="S2_price_parity")
    [f] = analyze_version(store, vid, profile, retriever, FakeLLM({"bir tomonlama": seller_cat}))
    assert f.unfair is False
    assert f.category is None and f.severity is None


def test_quote_not_in_clause_is_replaced(setup, retriever):
    store, vid, profile = setup
    r = dict(C1_RESULT, quote="matnda yoʻq iqtibos")
    [f] = analyze_version(store, vid, profile, retriever, FakeLLM({"bir tomonlama": r}))
    clause = next(c for c in store.clauses(vid) if c.id == f.clause_id)
    assert f.quote == clause.text[:200]
    assert C1_TEXT in f.quote


def test_analyze_resumes_after_llm_error(setup, retriever):
    store, vid, profile = setup
    rules = {"bir tomonlama": C1_RESULT, "javobgar emas": C2_RESULT}
    flaky = FakeLLM(rules, fail_on_classify_call=2)
    first = analyze_version(store, vid, profile, retriever, flaky)
    assert len(first) == 1
    assert store.run_status(vid) == "partial"
    assert len(store.findings(vid)) == 1
    second = analyze_version(store, vid, profile, retriever, FakeLLM(rules))
    assert store.run_status(vid) == "done"
    saved = store.findings(vid)
    assert len(saved) == 2
    assert len({f.clause_id for f in saved}) == 2
    assert len(second) == 1  # only the clause that was not done before


def test_rationale_converted_to_2026_alphabet(setup, retriever):
    store, vid, profile = setup
    [f] = analyze_version(store, vid, profile, retriever, FakeLLM({"bir tomonlama": C1_RESULT}))
    assert "özgartirişga" in f.rationale
    assert "o'z" not in f.rationale


def test_keyword_llm_finds_demo_clauses(setup, retriever):
    store, vid, profile = setup
    findings = analyze_version(store, vid, profile, retriever, KeywordLLM())
    cats = {f.category for f in findings if f.unfair}
    assert {"C1_unilateral_change", "C2_liability_exclusion"} <= cats
    for f in findings:
        assert f.quote in store.version_text(vid)


def test_recorder_and_replay(tmp_path):
    rec = Recorder(tmp_path)
    rec.save("classify", "abc", {"q": 1}, {"unfair": False}, {"input_tokens": 3})
    assert rec.load("classify", "abc")["response"] == {"unfair": False}
    assert rec.load("classify", "zzz") is None
    replay = ReplayLLM(tmp_path)
    with pytest.raises(LLMError):
        replay._call("classify", "missing", {})
