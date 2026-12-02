import json
from types import SimpleNamespace

import pytest

from ziyrak.config import Settings
from ziyrak.llm import ClaudeLLM, LLMError, Recorder
from ziyrak.models import Clause, LawArticle
from ziyrak.profiles import load_profile


def _resp(payload, stop="end_turn", model="claude-haiku-5-5"):
    return SimpleNamespace(
        stop_reason=stop,
        stop_details=None,
        model=model,
        content=[SimpleNamespace(type="thinking", thinking=""), SimpleNamespace(type="text", text=json.dumps(payload))],
        usage=SimpleNamespace(input_tokens=100, output_tokens=20, cache_read_input_tokens=0, cache_creation_input_tokens=50),
    )


class StubMessages:
    def __init__(self, payload, stop="end_turn", model="claude-haiku-5-5"):
        self.calls = []
        self.payload, self.stop, self.model = payload, stop, model

    def create(self, **kw):
        self.calls.append(kw)
        return _resp(self.payload, self.stop, self.model)


class StubClient:
    def __init__(self, payload, stop="end_turn", model="claude-haiku-5-5"):
        self.messages = StubMessages(payload, stop, model)
        self.beta = SimpleNamespace(messages=StubMessages(payload, stop, "claude-sonnet-5-5"))


CLAUSE = Clause(id="1:0", doc_id=1, version_id=1, number="1", text="Narx bir tomonlama oʻzgaradi.", start=0, end=10)
LAW = LawArticle(id="consumer:21", law="consumer", article="21", title="T", text="matn", source="s", act="A")


def test_triage_request_shape_and_recording(tmp_path):
    client = StubClient({"results": [{"id": "1:0", "suspicious": True, "category": "C1_unilateral_change"}]})
    llm = ClaudeLLM(Settings(), Recorder(tmp_path), client=client)
    out = llm.triage([CLAUSE], load_profile("consumer_offer"))
    assert out == {"1:0": "C1_unilateral_change"}
    [call] = client.messages.calls
    assert call["model"] == "claude-haiku-5-5"
    assert call["system"][0]["cache_control"] == {"type": "ephemeral"}
    assert call["output_config"]["format"]["type"] == "json_schema"
    assert call["output_config"]["effort"] == "low"
    # the same request again is served from the recorder, not the API
    llm.triage([CLAUSE], load_profile("consumer_offer"))
    assert len(client.messages.calls) == 1
    assert llm.stats()["cost_usd"] > 0


def test_classify_uses_sonnet_with_fallback_and_maps_none(tmp_path):
    payload = {"unfair": False, "category": "none", "law_refs": [], "severity": "none", "rationale": "ok", "quote": ""}
    client = StubClient(payload)
    llm = ClaudeLLM(Settings(), Recorder(tmp_path), client=client)
    out = llm.classify(CLAUSE, [LAW], load_profile("consumer_offer"))
    assert out["category"] is None and out["severity"] is None
    [call] = client.beta.messages.calls
    assert call["model"] == "claude-sonnet-5-5"
    assert call["fallbacks"] == "default"
    assert "[consumer:21]" in call["messages"][0]["content"]


def test_refusal_raises_llm_error(tmp_path):
    client = StubClient({}, stop="refusal")
    llm = ClaudeLLM(Settings(), Recorder(tmp_path), client=client)
    with pytest.raises(LLMError):
        llm.triage([CLAUSE], load_profile("consumer_offer"))


def test_classify_retries_without_fallback_when_beta_is_rejected(tmp_path):
    import anthropic
    import httpx

    payload = {"unfair": False, "category": "none", "law_refs": [], "severity": "none", "rationale": "ok", "quote": ""}
    client = StubClient(payload, model="claude-sonnet-5-5")

    def reject(**kw):
        resp = httpx.Response(400, request=httpx.Request("POST", "https://api.anthropic.com/v1/messages"))
        raise anthropic.BadRequestError("fallbacks: not available for this organization", response=resp, body=None)

    client.beta.messages.create = reject
    llm = ClaudeLLM(Settings(), Recorder(tmp_path), client=client)
    out = llm.classify(CLAUSE, [LAW], load_profile("consumer_offer"))
    assert out["rationale"] == "ok"
    [call] = client.messages.calls
    assert "fallbacks" not in call and call["model"] == "claude-sonnet-5-5"
