"""Rule-based dark-pattern scanner for checkout and subscription pages (no LLM)."""

from __future__ import annotations

import re

from lxml import html as lxml_html

CONSENT = re.compile(r"rozi|согласи|subscribe|obuna", re.I)
FEE = re.compile(r"xizmat haqi|komissiya|сбор|комисси", re.I)
SUBSCRIPTION = re.compile(r"obuna|подписк", re.I)
CANCEL = re.compile(r"bekor|отмен|cancel", re.I)
FONT_PX = re.compile(r"font-size\s*:\s*(\d+(?:\.\d+)?)px", re.I)
COLOR = re.compile(r"(?<![-\w])color\s*:\s*#([0-9a-f]{3}|[0-9a-f]{6})\b", re.I)
OPACITY = re.compile(r"opacity\s*:\s*(0?\.\d+)", re.I)


def _text(el) -> str:
    return " ".join(el.text_content().split())


def _selector(el) -> str:
    tree = el.getroottree()
    return tree.getpath(el)


def _low_contrast(style: str) -> bool:
    m = COLOR.search(style)
    if m:
        h = m.group(1)
        if len(h) == 3:
            h = "".join(c * 2 for c in h)
        r, g, b = (int(h[i : i + 2], 16) for i in (0, 2, 4))
        if (0.299 * r + 0.587 * g + 0.114 * b) > 185:  # light grey text on a white page
            return True
    m = OPACITY.search(style)
    return bool(m and float(m.group(1)) < 0.5)


def scan_html(html: str) -> list[dict]:
    doc = lxml_html.fromstring(html)
    findings: list[dict] = []

    labels_for = {lab.get("for"): lab for lab in doc.iter("label") if lab.get("for")}
    for box in doc.xpath("//input[@type='checkbox']"):
        if box.get("checked") is None:
            continue
        label = labels_for.get(box.get("id")) or next(
            (a for a in box.iterancestors() if a.tag == "label"), None
        )
        text = _text(label) if label is not None else ""
        if CONSENT.search(text):
            findings.append({"type": "preselected_consent", "selector": _selector(box), "evidence": text[:200]})

    for el in doc.xpath("//*[@style]"):
        text = _text(el)
        if not FEE.search(text):
            continue
        style = el.get("style", "")
        size = FONT_PX.search(style)
        if (size and float(size.group(1)) < 11) or _low_contrast(style):
            findings.append({"type": "hidden_fee", "selector": _selector(el), "evidence": text[:200]})

    page_text = _text(doc)
    if SUBSCRIPTION.search(page_text):
        controls = doc.xpath("//a | //button | //input[@type='button' or @type='submit']")
        if not any(CANCEL.search(_text(c) + " " + (c.get("value") or "")) for c in controls):
            findings.append(
                {"type": "hard_cancel", "selector": "/html", "evidence": "Obuna bor, lekin bekor qiliş havolasi yoki tugmasi yöq"}
            )
    return findings
