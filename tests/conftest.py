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


@pytest.fixture(autouse=True)
def _fresh_overview_cache():
    """The overview keeps its market rows until the data changes; a rolled-back test can leave the same
    counts behind with other rows, so every test starts with an empty cache."""
    try:
        from radar import views
    except Exception:  # Django not set up for this test
        yield
        return
    views._OVERVIEW_ROWS.clear()
    yield
    views._OVERVIEW_ROWS.clear()
