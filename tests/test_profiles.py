from pathlib import Path

import pytest

from ziyrak.laws.corpus import load_corpus
from ziyrak.models import LAWS, TAXONOMY
from ziyrak.profiles import CATEGORY_LABELS, list_profiles, load_profile

MINI = Path(__file__).parent / "fixtures" / "laws_mini"
REAL = Path(__file__).parent.parent / "data" / "laws"


def test_list_profiles():
    assert set(list_profiles()) == {"consumer_offer", "seller_agreement", "privacy_policy"}


def test_every_profile_category_in_taxonomy():
    for name in list_profiles():
        p = load_profile(name)
        assert p.categories, name
        assert set(p.categories) <= set(TAXONOMY), name
        assert set(p.laws) <= set(LAWS), name
        assert set(p.keywords) <= set(p.categories), name


def test_profile_contents():
    assert load_profile("seller_agreement").categories[:2] == ["S1_exclusivity", "S2_price_parity"]
    assert "C1_unilateral_change" in load_profile("seller_agreement").categories
    assert load_profile("privacy_policy").categories == ["C5_forced_data_consent", "X_other_violation"]
    assert set(CATEGORY_LABELS) == set(TAXONOMY)


def test_profile_anchors_exist_in_corpus():
    ids = {a.id for a in load_corpus(REAL)}
    for name in list_profiles():
        p = load_profile(name)
        for cat, anchors in p.anchors.items():
            assert set(anchors) <= ids, (name, cat)


def test_unknown_profile_raises():
    with pytest.raises(KeyError):
        load_profile("nope")


def test_load_corpus_filters_by_law():
    all_articles = load_corpus(MINI)
    comp = load_corpus(MINI, laws=["competition"])
    assert {a.law for a in comp} == {"competition"}
    assert 0 < len(comp) < len(all_articles)
    assert "competition:18" in {a.id for a in comp}
