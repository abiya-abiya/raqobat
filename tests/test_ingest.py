from pathlib import Path

import pytest

from ziyrak.ingest.files import extract_text

FIX = Path(__file__).parent / "fixtures"


def test_extract_docx():
    text = extract_text(FIX / "sample.docx")
    assert "Komissiya miqdori 15 foizni tashkil etadi." in text
    assert "Jadvaldagi matn" in text


def test_extract_txt():
    assert "OMMAVIY OFERTA" in extract_text(FIX / "offer_numbered.txt")


def test_extract_unknown_ext_raises(tmp_path):
    p = tmp_path / "x.xlsx"
    p.write_bytes(b"x")
    with pytest.raises(ValueError):
        extract_text(p)


@pytest.mark.network
def test_fetch_text_lex_uz():
    from ziyrak.ingest.fetch import fetch_text

    assert len(fetch_text("https://lex.uz/docs/-6518381")) > 500
