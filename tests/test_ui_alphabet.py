"""Every Uzbek word the user sees in the web UI must use the 2026 alphabet.

The test pulls JSX text and prose-like string literals out of frontend/src and
checks that ziyrak.text.alifbo.to_new leaves each word unchanged.
"""

from __future__ import annotations

import re
from pathlib import Path

from ziyrak.text.alifbo import to_new

SRC = Path(__file__).resolve().parent.parent / "frontend" / "src"
# Words that are not Uzbek (English UI terms, product names, metric names).
KEEP = {
    "Benchmark", "benchmark", "bench", "Claude", "Haiku", "Sonnet", "Ziyrak", "Search", "search",
    "precision", "recall", "Fair", "Tech", "DOCX", "PDF", "HTML", "TXT", "lex", "uz",
    "radar_bench",  # the benchmark script's file name
    "mesh", "shrink",  # CSS class names (page backdrop, flex shrink)
}
BAD_CHARS = re.compile(r"[čšţ‘’`]")  # not part of the 2026 alphabet; ʼ (U+02BC) is the tutuq
JSX_TEXT = re.compile(r">([^<>{}]*[A-Za-zÖöĞğŞşÇç][^<>{}]*)<")
STRING = re.compile(r'"([^"\n]{3,})"|`([^`\n]{3,})`')
PROSE = re.compile(r"[A-ZÖĞŞÇa-zöğşç][a-zöğşçʼ]+\s+[a-zöğşçʼ]")


CODE = re.compile(r"=>|[=;(){}]|(?:^|\s|:)(?:bg|text|border|rounded|flex|grid|px|py|size|h|w|ring|shadow|sheet|max|min|gap|items|justify|mx|my|mt|mb|pl|pr|font|tracking|leading|inline|absolute|relative|sticky|z|top|left|right|bottom|inset|overflow|divide|scroll|cursor|transition|duration|order|col|row)-|className")


def _fragments(text: str):
    for m in JSX_TEXT.finditer(text):
        if not CODE.search(m.group(1)):
            yield m.group(1)
    for m in STRING.finditer(text):
        s = m.group(1) or m.group(2)
        if PROSE.search(s) and not CODE.search(s) and not s.startswith(("/", "http", "data:")):
            yield s


def test_ui_text_uses_2026_alphabet():
    problems = []
    for path in sorted(SRC.rglob("*.ts*")):
        # samples.ts holds deliberate old-alphabet examples (the converter demo)
        if path.name.endswith(".test.ts") or path.name == "samples.ts":
            continue
        text = path.read_text(encoding="utf-8")
        for frag in _fragments(text):
            if BAD_CHARS.search(frag):
                problems.append(f"{path.name}: bad character in {frag.strip()!r}")
            for word in re.findall(r"[\wʼʻ'‘’`]+", frag):
                if re.search(r"[A-Za-zÖöĞğŞşÇç]", word) and re.search(r"[Ѐ-ӿ]", word):
                    problems.append(f"{path.name}: {word!r} mixes Latin and Cyrillic letters")
                    continue
                if word in KEEP or not re.search(r"[a-z]", word):
                    continue
                if to_new(word) != word:
                    problems.append(f"{path.name}: {word!r} -> {to_new(word)!r}")
    assert not problems, "\n".join(problems)
