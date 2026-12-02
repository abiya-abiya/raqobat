import json
from dataclasses import replace
from types import SimpleNamespace

import pytest

from ziyrak.config import Settings
from ziyrak.llm import GeminiLLM, KeywordLLM, Recorder, get_llm, safe_prose
from ziyrak.models import LawArticle

LAW = LawArticle(id="competition:19", law="competition", article="19", title="Kelişilgan harakatlar", text="...", source="")
EVIDENCE = {"share": 0.8, "median_rise": 0.12}
TEMPLATE = "Shablon matn: 4 ta sotuvçi narxni bir vaqtda oşirdi."


class FakeGenai:
    """Stands in for google.genai.Client: returns fixed JSON text and counts calls."""

    def __init__(self, text: str):
        self.calls = []
        outer = self

        class Models:
            def generate_content(self, *, model, contents, config=None):
                outer.calls.append({"model": model, "contents": contents, "config": config})
                return SimpleNamespace(
                    text=json.dumps({"text": text}, ensure_ascii=False),
                    usage_metadata=SimpleNamespace(prompt_token_count=100, candidates_token_count=20, thoughts_token_count=0),
                )

        self.models = Models()


def _gemini(tmp_path, text, recorder=True):
    s = Settings(gemini_api_key="placeholder", gemini_model="gemini-test")
    client = FakeGenai(text)
    return GeminiLLM(s, Recorder(tmp_path) if recorder else None, client=client), client


def test_keyword_llm_explain_uses_template():
    llm = KeywordLLM()
    assert llm.explain_signal(EVIDENCE, "Parallel narx", [LAW], TEMPLATE) == TEMPLATE
    assert "signal" in llm.report_summary("Suyultirilgan gaz", [{"kind_label": "Parallel narx", "decision": "confirmed"}])


def test_explain_output_converted_to_2026_alphabet(tmp_path):
    llm, client = _gemini(tmp_path, "Sotuvchilar narxni bir vaqtda oshirdi, buni tekshirish kerak.")
    out = llm.explain_signal(EVIDENCE, "Parallel narx", [LAW], TEMPLATE)
    assert out == "Sotuvçilar narxni bir vaqtda oşirdi, buni tekşiriş kerak."
    cfg = client.calls[0]["config"]
    assert cfg["response_mime_type"] == "application/json" and cfg["response_json_schema"]["required"] == ["text"]
    assert "competition:19" in client.calls[0]["contents"]


@pytest.mark.parametrize("bad", ["Bu kartel aniqlandi.", "Kompaniya aybdor.", "Bu jinoyat."])
def test_banned_words_fall_back_to_template(tmp_path, bad):
    llm, _ = _gemini(tmp_path, bad)
    assert llm.explain_signal(EVIDENCE, "Parallel narx", [LAW], TEMPLATE) == TEMPLATE


def test_empty_or_long_prose_falls_back():
    assert safe_prose("", TEMPLATE) == TEMPLATE
    assert safe_prose("söz " * 400, TEMPLATE, max_words=120) == TEMPLATE


def test_gemini_replay_uses_recorder(tmp_path):
    llm, client = _gemini(tmp_path, "Narx oşdi.")
    first = llm.explain_signal(EVIDENCE, "Parallel narx", [LAW], TEMPLATE)
    second = llm.explain_signal(EVIDENCE, "Parallel narx", [LAW], TEMPLATE)
    assert first == second == "Narx oşdi." and len(client.calls) == 1
    assert llm.stats()["usage"]["gemini-test"]["input_tokens"] == 100


def test_gemini_error_falls_back(tmp_path):
    llm, client = _gemini(tmp_path, "x", recorder=False)

    def boom(**kw):
        raise RuntimeError("quota")

    client.models.generate_content = boom
    assert llm.explain_signal(EVIDENCE, "Parallel narx", [LAW], TEMPLATE) == TEMPLATE


def test_get_llm_selects_gemini_when_configured(tmp_path):
    base = Settings(runs_dir=str(tmp_path), gemini_api_key="placeholder", llm="gemini")
    llm = get_llm(base, run_dir=tmp_path)
    assert isinstance(llm, GeminiLLM) or type(llm).__name__ == "GeminiLLM"
    assert isinstance(get_llm(replace(base, llm="keyword"), run_dir=tmp_path), KeywordLLM)
    assert isinstance(get_llm(replace(base, fake_llm=True), run_dir=tmp_path), KeywordLLM)
    assert isinstance(get_llm(replace(base, llm="claude"), run_dir=tmp_path), KeywordLLM)  # no Claude key


def test_scan_uses_live_llm_for_new_signals(tmp_path, settings, db):
    from core import services
    from radar.management.commands.radar_seed import seed_world
    from radar import models as m
    from radar.scan import scan_all

    settings.RADAR_DATA = tmp_path
    llm, client = _gemini(tmp_path, "Inspektor uçun qisqa izoh.")
    services.override_llm(llm)
    try:
        seed_world(seed=7, days=110, markets=8, end=__import__("datetime").date(2026, 11, 30))
        scan_all()
        assert set(m.Signal.objects.values_list("explanation", flat=True)) == {"Inspektor uçun qisqa izoh."}
        calls = len(client.calls)
        scan_all()
        assert len(client.calls) == calls  # nothing moved, nothing re-asked
    finally:
        services.override_llm(None)


