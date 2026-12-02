from datetime import datetime, timezone

from docx import Document

from ziyrak.directive import build_directive, law_ref_label
from ziyrak.models import Finding

DOC = {"company": "Acme Market", "title": "Ommaviy oferta", "url": "https://example.com/oferta"}
VER = {"fetched_at": datetime(2026, 11, 20, tzinfo=timezone.utc)}


def _f(i, decision="pending", unfair=True):
    return Finding(
        id=i,
        version_id=1,
        clause_id=f"1:{i}",
        unfair=unfair,
        category="C1_unilateral_change" if unfair else None,
        law_refs=["consumer:21", "competition:18"] if unfair else [],
        severity="high" if unfair else None,
        rationale=f"Asos {i}",
        quote=f"Band matni {i}",
        model="fake",
        decision=decision,
    )


def _text(doc):
    return "\n".join(p.text for p in doc.paragraphs)


def test_directive_contains_table_rows(tmp_path):
    findings = [_f(1), _f(2), _f(3, unfair=False)]
    out = build_directive(DOC, VER, findings, tmp_path / "d.docx")
    d = Document(str(out))
    assert "Körsatma (loyiha)" in _text(d)
    assert "LOYIHA" in _text(d)
    table = d.tables[0]
    assert len(table.rows) == 2 + 1  # unfair findings + header
    assert [c.text for c in table.rows[0].cells] == ["№", "Band", "Toifa", "Qonun moddasi", "Asos"]
    assert "Band matni 1" in table.rows[1].cells[1].text
    assert "18-modda" in table.rows[1].cells[3].text
    body = _text(d)
    assert "Acme Market" in body and "30 kun içida" in body
    assert "Yakuniy qaror inspektor tomonidan qabul qilinadi." in body


def test_directive_only_confirmed_when_any_confirmed(tmp_path):
    findings = [_f(1, "confirmed"), _f(2), _f(3, "rejected")]
    d = Document(str(build_directive(DOC, VER, findings, tmp_path / "d.docx")))
    assert len(d.tables[0].rows) == 1 + 1
    assert "LOYIHA" not in _text(d).replace("Körsatma (loyiha)", "")


def test_law_ref_label():
    assert law_ref_label("competition:18") == "«Raqobat töğrisida»gi Qonun, 18-modda"
    assert law_ref_label("consumer:12-1") == "«Isteʼmolçilarning huquqlarini himoya qiliş töğrisida»gi Qonun, 12¹-modda"
