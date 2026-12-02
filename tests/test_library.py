from pathlib import Path

import pytest

pytestmark = pytest.mark.django_db
ROOT = Path(__file__).resolve().parent.parent
FIX = Path(__file__).parent / "fixtures"


@pytest.fixture
def lib():
    from core import library

    return library


def test_import_builtin_sources_loads_jsonl(lib):
    from core import models as m

    assert lib.import_builtin_sources(ROOT / "data" / "laws") == 5
    assert lib.import_builtin_sources(ROOT / "data" / "laws") == 0  # idempotent
    comp = m.LegalSource.objects.get(code="competition")
    assert comp.kind == "builtin" and comp.articles.count() == 49
    assert lib.article("competition:18").title.startswith("Ustun mavqeni")


def test_create_source_from_text_splits_articles(lib):
    src, created = lib.create_source("Ichki qoidalar", text="1-modda. Maqsad\nMatn.\n2-modda. Tartib\nMatn ikki.")
    assert created and src.code == "ichki_qoidalar" and src.kind == "text"
    assert [a.article for a in src.articles.all()] == ["1", "2"]
    again, created2 = lib.create_source("Ichki qoidalar", text="1-modda. Boshqa\nMatn.")
    assert created2 and again.code == "ichki_qoidalar_2"


def test_create_source_rejects_text_without_articles(lib):
    with pytest.raises(ValueError):
        lib.create_source("Bo'sh", text="   ")


def test_create_source_from_same_url_returns_existing(lib, monkeypatch):
    html = (FIX / "lex_mini.html").read_text(encoding="utf-8")
    monkeypatch.setattr(lib, "fetch_lex", lambda url: html)
    first, created = lib.create_source("Sinov qonuni", url="https://lex.uz/docs/-1")
    second, created2 = lib.create_source("Sinov qonuni", url="https://lex.uz/docs/-1")
    assert created and not created2 and first.id == second.id
    assert first.kind == "lexuz" and first.articles.count() == 2


def test_collection_articles_only_from_its_sources(lib):
    from core import models as m

    a, _ = lib.create_source("Birinchi", text="1-modda. A\nMatn A.")
    b, _ = lib.create_source("Ikkinchi", text="1-modda. B\nMatn B.")
    col = m.Collection.objects.create(name="Faqat birinchi")
    col.sources.add(a)
    arts = lib.collection_articles(col.id)
    assert [x.id for x in arts] == [f"{a.code}:1"]
    assert arts[0].law == a.code and arts[0].text == "Matn A."


def test_retriever_cache_follows_collection_changes(lib):
    from core import models as m
    from core import services

    a, _ = lib.create_source("Birinchi", text="1-modda. Narx\nNarx bir tomonlama oʻzgartirilmaydi.")
    b, _ = lib.create_source("Ikkinchi", text="1-modda. Rozilik\nShaxsiy maʼlumotga rozilik.")
    col = m.Collection.objects.create(name="Toʻplam")
    col.sources.add(a)
    assert set(services.get_retriever(col.id).by_id) == {f"{a.code}:1"}
    col.sources.add(b)
    assert set(services.get_retriever(col.id).by_id) == {f"{a.code}:1", f"{b.code}:1"}


def test_default_collection_has_builtin_sources(lib):
    col = lib.default_collection()
    assert col.sources.count() == 5
    assert lib.default_collection().id == col.id


def test_profiles_include_other_violation():
    from ziyrak.models import TAXONOMY
    from ziyrak.profiles import CATEGORY_LABELS, list_profiles, load_profile

    assert "X_other_violation" in TAXONOMY and CATEGORY_LABELS["X_other_violation"] == "Boşqa qoidabuziliş"
    for name in list_profiles():
        assert "X_other_violation" in load_profile(name).categories
