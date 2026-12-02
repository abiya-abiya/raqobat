from ziyrak.bench import metrics, predict
from ziyrak.llm import KeywordLLM

G = [
    {"id": "a", "unfair": True, "category": "C1_unilateral_change", "law_refs": ["consumer:21"]},
    {"id": "b", "unfair": True, "category": "C2_liability_exclusion", "law_refs": ["consumer:21"]},
    {"id": "c", "unfair": True, "category": "C3_refund_limit", "law_refs": ["consumer:21"]},
    {"id": "d", "unfair": False, "category": None, "law_refs": []},
    {"id": "e", "unfair": False, "category": None, "law_refs": []},
]


def test_metrics_perfect():
    pred = {g["id"]: dict(g) for g in G}
    m = metrics(G, pred)
    assert (m["precision"], m["recall"], m["f1"]) == (1.0, 1.0, 1.0)
    assert m["category_accuracy"] == 1.0 and m["law_ref_hit"] == 1.0 and m["n"] == 5


def test_metrics_known_case():
    pred = {
        "a": {"unfair": True, "category": "C1_unilateral_change", "law_refs": ["consumer:21"]},  # TP
        "b": {"unfair": True, "category": "C3_refund_limit", "law_refs": []},  # TP, wrong category, no ref
        "c": {"unfair": False, "category": None, "law_refs": []},  # FN
        "d": {"unfair": True, "category": "C1_unilateral_change", "law_refs": []},  # FP
    }  # "e" missing from pred counts as predicted fair
    m = metrics(G, pred)
    assert (m["precision"], m["recall"], m["f1"]) == (0.667, 0.667, 0.667)
    assert m["category_accuracy"] == 0.5
    assert m["law_ref_hit"] == 0.5


def test_predict_with_keyword_baseline():
    gold = [
        {"id": "x1", "doc_slug": "s", "profile": "consumer_offer", "text": "Kompaniya shartlarni bir tomonlama oʻzgartiradi.", "unfair": True},
        {"id": "x2", "doc_slug": "s", "profile": "consumer_offer", "text": "Foydalanuvchi parolni sir saqlaydi.", "unfair": False},
    ]
    pred = predict(gold, KeywordLLM())
    assert pred["x1"]["unfair"] is True and pred["x1"]["category"] == "C1_unilateral_change"
    assert pred["x2"]["unfair"] is False
