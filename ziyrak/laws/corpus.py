"""Load law articles from JSONL files."""

from __future__ import annotations

import json
from pathlib import Path

from ..models import LawArticle


def load_corpus(dir: Path, laws: list[str] | None = None) -> list[LawArticle]:
    wanted = set(laws) if laws else None
    out: list[LawArticle] = []
    for path in sorted(Path(dir).glob("*.jsonl")):
        with path.open(encoding="utf-8") as f:
            for line in f:
                if not line.strip():
                    continue
                art = LawArticle(**json.loads(line))
                if wanted is None or art.law in wanted:
                    out.append(art)
    return out
