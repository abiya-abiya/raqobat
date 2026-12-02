"""Benchmark: compare system predictions with the labelled gold clauses.

    python scripts/bench.py --baseline            # keyword baseline, free
    python scripts/bench.py --run                 # Claude, costs money, records responses
    python scripts/bench.py --replay data/runs/X  # recompute from recorded responses, no API calls
"""

from __future__ import annotations

import argparse
import json
from collections import defaultdict
from datetime import date, datetime, timezone
from pathlib import Path

from .analyze import analyze_version
from .config import ROOT, get_settings
from .laws.corpus import load_corpus
from .laws.retrieve import Retriever
from .memstore import MemoryStore
from .models import Clause
from .profiles import load_profile

GOLD = ROOT / "data" / "gold" / "clauses.jsonl"
OUT_JSON = ROOT / "docs" / "benchmark.json"
OUT_MD = ROOT / "docs" / "benchmark.md"


def _r(x: float) -> float:
    return round(x, 3)


def metrics(gold: list[dict], pred: dict[str, dict]) -> dict:
    tp = fp = fn = 0
    cat_ok = ref_hit = ref_total = 0
    for g in gold:
        p = pred.get(g["id"], {"unfair": False})
        if g["unfair"] and p.get("unfair"):
            tp += 1
            cat_ok += p.get("category") == g.get("category")
            if g.get("law_refs"):
                ref_total += 1
                ref_hit += bool(set(g["law_refs"]) & set(p.get("law_refs") or []))
        elif p.get("unfair"):
            fp += 1
        elif g["unfair"]:
            fn += 1
    precision = tp / (tp + fp) if tp + fp else 0.0
    recall = tp / (tp + fn) if tp + fn else 0.0
    f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
    return {
        "precision": _r(precision),
        "recall": _r(recall),
        "f1": _r(f1),
        "category_accuracy": _r(cat_ok / tp) if tp else 0.0,
        "law_ref_hit": _r(ref_hit / ref_total) if ref_total else 0.0,
        "n": len(gold),
        "tp": tp,
        "fp": fp,
        "fn": fn,
    }


def load_gold(path: Path = GOLD) -> list[dict]:
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


def predict(gold: list[dict], llm, k: int = 5) -> dict[str, dict]:
    """Run the analysis pipeline over gold clauses, grouped by source document."""
    settings = get_settings()
    corpus = load_corpus(settings.path(settings.laws_dir))
    retrievers: dict[str, Retriever] = {}
    groups: dict[tuple[str, str], list[dict]] = defaultdict(list)
    for g in gold:
        groups[(g["doc_slug"], g["profile"])].append(g)

    pred: dict[str, dict] = {}
    for (slug, profile_name), items in groups.items():
        profile = load_profile(profile_name)
        if profile_name not in retrievers:
            retrievers[profile_name] = Retriever([a for a in corpus if a.law in profile.laws])
        store = MemoryStore()
        doc_id = store.add_document(slug, slug, profile_name, None)
        vid, _ = store.add_version(doc_id, "\n\n".join(g["text"] for g in items), datetime.now(timezone.utc))
        store.save_clauses(
            vid,
            [Clause(id=g["id"], doc_id=doc_id, version_id=vid, text=g["text"], start=0, end=len(g["text"])) for g in items],
        )
        analyze_version(store, vid, profile, retrievers[profile_name], llm, k=k)
        if store.run_status(vid) != "done":
            info = store.versions(doc_id)[0]["run_info"]
            raise RuntimeError(f"analysis of {slug} stopped: {info.get('error')}; re-run to resume (answers are cached)")
        for g in items:  # clauses that triage passed over count as predicted fair
            pred[g["id"]] = {"unfair": False, "category": None, "law_refs": []}
        for f in store.findings(vid):
            pred[f.clause_id] = {"unfair": f.unfair, "category": f.category, "law_refs": f.law_refs}
    return pred


def evaluate(gold: list[dict], pred: dict[str, dict]) -> dict:
    out = metrics(gold, pred)
    by_source: dict[str, list[dict]] = defaultdict(list)
    for g in gold:
        by_source[g.get("label_source", "unknown")].append(g)
    out["by_source"] = {src: metrics(items, pred) for src, items in sorted(by_source.items())}
    return out


METRIC_LABELS = [
    ("precision", "Precision"),
    ("recall", "Recall"),
    ("f1", "F1"),
    ("category_accuracy", "Category accuracy (on true positives)"),
    ("law_ref_hit", "Law article hit (on true positives)"),
]


