"""Settings read from the environment (and the repo-root .env file)."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent

TRIAGE_MODEL = "claude-haiku-5-5"
ANALYZE_MODEL = "claude-sonnet-5-5"
GEMINI_MODEL = "gemini-3.8-flash"
# tried when the main model is busy (503) or fails on every key
GEMINI_FALLBACK_MODELS = ("gemini-flash-lite-latest",)
LLM_MODES = ("auto", "claude", "gemini", "keyword")


def _flag(name: str) -> bool:
    return os.environ.get(name, "").strip().lower() in {"1", "true", "yes", "on"}


@dataclass(frozen=True)
class Settings:
    anthropic_api_key: str | None = None
    triage_model: str = TRIAGE_MODEL
    analyze_model: str = ANALYZE_MODEL
    db_path: str = "data/ziyrak.db"
    runs_dir: str = "data/runs"
    laws_dir: str = "data/laws"
    dense: bool = False
    fake_llm: bool = False
    llm: str = "auto"
    gemini_api_key: str | None = None
    # tried in order after gemini_api_key when a key fails (an error or 429)
    gemini_backup_keys: tuple[str, ...] = ()
    gemini_model: str = GEMINI_MODEL
    gemini_fallback_models: tuple[str, ...] = ()
    extra: dict = field(default_factory=dict)

    @property
    def gemini_keys(self) -> tuple[str, ...]:
        """Every Gemini key, main first, without repeats."""
        return tuple(dict.fromkeys(k for k in (self.gemini_api_key, *self.gemini_backup_keys) if k))

    def path(self, rel: str) -> Path:
        p = Path(rel)
        return p if p.is_absolute() else ROOT / p


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    load_dotenv(ROOT / ".env", override=False)
    return Settings(
        anthropic_api_key=os.environ.get("ANTHROPIC_API_KEY") or None,
        triage_model=os.environ.get("ZIYRAK_TRIAGE_MODEL", TRIAGE_MODEL),
        analyze_model=os.environ.get("ZIYRAK_ANALYZE_MODEL", ANALYZE_MODEL),
        db_path=os.environ.get("ZIYRAK_DB", "data/ziyrak.db"),
        runs_dir=os.environ.get("ZIYRAK_RUNS_DIR", "data/runs"),
        laws_dir=os.environ.get("ZIYRAK_LAWS_DIR", "data/laws"),
        dense=_flag("ZIYRAK_DENSE"),
        fake_llm=_flag("ZIYRAK_FAKE_LLM"),
        llm=_llm_mode(os.environ.get("ZIYRAK_LLM", "auto")),
        gemini_api_key=_keys("GEMINI_API_KEY")[0] if _keys("GEMINI_API_KEY") else None,
        gemini_backup_keys=_keys("GEMINI_API_KEY")[1:] + _keys("GEMINI_API_KEY_ZAXIRA"),
        gemini_model=os.environ.get("ZIYRAK_GEMINI_MODEL", GEMINI_MODEL),
        gemini_fallback_models=_keys("ZIYRAK_GEMINI_FALLBACK") or GEMINI_FALLBACK_MODELS,
    )


def _keys(name: str) -> tuple[str, ...]:
    """A variable may hold several values separated by commas."""
    return tuple(k.strip() for k in os.environ.get(name, "").split(",") if k.strip())


def _llm_mode(value: str) -> str:
    v = value.strip().lower() or "auto"
    return v if v in LLM_MODES else "auto"
