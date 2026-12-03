"""Build the law-article corpus from lex.uz.

Downloads the official Uzbek (Latin script) text of each law, splits it into
articles and writes one JSONL file per law to data/laws/<law>.jsonl:

    {"id": "competition:18", "law": "competition", "article": "18",
     "title": "...", "text": "...", "source": "<url>", "act": "..."}

Articles with a superscript number (for example 12¹) get the id "12-1".
The parser lives in ziyrak/laws/lexuz.py and is shared with the app.

Usage:
    python scripts/build_law_corpus.py            # use cached HTML if present
    python scripts/build_law_corpus.py --refresh  # download again
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from ziyrak.laws.lexuz import parse_lex_page  # noqa: E402

OUT_DIR = ROOT / "data" / "laws"
RAW_DIR = OUT_DIR / "raw"
USER_AGENT = "MarketPulse/0.1"

# law code -> lex.uz document ids. A negative id on lex.uz serves the
# Uzbek Latin-script text; the Russian id is kept for reference.
LAWS = {
    "competition": {"uz": 6518381, "ru": 6518383},  # O'RQ-850, 03.07.2023
    "consumer": {"uz": 4704, "ru": 14643},  # 221-I, 26.04.1996
    "ecommerce": {"uz": 6213382, "ru": 6213428},  # O'RQ-792, 29.09.2022
    "advertising": {"uz": 6052631, "ru": 6052633},  # O'RQ-776, 07.06.2022
    "personal_data": {"uz": 4396419, "ru": 4396428},  # O'RQ-547, 02.07.2019
}


def uz_url(doc_id: int) -> str:
    return f"https://lex.uz/docs/-{doc_id}"


def ru_url(doc_id: int) -> str:
    return f"https://lex.uz/ru/docs/{doc_id}"


def fetch(url: str, cache: Path, refresh: bool) -> str:
    if cache.exists() and not refresh:
        return cache.read_text(encoding="utf-8")
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=60) as resp:
        body = resp.read().decode("utf-8")
    cache.parent.mkdir(parents=True, exist_ok=True)
    cache.write_text(body, encoding="utf-8")
    return body


def split_articles(law: str, page: str, source: str) -> tuple[str, list[dict]]:
    act, articles = parse_lex_page(page, law, source)
    return act, [a.model_dump() for a in articles]


def check(law: str, articles: list[dict]) -> list[str]:
    errors = []
    ids = [a["id"] for a in articles]
    if len(ids) != len(set(ids)):
        dup = sorted({i for i in ids if ids.count(i) > 1})
        errors.append(f"{law}: duplicate article ids {dup}")
    if not articles:
        errors.append(f"{law}: no articles parsed")
    empty = [a["id"] for a in articles if not a["text"].strip()]
    # An article may be repealed and have no body; report but allow.
    if empty:
        print(f"  note: {law}: articles without body text: {empty}")
    return errors


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--refresh", action="store_true", help="download pages again")
    args = ap.parse_args(argv)

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    manifest = []
    errors: list[str] = []
    for law, ids in LAWS.items():
        url = uz_url(ids["uz"])
        page = fetch(url, RAW_DIR / f"{law}.html", args.refresh)
        act, articles = split_articles(law, page, url)
        errors += check(law, articles)
        path = OUT_DIR / f"{law}.jsonl"
        with path.open("w", encoding="utf-8", newline="\n") as f:
            for a in articles:
                f.write(json.dumps(a, ensure_ascii=False) + "\n")
        manifest.append(
            {
                "law": law,
                "act": act,
                "source": url,
                "source_ru": ru_url(ids["ru"]),
                "articles": len(articles),
                "built": dt.date.today().isoformat(),
            }
        )
        print(f"{law}: {len(articles)} articles -> {path.relative_to(ROOT).as_posix()}")

    comp = {a["article"] for a in map(json.loads, (OUT_DIR / "competition.jsonl").open(encoding="utf-8"))}
    for need in ("14", "18", "32"):
        if need not in comp:
            errors.append(f"competition: article {need} missing")

    (OUT_DIR / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    for e in errors:
        print("ERROR:", e, file=sys.stderr)
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
