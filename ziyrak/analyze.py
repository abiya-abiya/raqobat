"""Analysis pipeline: segment -> triage -> retrieve -> classify -> validated findings.

CLI smoke test (real API calls cost money):
    python -m ziyrak.analyze --doc data/docs/<slug>/<file> --profile consumer_offer
"""

from __future__ import annotations

import argparse
import logging
from datetime import datetime, timezone
from pathlib import Path

from .laws.retrieve import Retriever
from .llm import LLM, LLMError
from .models import Finding, LawArticle, Profile
from .segment import segment
from .text.alifbo import to_new

log = logging.getLogger(__name__)
QUOTE_FALLBACK = 200


def laws_for(clause_text: str, category: str | None, profile: Profile, retriever: Retriever, k: int) -> list[LawArticle]:
    """BM25 top-k plus the anchor articles of the suspected category, without duplicates."""
    found = retriever.search(clause_text, k=k)
    ids = {a.id for a in found}
    for law_id in profile.anchors.get(category or "", []):
        art = retriever.by_id.get(law_id)
        if art is not None and law_id not in ids:
            found.append(art)
            ids.add(law_id)
    return found


def _validate(raw: dict, clause_text: str, allowed: set[str], profile: Profile, clause_id: str) -> dict:
    out = dict(raw)
    refs = [r for r in out.get("law_refs") or [] if r in allowed]
    dropped = [r for r in out.get("law_refs") or [] if r not in allowed]
    if dropped:
        log.warning("clause %s: dropped law refs not retrieved: %s", clause_id, dropped)
    out["law_refs"] = list(dict.fromkeys(refs))
    if out.get("unfair") and out.get("category") not in profile.categories:
        log.warning("clause %s: category %r outside profile, marked fair", clause_id, out.get("category"))
        out["unfair"] = False
    if not out.get("unfair"):
        out["category"] = None
        out["severity"] = None
    elif out.get("severity") not in ("low", "medium", "high"):
        out["severity"] = "medium"
    quote = (out.get("quote") or "").strip()
    if not quote or quote not in clause_text:
        out["quote"] = clause_text[:QUOTE_FALLBACK]
    out["rationale"] = to_new(out.get("rationale") or "")
    return out


def analyze_version(
    store, version_id: int, profile: Profile, retriever: Retriever, llm: LLM, k: int = 5
) -> list[Finding]:
    """Analyze a stored version. Returns the findings created in this run."""
    clauses = store.clauses(version_id)
    if not clauses:
        text = store.version_text(version_id)
        doc_id = next(
            (v["doc_id"] for d in store.list_documents() for v in store.versions(d["id"]) if v["id"] == version_id),
            0,
        )
        clauses = segment(text, doc_id=doc_id, version_id=version_id)
        store.save_clauses(version_id, clauses)

    done = store.analyzed_clause_ids(version_id)
    todo = [c for c in clauses if c.id not in done]
    store.set_run_status(version_id, "running")
    created: list[Finding] = []
    model_name = getattr(llm, "name", "llm")
    try:
        suspects = llm.triage(todo, profile) if todo else {}
        clean = [c.id for c in todo if not suspects.get(c.id)]
        store.mark_analyzed(version_id, clean)
        for clause in todo:
            category = suspects.get(clause.id)
            if not category:
                continue
            laws = laws_for(clause.text, category, profile, retriever, k)
            raw = llm.classify(clause, laws, profile)
            v = _validate(raw, clause.text, {a.id for a in laws}, profile, clause.id)
            f = Finding(
                version_id=version_id,
                clause_id=clause.id,
                unfair=bool(v.get("unfair")),
                category=v.get("category"),
                law_refs=v["law_refs"],
                severity=v.get("severity"),
                rationale=v["rationale"],
                quote=v["quote"],
                model=model_name,
            )
            f = f.model_copy(update={"id": store.save_finding(f)})
            created.append(f)
    except LLMError as e:
        log.warning("analysis of version %s stopped: %s", version_id, e)
        store.set_run_status(version_id, "partial", _info(llm, error=str(e)))
        return created
    store.set_run_status(version_id, "done", _info(llm))
    return created


def _info(llm, error: str | None = None) -> dict:
    info = llm.stats() if hasattr(llm, "stats") else {}
    info["finished_at"] = datetime.now(timezone.utc).isoformat()
    if error:
        info["error"] = error
    return info


def main(argv: list[str] | None = None) -> int:
    from .config import get_settings
    from .ingest.files import extract_text
    from .laws.corpus import load_corpus
    from .llm import get_llm
    from .memstore import MemoryStore
    from .profiles import load_profile

    ap = argparse.ArgumentParser(description="Analyze one document (smoke test).")
    ap.add_argument("--doc", required=True, type=Path)
    ap.add_argument("--profile", default="consumer_offer")
    args = ap.parse_args(argv)
    logging.basicConfig(level=logging.INFO)

    settings = get_settings()
    profile = load_profile(args.profile)
    retriever = Retriever(load_corpus(settings.path(settings.laws_dir), profile.laws), dense=settings.dense)
    llm = get_llm(settings)
    store = MemoryStore()
    doc = store.add_document("cli", args.doc.name, profile.name, None)
    vid, _ = store.add_version(doc, extract_text(args.doc), datetime.now(timezone.utc))
    findings = analyze_version(store, vid, profile, retriever, llm)
    for f in findings:
        if f.unfair:
            print(f"[{f.severity}] {f.category} {f.law_refs}\n  «{f.quote[:160]}»\n  {f.rationale}\n")
    print(f"clauses: {len(store.clauses(vid))}, unfair: {sum(f.unfair for f in findings)}, "
          f"status: {store.run_status(vid)}")
    print("stats:", llm.stats() if hasattr(llm, "stats") else {})
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
