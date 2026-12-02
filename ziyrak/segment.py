"""Split a document text into clauses."""

from __future__ import annotations

import re

from .models import Clause

_HEADING = re.compile(
    r"^[ \t]*(?:"
    r"(?P<num>\d{1,3}(?:\.\d{1,3})*)[.)][ \t]+"  # 1.  1.2.  3)
    r"|(?P<mod>\d{1,3})-modda\b"  # 3-modda
    r"|(?:modda|статья|пункт|band)[ \t]+(?P<kw>\d{1,3}(?:\.\d{1,3})*)"  # Статья 5
    r")",
    re.MULTILINE | re.IGNORECASE,
)
_PARA = re.compile(r"\n[ \t]*\n")


def _spans_by_headings(text: str) -> list[tuple[int, int, str | None]]:
    matches = list(_HEADING.finditer(text))
    if not matches:
        return []
    spans: list[tuple[int, int, str | None]] = []
    if text[: matches[0].start()].strip():
        spans.append((0, matches[0].start(), None))
    for i, m in enumerate(matches):
        end = matches[i + 1].start() if i + 1 < len(matches) else len(text)
        number = m.group("num") or m.group("mod") or m.group("kw")
        spans.append((m.start(), end, number))
    return spans


def _spans_by_paragraphs(text: str) -> list[tuple[int, int, str | None]]:
    spans, pos = [], 0
    for m in _PARA.finditer(text):
        spans.append((pos, m.start(), None))
        pos = m.end()
    spans.append((pos, len(text), None))
    return spans


def _strip(text: str, start: int, end: int) -> tuple[int, int]:
    while start < end and text[start].isspace():
        start += 1
    while end > start and text[end - 1].isspace():
        end -= 1
    return start, end


def _split_long(text: str, start: int, end: int, max_len: int) -> list[tuple[int, int]]:
    out = []
    while end - start > max_len:
        window = text[start : start + max_len]
        cut = window.rfind(". ")
        if cut >= max_len // 4:
            cut += 1  # keep the full stop
        else:
            cut = window.rfind(" ")
            if cut < max_len // 4:
                cut = max_len
        piece_start, piece_end = _strip(text, start, start + cut)
        if piece_end > piece_start:
            out.append((piece_start, piece_end))
        start = start + cut
        # skip whitespace only when the cut was at a boundary, so hard cuts lose nothing
        while start < end and text[start].isspace():
            start += 1
    if end > start:
        out.append((start, end))
    return out


def segment(text: str, doc_id: int, version_id: int, max_len: int = 1500) -> list[Clause]:
    spans = _spans_by_headings(text) or _spans_by_paragraphs(text)
    clauses: list[Clause] = []
    for start, end, number in spans:
        start, end = _strip(text, start, end)
        if end <= start:
            continue
        for s, e in _split_long(text, start, end, max_len):
            clauses.append(
                Clause(
                    id=f"{version_id}:{len(clauses)}",
                    doc_id=doc_id,
                    version_id=version_id,
                    number=number,
                    text=text[s:e],
                    start=s,
                    end=e,
                )
            )
    return clauses
