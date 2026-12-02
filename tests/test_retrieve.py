from pathlib import Path

import pytest

from ziyrak.laws.corpus import load_corpus
from ziyrak.laws.retrieve import Retriever, tokenize

MINI = Path(__file__).parent / "fixtures" / "laws_mini"


@pytest.fixture(scope="module")
def retriever():
    return Retriever(load_corpus(MINI))


def test_bm25_finds_dominance_article(retriever):
    ids = [a.id for a in retriever.search("ustun mavqe suiisteʼmol", k=3)]
    assert "competition:18" in ids


def test_search_matches_across_spellings(retriever):
    # old-style apostrophes and the 2026 alphabet hit the same article
    a = [x.id for x in retriever.search("shartnomaning iste'molchi huquqlarini cheklab qo'yadigan shartlari", k=2)]
    b = [x.id for x in retriever.search("şartnomaning isteʼmolçi huquqlarini çeklab qöyadigan şartlari", k=2)]
    assert "consumer:21" in a and a == b


def test_search_k_limit(retriever):
    assert len(retriever.search("shartnoma", k=2)) == 2
    assert retriever.search("", k=3) == []


def test_tokenize_adds_prefix_stems():
    toks = tokenize("Mavqeni")
    assert "mavqeni" in toks and "mavqe" in toks


@pytest.mark.gpu
def test_dense_rerank_runs():
    r = Retriever(load_corpus(MINI), dense=True)
    assert r.search("ustun mavqe", k=2)


def test_empty_retriever_returns_nothing():
    assert Retriever([]).search("har qanday soʻrov", k=3) == []
