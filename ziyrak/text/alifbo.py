"""Uzbek Latin 1995 -> 2026 alphabet conversion.

Only Latin-script words change. A word with any Cyrillic letter, and any
word in the keep-list (brand and product names), is returned as is.
"""

from __future__ import annotations

import re
from collections.abc import Iterable

KEEP_DEFAULT = frozenset({"Watch", "Tech", "Fair", "Ziyrak", "Claude", "FastAPI", "Streamlit"})

# Characters people use for the oʻ/gʻ sign and for the tutuq (ʼ).
_MARKS = "ʻʼ'‘’`"
_TOKEN = re.compile(rf"\w+(?:[{_MARKS}]\w+)*[{_MARKS}]?")
_CYRILLIC = re.compile(r"[Ѐ-ӿ]")
_OG = re.compile(rf"([OoGg])[{_MARKS}]")
_TUTUQ = re.compile(rf"(?<=\w)[{_MARKS}](?=\w)")
_DIGRAPH = re.compile(r"([SsCc])([Hh])")

_OG_MAP = {"O": "Ö", "o": "ö", "G": "Ğ", "g": "ğ"}
_DIGRAPH_MAP = {"s": "ş", "c": "ç"}


def _digraph(m: re.Match) -> str:
    first, second = m.group(1), m.group(2)
    new = _DIGRAPH_MAP[first.lower()]
    return new.upper() if first.isupper() else new


def _convert_word(word: str) -> str:
    word = _OG.sub(lambda m: _OG_MAP[m.group(1)], word)
    word = _TUTUQ.sub("ʼ", word)
    return _DIGRAPH.sub(_digraph, word)


def to_new(text: str, keep: Iterable[str] = KEEP_DEFAULT) -> str:
    keep_set = set(keep)

    def repl(m: re.Match) -> str:
        word = m.group(0)
        if word in keep_set or _CYRILLIC.search(word):
            return word
        return _convert_word(word)

    return _TOKEN.sub(repl, text)
