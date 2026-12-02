from datetime import date

import pytest
from docx import Document

from ziyrak.market.memo import SECTIONS, build_memo, select_signals
from ziyrak.text.alifbo import to_new

MARKET = {"code": "lpg", "title": "Suyultirilgan gaz", "unit": "tonna", "synthetic_share": 1.0}
SELLERS = [{"id": 1, "name": "Namuna Savdo MÇJ 1", "synthetic": True}, {"id": 2, "name": "Namuna Tong MÇJ 2", "synthetic": True}]


def _signal(i=1, decision="pending"):
    return {
        "id": i, "kind": "parallel_price", "kind_label": "Parallel narx", "start": "2026-10-01", "end": "2026-10-14",
        "score": 0.81, "sellers": [{"id": 1, "name": "Namuna Savdo MÇJ 1"}, {"id": 2, "name": "Namuna Tong MÇJ 2"}],
        "evidence": {"share": 0.8, "median_rise": 0.12}, "law_refs": ["competition:19", "competition:29"],
        "explanation": "4 ta sotuvçi narxni bir vaqtda oşirdi.", "decision": decision, "note": "",
    }


def _text(path) -> list[str]:
    doc = Document(str(path))
    out = [p.text for p in doc.paragraphs]
    for t in doc.tables:
        for row in t.rows:
            out += [c.text for c in row.cells]
    return out


def _build(tmp_path, signals, affiliations=None):
    return build_memo(MARKET, signals, SELLERS, affiliations or [{"a": 1, "b": 2, "kind": "director"}],
                      "Xulosa matni.", tmp_path / "m.docx", period=("2026-07-01", "2026-11-30"))


def test_memo_has_sections(tmp_path):
    text = "\n".join(_text(_build(tmp_path, [_signal(1, "confirmed"), _signal(2)])))
    for i, name in enumerate(SECTIONS, 1):
        assert f"{i}. {name}" in text
    assert "32-moddasi" in text and "umumiy rahbar" in text and "Xulosa matni." in text
    assert "18-modda" not in text  # only the signal's own articles
    assert "«Raqobat töğrisida»gi Qonun, 19-modda" in text
    assert "uluş: 80%" in text and "+12,0%" in text


def test_memo_draft_banner_without_confirmed(tmp_path):
    assert select_signals([_signal(1, "confirmed"), _signal(2)])[1] is False
    assert "LOYIHA" not in "\n".join(_text(_build(tmp_path, [_signal(1, "confirmed"), _signal(2)])))
    text = "\n".join(_text(_build(tmp_path, [_signal(1), _signal(2, "rejected")])))
    assert "LOYIHA" in text and "rad etilgan" not in text


def test_memo_marks_synthetic(tmp_path):
    text = "\n".join(_text(_build(tmp_path, [_signal()])))
    assert "Namuna Savdo MÇJ 1 (sintetik)" in text
    assert "sintetik (namuna) maʼlumot" in text


def test_memo_text_2026_alphabet(tmp_path):
    for line in _text(_build(tmp_path, [_signal(1, "confirmed")])):
        assert to_new(line) == line, line


@pytest.mark.django_db
def test_memo_endpoint(tmp_path, settings):
    from rest_framework.test import APIClient

    from radar.management.commands.radar_seed import seed_world
    from radar.scan import scan_all

    settings.RADAR_DATA = tmp_path
    seed_world(seed=7, days=110, end=date(2026, 11, 30), markets=8)
    scan_all()
    r = APIClient().get("/api/radar/markets/lpg/memo.docx")
    assert r.status_code == 200 and "dalillar-lpg.docx" in r["Content-Disposition"]
    path = tmp_path / "got.docx"
    path.write_bytes(b"".join(r.streaming_content))
    text = "\n".join(_text(path))
    assert "LOYIHA" in text and "Parallel narx" in text and "(sintetik)" in text
