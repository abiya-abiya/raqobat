"""Wiring between the Django app and the framework-free ziyrak core.

Tests replace the LLM with override_llm().
"""

from __future__ import annotations

import logging
import threading

from django.db import close_old_connections, connection

from ziyrak.analyze import analyze_version
from ziyrak.config import get_settings
from ziyrak.laws.retrieve import Retriever
from ziyrak.llm import get_llm as _core_get_llm
from ziyrak.profiles import load_profile

from . import library
from .store import DjangoStore

log = logging.getLogger(__name__)
_llm_override = None
_running: set[int] = set()
_lock = threading.Lock()


def override_llm(llm) -> None:
    global _llm_override
    _llm_override = llm


def get_store() -> DjangoStore:
    return DjangoStore()


def get_llm():
    if _llm_override is not None:
        return _llm_override
    settings = get_settings()
    return _core_get_llm(settings)


def llm_mode() -> str:
    llm = get_llm()
    return getattr(llm, "name", type(llm).__name__)


_retrievers: dict[tuple, Retriever] = {}


def get_retriever(collection_id: int) -> Retriever:
    """BM25 over the articles of one collection, rebuilt when its set of sources changes."""
    key = library.collection_key(collection_id)
    if key not in _retrievers:
        stale = [k for k in _retrievers if k[0] == collection_id]
        for k in stale:
            del _retrievers[k]
        _retrievers[key] = Retriever(library.collection_articles(collection_id), dense=get_settings().dense)
    return _retrievers[key]


def law_by_id(law_id: str):
    return library.article(law_id)


def is_running(version_id: int) -> bool:
    return version_id in _running


def run_analysis(version_id: int, profile_name: str, collection_id: int):
    store = get_store()
    profile = load_profile(profile_name)
    return analyze_version(store, version_id, profile, get_retriever(collection_id), get_llm())


def start_analysis(version_id: int, profile_name: str, collection_id: int) -> bool:
    """Run the analysis in a background thread. False if one is already running."""
    with _lock:
        if version_id in _running:
            return False
        _running.add(version_id)

    def work():
        try:
            close_old_connections()
            run_analysis(version_id, profile_name, collection_id)
        except Exception:  # keep the server alive; the status shows the failure
            log.exception("analysis of version %s crashed", version_id)
            get_store().set_run_status(version_id, "partial", {"error": "internal error"})
        finally:
            connection.close()
            with _lock:
                _running.discard(version_id)

    threading.Thread(target=work, name=f"analyze-{version_id}", daemon=True).start()
    return True
