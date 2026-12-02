"""Version diff and the 15-day notice rule."""

from __future__ import annotations

import re
from datetime import date
from difflib import SequenceMatcher


def _lines(text: str) -> list[str]:
    return [re.sub(r"\s+", " ", ln).strip() for ln in text.splitlines() if ln.strip()]


def diff_versions(old: str, new: str) -> list[dict]:
    a, b = _lines(old), _lines(new)
    items: list[dict] = []
    for op, i1, i2, j1, j2 in SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
        if op == "equal":
            continue
        if op == "delete":
            items += [{"op": "removed", "old": x, "new": ""} for x in a[i1:i2]]
        elif op == "insert":
            items += [{"op": "added", "old": "", "new": x} for x in b[j1:j2]]
        else:  # replace: pair lines, the rest are added or removed
            olds, news = a[i1:i2], b[j1:j2]
            for k in range(max(len(olds), len(news))):
                o = olds[k] if k < len(olds) else ""
                n = news[k] if k < len(news) else ""
                kind = "changed" if o and n else ("removed" if o else "added")
                items.append({"op": kind, "old": o, "new": n})
    return items


def check_notice(first_seen: date, effective: date | None, min_days: int = 15) -> dict:
    if effective is None:
        return {"ok": None, "days": None}
    days = (effective - first_seen).days
    return {"ok": days >= min_days, "days": days}