def write_report(result: dict) -> None:
    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    llm, base = result.get("llm"), result.get("baseline")

    def cell(block, key):
        return f"{block[key]:.3f}" if block else "not run"

    lines = [
        "# Benchmark",
        "",
        f"Date: {result['date']}. Gold clauses: {result['n']} "
        f"({result['gold_sources']}). Prompt version: {result.get('prompt_version') or 'n/a'}.",
        "",
        f"Models: {', '.join(f'{k}: {v}' for k, v in (result.get('models') or {}).items()) or 'n/a'}. "
        f"LLM cost of the recorded run: ${result.get('cost_usd', 0):.2f}.",
        "",
        "| Metric | Ziyrak AI (LLM) | Keyword baseline |",
        "|---|---|---|",
    ]
    lines += [f"| {label} | {cell(llm, key)} | {cell(base, key)} |" for key, label in METRIC_LABELS]
    lines += [
        "",
        "## By label source",
        "",
        "| Source | Method | Precision | Recall | F1 | n |",
        "|---|---|---|---|---|---|",
    ]
    for name, block in (("LLM", llm), ("Baseline", base)):
        for src, m in (block or {}).get("by_source", {}).items():
            lines.append(f"| {src} | {name} | {m['precision']:.3f} | {m['recall']:.3f} | {m['f1']:.3f} | {m['n']} |")
    lines += [
        "",
        "Label sources: `synthetic` clauses were written by the team with known labels; "
        "`draft` are real clauses from public offers, labelled by the team and still waiting for the lawyer's review "
        "(see data/gold/README.md). Numbers on `draft` change once the lawyer confirms the labels.",
        "",
        "Reproduce: `python scripts/bench.py --baseline` (free) and "
        "`python scripts/bench.py --replay <run dir>` (recorded LLM answers, no API calls).",
        "",
    ]
    OUT_MD.write_text("\n".join(lines), encoding="utf-8")


def main(argv: list[str] | None = None) -> int:
    from .llm import ClaudeLLM, KeywordLLM, Recorder, ReplayLLM

    ap = argparse.ArgumentParser(description="Ziyrak AI benchmark")
    mode = ap.add_mutually_exclusive_group(required=True)
    mode.add_argument("--baseline", action="store_true", help="keyword baseline (free)")
    mode.add_argument("--run", action="store_true", help="Claude run (costs money), records responses")
    mode.add_argument("--replay", type=Path, help="recompute from a recorded run directory")
    ap.add_argument("--gold", type=Path, default=GOLD)
    args = ap.parse_args(argv)

    settings = get_settings()
    gold = load_gold(args.gold)
    result = json.loads(OUT_JSON.read_text(encoding="utf-8")) if OUT_JSON.exists() else {}
    sources = defaultdict(int)
    for g in gold:
        sources[g.get("label_source", "unknown")] += 1
    result.update(
        date=date.today().isoformat(),
        n=len(gold),
        gold_sources=", ".join(f"{v} {k}" for k, v in sorted(sources.items())),
    )

    if args.baseline:
        result["baseline"] = evaluate(gold, predict(gold, KeywordLLM()))
    else:
        if args.run:
            if not settings.anthropic_api_key:
                raise SystemExit("ANTHROPIC_API_KEY is not set (see .env.example)")
            run_dir = settings.path(settings.runs_dir) / datetime.now().strftime("bench-%Y%m%d-%H%M%S")
            llm = ClaudeLLM(settings, Recorder(run_dir))
        else:
            run_dir = args.replay
            llm = ReplayLLM(run_dir, settings.triage_model, settings.analyze_model)
        result["llm"] = evaluate(gold, predict(gold, llm))
        stats = llm.stats()
        result.update(
            models={"triage": settings.triage_model, "analyze": settings.analyze_model},
            prompt_version=stats.get("prompt_version"),
            cost_usd=stats.get("cost_usd", 0.0),
            run_dir=str(Path(run_dir).relative_to(ROOT)) if Path(run_dir).is_relative_to(ROOT) else str(run_dir),
        )
    write_report(result)
    for name in ("llm", "baseline"):
        if result.get(name):
            m = result[name]
            print(f"{name}: P={m['precision']} R={m['recall']} F1={m['f1']} cat={m['category_accuracy']} law={m['law_ref_hit']}")
    print(f"written {OUT_JSON.relative_to(ROOT)} and {OUT_MD.relative_to(ROOT)}")
    return 0
