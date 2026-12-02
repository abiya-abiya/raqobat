"""Collect the public document corpus (plan Task D2).

Downloads each public offer / policy (current version, plus older versions from
the Internet Archive where they exist), extracts the text and stores it as
data/docs/<slug>/<YYYY-MM-DD>.txt. data/docs/index.yaml lists every document
and version with its source URL, so the corpus can be rebuilt.

Synthetic samples (data/docs/<slug>/ with synthetic: true) are written by hand
and are kept as they are.

Usage:
    python scripts/collect_docs.py            # fetch what is missing
    python scripts/collect_docs.py --refresh  # fetch everything again
"""

from __future__ import annotations

import argparse
import sys
import tempfile
from datetime import date
from pathlib import Path

import httpx
import yaml

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from ziyrak.ingest.fetch import USER_AGENT  # noqa: E402
from ziyrak.ingest.files import _pdf, html_to_text  # noqa: E402

DOCS = ROOT / "data" / "docs"
INDEX = DOCS / "index.yaml"

# Public documents. `archive` lists Internet Archive timestamps of older versions.
SOURCES = [
    {
        "slug": "yandex-market-uz-terms",
        "company": "Market Yandex Go",
        "title": "Xizmatdan foydalaniş şartlari",
        "profile": "consumer_offer",
        "url": "https://yandex.com/legal/market_termsofuse_uz/uz/",
        "archive": ["20250807054140"],
    },
    {
        "slug": "prom-uz-rules",
        "company": "Prom.uz",
        "title": "Foydalaniş şartlari",
        "profile": "consumer_offer",
        "url": "https://www.prom.uz/uz/rules/",
        "archive": ["20231204041345"],
    },
    {
        "slug": "beeline-user-agreement",
        "company": "Beeline Uzbekistan (Unitel)",
        "title": "Foydalanuvçi kelişuvi",
        "profile": "consumer_offer",
        "url": "https://beeline.uz/uploads/2025-10/5a58124b-9cdd-423a-91ce-7aedf85eaef8.pdf",
        "archive": [],
    },
    {
        "slug": "beeline-loyalty-rules",
        "company": "Beeline Uzbekistan (Unitel)",
        "title": "Abonentlar sodiqligi dasturi qoidalari",
        "profile": "consumer_offer",
        "url": "https://beeline.uz/uploads/2023-7/a6c6bb82-dcb7-4362-bf72-258fb31e1aba.pdf",
        "archive": [],
    },
    {
        "slug": "click-privacy",
        "company": "CLICK",
        "title": "Şaxsiy maʼlumotlarni himoya qiliş siyosati",
        "profile": "privacy_policy",
        "url": "https://click.uz/uz/policypersonal",
        "archive": ["20240813032431"],
    },
    {
        "slug": "prom-uz-privacy",
        "company": "Prom.uz",
        "title": "Maxfiylik siyosati",
        "profile": "privacy_policy",
        "url": "https://www.prom.uz/uz/privacy/",
        "archive": ["20231204024953"],
    },
]


def _get(url: str) -> tuple[bytes, str]:
    with httpx.Client(headers={"User-Agent": USER_AGENT}, follow_redirects=True, timeout=60) as c:
        r = c.get(url)
        r.raise_for_status()
        return r.content, r.headers.get("content-type", "")


def _text(body: bytes, ctype: str, url: str) -> str:
    if "pdf" in ctype or url.lower().endswith(".pdf"):
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "doc.pdf"
            p.write_bytes(body)
            return _pdf(p)
    return html_to_text(body.decode("utf-8", errors="replace"))


def collect(refresh: bool) -> list[dict]:
    entries = []
    for src in SOURCES:
        folder = DOCS / src["slug"]
        folder.mkdir(parents=True, exist_ok=True)
        versions = []
        targets = [
            (f"{ts[:4]}-{ts[4:6]}-{ts[6:8]}", f"https://web.archive.org/web/{ts}id_/{src['url']}", "wayback")
            for ts in src["archive"]
        ]
        targets.append((date.today().isoformat(), src["url"], "live"))
        for day, url, kind in targets:
            out = folder / f"{day}.txt"
            existing = sorted(folder.glob("*.txt"))
            if kind == "live" and existing and not refresh:
                # keep the live snapshot taken earlier instead of adding one per day
                live = [p for p in existing if p.stem not in {t[0] for t in targets if t[2] == "wayback"}]
                if live:
                    out = live[-1]
                    day = out.stem
            if not out.exists() or refresh:
                try:
                    body, ctype = _get(url)
                    text = _text(body, ctype, url).strip()
                except Exception as e:  # keep going; report at the end
                    print(f"  ! {src['slug']} {day}: {type(e).__name__}: {e}")
                    continue
                if len(text) < 300:
                    print(f"  ! {src['slug']} {day}: only {len(text)} characters, skipped")
                    continue
                out.write_text(text + "\n", encoding="utf-8")
            versions.append({"date": day, "file": out.name, "url": url, "source": kind})
        print(f"{src['slug']}: {len(versions)} version(s)")
        entries.append(
            {
                "slug": src["slug"],
                "company": src["company"],
                "title": src["title"],
                "profile": src["profile"],
                "url": src["url"],
                "synthetic": False,
                "versions": versions,
            }
        )
    return entries


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--refresh", action="store_true")
    args = ap.parse_args(argv)
    public = collect(args.refresh)
    old = yaml.safe_load(INDEX.read_text(encoding="utf-8")) if INDEX.exists() else {"documents": []}
    synthetic = [d for d in old.get("documents", []) if d.get("synthetic")]
    INDEX.write_text(
        "# Document corpus. Public documents are rebuilt by scripts/collect_docs.py;\n"
        "# synthetic samples are invented and belong to no real company.\n"
        + yaml.safe_dump({"documents": public + synthetic}, allow_unicode=True, sort_keys=False),
        encoding="utf-8",
    )
    print(f"index: {len(public)} public, {len(synthetic)} synthetic")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
