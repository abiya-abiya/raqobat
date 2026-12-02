"""Law-article retrieval: BM25, with optional bge-m3 dense rerank."""

from __future__ import annotations

import hashlib
import re
from pathlib import Path

from rank_bm25 import BM25Okapi

from ..models import LawArticle
from ..text.alifbo import to_new

_WORD = re.compile(r"\w+", re.UNICODE)
STEM = 5  # Uzbek is agglutinative: a 5-letter prefix joins mavqe/mavqeni/mavqega
DENSE_MODEL = "BAAI/bge-m3"


def tokenize(text: str) -> list[str]:
    # Normalize spelling first so oʻ / o' / ö and sh / ş give the same token.
    norm = to_new(text).lower()
    out: list[str] = []
    for w in _WORD.findall(norm):
        out.append(w)
        if len(w) > STEM and not w.isdigit():
            out.append(w[:STEM])
    return out


class Retriever:
    def __init__(self, articles: list[LawArticle], dense: bool = False, cache_dir: Path | None = None):
        self.articles = list(articles)
        self.by_id = {a.id: a for a in self.articles}
        self.dense = dense
        self.cache_dir = cache_dir
        # rank_bm25 cannot index an empty corpus (a collection without sources)
        self._bm25 = BM25Okapi([tokenize(f"{a.title} {a.title} {a.text}") for a in self.articles]) if self.articles else None
        self._model = None
        self._emb = None

    def search(self, query: str, k: int = 5) -> list[LawArticle]:
        tokens = tokenize(query)
        if not tokens or self._bm25 is None:
            return []
        scores = self._bm25.get_scores(tokens)
        order = sorted(range(len(self.articles)), key=lambda i: scores[i], reverse=True)
        if not self.dense:
            return [self.articles[i] for i in order[:k]]
        return self._rerank(query, order[:20])[:k]

    # Dense rerank. Imported lazily so BM25 works without torch installed.
    def _ensure_dense(self):
        if self._model is not None:
            return
        import numpy as np
        import torch
        from sentence_transformers import SentenceTransformer

        device = "cuda" if torch.cuda.is_available() else "cpu"
        self._model = SentenceTransformer(DENSE_MODEL, device=device)
        key = hashlib.sha1("|".join(a.id for a in self.articles).encode()).hexdigest()[:12]
        cache = (self.cache_dir or Path("data/laws")) / f"emb-{key}.npy"
        if cache.exists():
            self._emb = np.load(cache)
        else:
            texts = [f"{a.title}\n{a.text[:2000]}" for a in self.articles]
            self._emb = self._model.encode(texts, batch_size=8, normalize_embeddings=True)
            cache.parent.mkdir(parents=True, exist_ok=True)
            np.save(cache, self._emb)

    def _rerank(self, query: str, candidates: list[int]) -> list[LawArticle]:
        self._ensure_dense()
        q = self._model.encode([query], normalize_embeddings=True)[0]
        sims = {i: float(self._emb[i] @ q) for i in candidates}
        return [self.articles[i] for i in sorted(candidates, key=lambda i: sims[i], reverse=True)]
