"""Split the text of a law (or any normative document) into articles."""

from __future__ import annotations

import re

from ..models import LawArticle
from ..segment import segment

SUPERSCRIPT = {"¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁰": "0"}
_MODDA = re.compile(r"^[ \t]*(\d+)(?:-(\d+)|([¹²³⁴⁵⁶⁷⁸⁹⁰]+))?-modda\.?[ \t]*(.*)$", re.MULTILINE | re.IGNORECASE)
_STATYA = re.compile(r"^[ \t]*Статья[ \t]+(\d+)(?:[-.](\d+)|([¹²³⁴⁵⁶⁷⁸⁹⁰]+))?\.?[ \t]*(.*)$", re.MULTILINE | re.IGNORECASE)
_NUMBERED = re.compile(r"^[ \t]*(\d{1,3})\.[ \t]+(.+)$", re.MULTILINE)

_CYR = dict(
    zip(
        "абвгдеёжзийклмнопрстуфхцчшщъыьэюяўқғҳ",
        ["a", "b", "v", "g", "d", "e", "yo", "zh", "z", "i", "y", "k", "l", "m", "n", "o", "p", "r", "s", "t", "u", "f",
         "h", "ts", "ch", "sh", "sh", "", "y", "", "e", "yu", "ya", "o", "q", "g", "h"],
    )
)
_LAT = {"ö": "o", "ğ": "g", "ş": "sh", "ç": "ch", "ʼ": "", "ʻ": "", "'": "", "’": "", "‘": "", "`": ""}


def slugify_code(title: str, max_len: int = 24) -> str:
    out = []
    for ch in title.lower():
        out.append(_LAT.get(ch, _CYR.get(ch, ch)))
    slug = re.sub(r"[^a-z0-9]+", "_", "".join(out)).strip("_")
    if len(slug) > max_len:
        cut = slug[: max_len + 1].rsplit("_", 1)[0]
        slug = cut if cut else slug[:max_len]
    return slug or "manba"


def _number(main: str, sub: str | None, sup: str | None) -> str:
    if sub:
        return f"{main}-{sub}"
    if sup:
        return f"{main}-{''.join(SUPERSCRIPT[c] for c in sup)}"
    return main


def _from_matches(text: str, matches: list[re.Match], code: str, source: str, act: str, numbered: bool) -> list[LawArticle]:
    articles: list[LawArticle] = []
    seen: set[str] = set()
    for i, m in enumerate(matches):
        end = matches[i + 1].start() if i + 1 < len(matches) else len(text)
        if numbered:
            number, title = m.group(1), m.group(2)
        else:
            number, title = _number(m.group(1), m.group(2), m.group(3)), m.group(4)
        if number in seen:  # a quoted amendment repeats an article heading
            continue
        seen.add(number)
        body = text[m.end() : end].strip()
        articles.append(
            LawArticle(
                id=f"{code}:{number}",
                law=code,
                article=number,
                title=title.strip().rstrip("."),
                text=body,
                source=source,
                act=act,
            )
        )
    return articles


def split_law_text(text: str, code: str, source: str = "", act: str = "") -> list[LawArticle]:
    """Articles by "N-modda" or "Статья N" headings, else numbered headings, else chunks of 1500 characters."""
    if not text.strip():
        return []
    for pattern in (_MODDA, _STATYA):
        found = list(pattern.finditer(text))
        if found:
            return _from_matches(text, found, code, source, act, numbered=False)
    numbered = list(_NUMBERED.finditer(text))
    if len(numbered) >= 2:
        return _from_matches(text, numbered, code, source, act, numbered=True)
    chunks = segment(text, doc_id=0, version_id=0, max_len=1500)
    return [
        LawArticle(
            id=f"{code}:{i}",
            law=code,
            article=str(i),
            title=" ".join(c.text.split())[:70],
            text=c.text,
            source=source,
            act=act,
        )
        for i, c in enumerate(chunks, 1)
    ]
