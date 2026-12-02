"""Legal sources and collections: import, creation and lookup.

A legal source is a law, regulation or internal rule set split into articles.
A collection is a saved set of sources; every document is checked only
against the articles of its collection.
"""

from __future__ import annotations

import json
from pathlib import Path
from urllib.parse import urlparse

from django.conf import settings
from django.db import transaction

from ziyrak.ingest.fetch import fetch_text
from ziyrak.ingest.files import extract_text
from ziyrak.laws.lexuz import fetch_lex, parse_lex_page
from ziyrak.laws.split import slugify_code, split_law_text
from ziyrak.models import LawArticle
from ziyrak.profiles import LAW_LABELS

from . import models as m

DEFAULT_COLLECTION = "Asosiy töplam"
LAWS_DIR = settings.ROOT_DIR / "data" / "laws"


def _save_articles(source: m.LegalSource, articles: list[LawArticle]) -> None:
    m.SourceArticle.objects.bulk_create(
        [
            m.SourceArticle(source=source, article=a.article, title=a.title[:500], text=a.text, position=i)
            for i, a in enumerate(articles)
        ]
    )


def import_builtin_sources(laws_dir: Path = LAWS_DIR) -> int:
    """Load data/laws/*.jsonl as built-in sources. Returns how many were created."""
    created = 0
    manifest_path = Path(laws_dir) / "manifest.json"
    manifest = (
        {row["law"]: row for row in json.loads(manifest_path.read_text(encoding="utf-8"))}
        if manifest_path.exists()
        else {}
    )
    for path in sorted(Path(laws_dir).glob("*.jsonl")):
        code = path.stem
        if m.LegalSource.objects.filter(code=code).exists():
            continue
        articles = [LawArticle(**json.loads(line)) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]
        meta = manifest.get(code, {})
        with transaction.atomic():
            source = m.LegalSource.objects.create(
                code=code,
                title=LAW_LABELS.get(code, code),
                act=meta.get("act") or (articles[0].act if articles else ""),
                url=meta.get("source") or (articles[0].source if articles else None),
                kind="builtin",
            )
            _save_articles(source, articles)
        created += 1
    return created


def ensure_builtin() -> None:
    if not m.LegalSource.objects.filter(kind="builtin").exists():
        import_builtin_sources()


def default_collection() -> m.Collection:
    ensure_builtin()
    col = m.Collection.objects.filter(name=DEFAULT_COLLECTION).first()
    if col is None:
        col = m.Collection.objects.create(
            name=DEFAULT_COLLECTION,
            description="Beşta asosiy qonun: raqobat, isteʼmolçilar huquqlari, elektron tijorat, reklama, şaxsiy maʼlumotlar.",
        )
        col.sources.set(m.LegalSource.objects.filter(kind="builtin"))
    return col


def _unique_code(base: str) -> str:
    code, n = base, 2
    while m.LegalSource.objects.filter(code=code).exists():
        code = f"{base[:36]}_{n}"
        n += 1
    return code


def create_source(
    title: str,
    *,
    url: str | None = None,
    path: Path | None = None,
    text: str | None = None,
    code: str | None = None,
) -> tuple[m.LegalSource, bool]:
    """Create a source from a URL, a file or pasted text. An already imported URL returns the existing source."""
    if sum(x is not None and x != "" for x in (url, path, text)) != 1:
        raise ValueError("Havola, fayl yoki matndan faqat bittasini bering.")
    if url:
        existing = m.LegalSource.objects.filter(url=url).first()
        if existing:
            return existing, False
    code = _unique_code(slugify_code(code or title))
    kind = "text"
    act = title
    if url:
        host = urlparse(url).hostname or ""
        if host.endswith("lex.uz"):
            kind = "lexuz"
            page_act, articles = parse_lex_page(fetch_lex(url), code, url)
            act = page_act or title
            if not articles:  # not an act page: fall back to plain text
                articles = split_law_text(fetch_text(url), code, source=url, act=act)
        else:
            kind = "url"
            articles = split_law_text(fetch_text(url), code, source=url, act=title)
    elif path is not None:
        kind = "file"
        articles = split_law_text(extract_text(Path(path)), code, source=Path(path).name, act=title)
    else:
        articles = split_law_text(text or "", code, act=title)
    if not articles:
        raise ValueError("Matndan modda ajratib bölmadi: matn böş yoki öqib bölmaydi.")
    with transaction.atomic():
        source = m.LegalSource.objects.create(code=code, title=title, act=act, url=url or None, kind=kind)
        _save_articles(source, articles)
    return source, True


def _to_article(row: m.SourceArticle) -> LawArticle:
    s = row.source
    return LawArticle(
        id=f"{s.code}:{row.article}",
        law=s.code,
        article=row.article,
        title=row.title,
        text=row.text,
        source=s.url or "",
        act=s.act or s.title,
    )


def collection_articles(collection_id: int) -> list[LawArticle]:
    rows = m.SourceArticle.objects.filter(source__collections__id=collection_id).select_related("source")
    return [_to_article(r) for r in rows.order_by("source__code", "position")]


def collection_key(collection_id: int) -> tuple:
    """Changes whenever the collection's set of sources changes (sources themselves are immutable)."""
    # (id, created_at): a deleted source's id can be reused by a new one, its creation time cannot
    rows = m.Collection.sources.through.objects.filter(collection_id=collection_id).values_list(
        "legalsource_id", "legalsource__created_at"
    )
    return (collection_id, tuple(sorted((i, t.isoformat()) for i, t in rows)))


def article(law_id: str) -> LawArticle | None:
    code, _, number = law_id.partition(":")
    row = m.SourceArticle.objects.select_related("source").filter(source__code=code, article=number).first()
    return _to_article(row) if row else None


def source_title(code: str) -> str:
    if code in LAW_LABELS:
        return LAW_LABELS[code]
    src = m.LegalSource.objects.filter(code=code).values_list("title", flat=True).first()
    return src or code