class QuotaError(Exception):
    """Like google.genai.errors.ClientError for HTTP 429."""

    code = 429


def _two_keys(tmp_path, first_fails=True):
    from ziyrak import llm as llm_mod

    llm_mod._key_cooldown.clear()
    a, b = FakeGenai("Birinçi kalit javobi."), FakeGenai("Zaxira kalit javobi.")
    if first_fails:
        calls = a.calls

        def quota(**kw):
            calls.append(kw)
            raise QuotaError("429 RESOURCE_EXHAUSTED")

        a.models.generate_content = quota
    s = Settings(gemini_api_key="placeholder-1", gemini_backup_keys=("placeholder-2",), gemini_model="gemini-test")
    return GeminiLLM(s, None, clients=[a, b]), a, b


def test_gemini_switches_to_backup_key_on_429(tmp_path):
    llm, a, b = _two_keys(tmp_path)
    assert llm.explain_signal(EVIDENCE, "Parallel narx", [LAW], TEMPLATE) == "Zaxira kalit javobi."
    assert len(a.calls) == 1 and len(b.calls) == 1


def test_failed_key_rests_so_next_request_goes_to_backup_first(tmp_path):
    llm, a, b = _two_keys(tmp_path)
    llm.explain_signal(EVIDENCE, "Parallel narx", [LAW], TEMPLATE)
    # a new instance, as the app makes one per request, still remembers the resting key
    s = Settings(gemini_api_key="placeholder-1", gemini_backup_keys=("placeholder-2",), gemini_model="gemini-test")
    again = GeminiLLM(s, None, clients=[a, b])
    assert again.report_summary("Gaz", [{"kind_label": "Parallel narx", "decision": "confirmed"}]) == "Zaxira kalit javobi."
    assert len(a.calls) == 1 and len(b.calls) == 2


def test_first_key_used_while_healthy(tmp_path):
    llm, a, b = _two_keys(tmp_path, first_fails=False)
    assert llm.explain_signal(EVIDENCE, "Parallel narx", [LAW], TEMPLATE) == "Birinçi kalit javobi."
    assert len(b.calls) == 0


def test_all_keys_failing_falls_back_to_template(tmp_path):
    llm, a, b = _two_keys(tmp_path)

    def boom(**kw):
        raise RuntimeError("down")

    b.models.generate_content = boom
    assert llm.explain_signal(EVIDENCE, "Parallel narx", [LAW], TEMPLATE) == TEMPLATE


def test_settings_read_backup_key(monkeypatch):
    from ziyrak.config import get_settings

    monkeypatch.setenv("GEMINI_API_KEY", "placeholder-1")
    monkeypatch.setenv("GEMINI_API_KEY_ZAXIRA", "placeholder-2, placeholder-1")
    get_settings.cache_clear()
    try:
        assert get_settings().gemini_keys == ("placeholder-1", "placeholder-2")
    finally:
        get_settings.cache_clear()


def test_busy_model_on_every_key_moves_to_fallback_model(tmp_path):
    from ziyrak import llm as llm_mod

    llm_mod._key_cooldown.clear()

    class Busy(Exception):
        code = 503

    def client():
        c = FakeGenai("Lite model javobi.")
        inner = c.models.generate_content

        def gen(*, model, contents, config=None):
            if model == "gemini-test":
                c.calls.append({"model": model})
                raise Busy("503 UNAVAILABLE")
            return inner(model=model, contents=contents, config=config)

        c.models.generate_content = gen
        return c

    a, b = client(), client()
    s = Settings(
        gemini_api_key="placeholder-1",
        gemini_backup_keys=("placeholder-2",),
        gemini_model="gemini-test",
        gemini_fallback_models=("gemini-lite-test",),
    )
    llm = GeminiLLM(s, None, clients=[a, b])
    assert llm.explain_signal(EVIDENCE, "Parallel narx", [LAW], TEMPLATE) == "Lite model javobi."
    assert [c["model"] for c in a.calls] == ["gemini-test", "gemini-lite-test"] and [c["model"] for c in b.calls] == ["gemini-test"]
    assert "gemini-lite-test" in llm.stats()["usage"]


def test_case_summary_keeps_company_names_as_written(tmp_path):
    llm, _ = _gemini(tmp_path, "O'ZBEKNEFTGAZ AJ va SHURTAN GAZ MCHJ narxi bir xil, tekshirish kerak.")
    out = llm.case_summary("Namuna", [], [], [], keep=["O'ZBEKNEFTGAZ AJ", "SHURTAN GAZ MCHJ"])
    assert "O'ZBEKNEFTGAZ AJ" in out and "SHURTAN GAZ MCHJ" in out and "tekşiriş" in out
