"""Parse lex.uz document pages into law articles.

A lex.uz page lists document elements as `<div class="<KIND> lx_elem">`, each
with a menu (`lx_elem2`, skipped) and a `<div name=...>` holding the text.
Article headings are CLAUSE_DEFAULT elements ("18-modda. …" or "Статья 18. …").
"""

from __future__ import annotations

import html
import re
from html.parser import HTMLParser

import httpx

from ..models import LawArticle

USER_AGENT = "MarketPulse/0.1"
STOP_CLASSES = {"SIGNATURE"}
HEADING_RE = re.compile(r"^(\d+)(?:\x01(\d+)\x02)?-modda\.?\s*(.*)$", re.S)
HEADING_RU_RE = re.compile(r"^Статья\s+(\d+)(?:\x01(\d+)\x02)?\.?\s*(.*)$", re.S | re.I)
SUPERSCRIPT = str.maketrans("0123456789", "⁰¹²³⁴⁵⁶⁷⁸⁹")


class LexParser(HTMLParser):
    """Collects (class, text) for every lex.uz document element."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.elements: list[tuple[str, str]] = []
        self.title = ""
        self._stack: list[str] = []
        self._kind: str | None = None
        self._buf: list[str] = []
        self._in_title = False

    def _role(self) -> set[str]:
        return set(self._stack)

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "title":
            self._in_title = True
        if tag == "sup" and "text" in self._role():
            self._buf.append("\x01")
        if tag == "br" and "text" in self._role():
            self._buf.append("\n")
        if tag in ("td", "th") and "text" in self._role():
            self._buf.append(" ")
        if tag != "div":
            return
        classes = (a.get("class") or "").split()
        if "lx_elem" in classes and self._kind is None:
            self._kind = classes[0]
            self._buf = []
            self._stack.append("elem")
        elif self._kind is not None and "lx_elem2" in classes:
            self._stack.append("skip")
        elif self._kind is not None and "name" in a and "skip" not in self._role():
            self._stack.append("text")
        else:
            self._stack.append("other")

    def handle_endtag(self, tag):
        if tag == "title":
            self._in_title = False
        if tag == "sup" and "text" in self._role():
            self._buf.append("\x02")
        if tag in ("p", "tr") and "text" in self._role():
            self._buf.append("\n")
        if tag != "div" or not self._stack:
            return
        role = self._stack.pop()
        if role == "elem":
            text = "".join(self._buf)
            text = re.sub(r"[ \t\xa0]+", " ", text)
            text = re.sub(r" *\n *", "\n", text).strip()
            self.elements.append((self._kind or "", text))
            self._kind = None
            self._buf = []

    def handle_data(self, data):
        if self._in_title:
            self.title += data
        elif "text" in self._role():
            self._buf.append(data)


def _plain(text: str) -> str:
    return (
        re.sub(r"\x01(\d+)\x02", lambda m: m.group(1).translate(SUPERSCRIPT), text)
        .replace("\x01", "")
        .replace("\x02", "")
    )


def parse_lex_page(page: str, code: str, source: str) -> tuple[str, list[LawArticle]]:
    p = LexParser()
    p.feed(page)
    act = html.unescape(p.title).replace("\xa0", " ").strip()
    articles: list[dict] = []
    seen: set[str] = set()
    cur: dict | None = None
    for kind, text in p.elements:
        if kind in STOP_CLASSES:
            break
        if kind == "CLAUSE_DEFAULT":
            m = HEADING_RE.match(text) or HEADING_RU_RE.match(text)
            if m:
                num = m.group(1) + (f"-{m.group(2)}" if m.group(2) else "")
                if num in seen:
                    cur = None
                    continue
                seen.add(num)
                cur = {"article": num, "title": _plain(m.group(3)).strip().rstrip("."), "paras": []}
                articles.append(cur)
                continue
        if kind == "TEXT_HEADER_DEFAULT":
            continue
        if cur is not None and text:
            cur["paras"].append(_plain(text))
    return act, [
        LawArticle(
            id=f"{code}:{a['article']}",
            law=code,
            article=a["article"],
            title=a["title"],
            text="\n".join(a["paras"]),
            source=source,
            act=act,
        )
        for a in articles
    ]


def fetch_lex(url: str) -> str:
    with httpx.Client(headers={"User-Agent": USER_AGENT}, follow_redirects=True, timeout=60) as client:
        resp = client.get(url)
        resp.raise_for_status()
        return resp.text
