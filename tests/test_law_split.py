from pathlib import Path

from ziyrak.laws.lexuz import parse_lex_page
from ziyrak.laws.split import slugify_code, split_law_text

FIX = Path(__file__).parent / "fixtures"


def test_split_law_text_modda_headings():
    text = "Kirish matni.\n1-modda. Asosiy tushunchalar\nMatn bir.\n2-1-modda. Qoʻshimcha\nMatn ikki."
    arts = split_law_text(text, "mylaw", source="file", act="Mening qonunim")
    assert [a.article for a in arts] == ["1", "2-1"]
    assert arts[0].id == "mylaw:1" and arts[0].title == "Asosiy tushunchalar"
    assert arts[0].text == "Matn bir." and arts[1].law == "mylaw" and arts[1].act == "Mening qonunim"


def test_split_law_text_statya_headings():
    arts = split_law_text("Статья 5. Цели\nТекст.\nСтатья 6. Права\nЕщё текст.", "ru")
    assert [(a.article, a.title) for a in arts] == [("5", "Цели"), ("6", "Права")]


def test_split_law_text_numbered_headings():
    arts = split_law_text("1. Umumiy qoidalar\nBirinchi.\n2. Yakuniy qoidalar\nIkkinchi.", "reg")
    assert [a.article for a in arts] == ["1", "2"]


def test_split_law_text_without_headings_uses_chunks():
    sentence = "Bu qoida har bir xodim uchun majburiy hisoblanadi. "
    arts = split_law_text(sentence * 70, "ichki")
    assert len(arts) == 3
    assert all(len(a.text) <= 1500 for a in arts)
    assert [a.article for a in arts] == ["1", "2", "3"]


def test_split_law_text_empty():
    assert split_law_text("   \n ", "x") == []


def test_parse_lex_page_fixture():
    act, arts = parse_lex_page((FIX / "lex_mini.html").read_text(encoding="utf-8"), "x", "https://lex.uz/docs/-1")
    assert "Sinov" in act
    assert [a.id for a in arts] == ["x:1", "x:2-1"]
    assert arts[0].text == "Ushbu Qonunning maqsadi sinovdir."
    assert arts[1].title == "Qoʻshimcha"


def test_slugify_code():
    assert slugify_code("Şaxsga doir maʼlumotlar töğrisida") == "shaxsga_doir_malumotlar"
    assert slugify_code("Ichki qoidalar 2026") == "ichki_qoidalar_2026"
    assert slugify_code("Закон о связи") == "zakon_o_svyazi"
