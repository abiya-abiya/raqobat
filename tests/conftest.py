"""Test safety: no test may reach the paid Claude API."""

import os

import pytest

os.environ["ZIYRAK_FAKE_LLM"] = "1"


@pytest.fixture(autouse=True)
def _no_real_llm(monkeypatch):
    from ziyrak.config import get_settings

    monkeypatch.setenv("ZIYRAK_FAKE_LLM", "1")
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()
