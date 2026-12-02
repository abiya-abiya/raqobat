from pathlib import Path

from ziyrak.segment import segment

FIX = Path(__file__).parent / "fixtures"


def test_segment_numbered():
    text = (FIX / "offer_numbered.txt").read_text(encoding="utf-8")
    clauses = segment(text, doc_id=1, version_id=7)
    numbered = [c for c in clauses if c.number]
    assert [c.number for c in numbered] == ["1", "1.1", "1.2", "2"]
    assert all(c.id.startswith("7:") for c in clauses)
    for c in clauses:
        assert text[c.start : c.end].strip() == c.text


def test_segment_unnumbered_text_splits_by_paragraph_and_length():
    sentence = "Platforma foydalanuvchi maʼlumotlarini uchinchi shaxslarga berishi mumkin. "
    big_block = sentence * 50  # one huge paragraph, about 3700 characters
    paras = "\n\n".join(sentence * 5 for _ in range(4))
    text = big_block + "\n\n" + paras
    assert len(text) >= 5000
    clauses = segment(text, doc_id=1, version_id=1)
    assert len(clauses) > 3
    assert all(len(c.text) <= 1500 for c in clauses)
    assert all(c.number is None for c in clauses)


def test_segment_modda_and_statya_headings():
    text = "3-modda. Birinchi.\nMatn davomi.\n4-modda. Ikkinchi.\nСтатья 5. Третья."
    clauses = segment(text, doc_id=1, version_id=2)
    assert [c.number for c in clauses] == ["3", "4", "5"]


def test_segment_long_without_sentences_is_cut():
    text = "a" * 4000
    clauses = segment(text, doc_id=1, version_id=1)
    assert all(len(c.text) <= 1500 for c in clauses)
    assert "".join(c.text for c in clauses) == text
