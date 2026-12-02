# Law corpus

One JSONL file per law, one line per article, built by `scripts/build_law_corpus.py` from the official Uzbek (Latin script) text on lex.uz.

| Code | Act | Uzbek (Latin) | Russian |
|------|-----|---------------|---------|
| `competition` | O‘RQ-850, 03.07.2023, "Raqobat toʻgʻrisida" | https://lex.uz/docs/-6518381 | https://lex.uz/ru/docs/6518383 |
| `consumer` | 221-I, 26.04.1996, "Isteʼmolchilarning huquqlarini himoya qilish toʻgʻrisida" | https://lex.uz/docs/-4704 | https://lex.uz/ru/docs/14643 |
| `ecommerce` | O‘RQ-792, 29.09.2022, "Elektron tijorat toʻgʻrisida" | https://lex.uz/docs/-6213382 | https://lex.uz/ru/docs/6213428 |
| `advertising` | O‘RQ-776, 07.06.2022, "Reklama toʻgʻrisida" | https://lex.uz/docs/-6052631 | https://lex.uz/ru/docs/6052633 |
| `personal_data` | O‘RQ-547, 02.07.2019, "Shaxsga doir maʼlumotlar toʻgʻrisida" | https://lex.uz/docs/-4396419 | https://lex.uz/ru/docs/4396428 |

Line format:

```json
{"id": "competition:18", "law": "competition", "article": "18", "title": "...", "text": "...", "source": "https://lex.uz/docs/-6518381", "act": "..."}
```

- `text` is the article body, one paragraph per line. Classifier indexes and amendment notes from lex.uz are left out.
- Articles added later with a superscript number (for example 12¹) have `article` = `"12-1"`.
- The text keeps the official 1995 Latin spelling (oʻ, gʻ, sh, ch). Conversion to the 2026 alphabet happens only for display.
- `manifest.json` records the act title, source URLs, article count and build date. lex.uz always serves the current edition, so rebuild before the event with `python scripts/build_law_corpus.py --refresh`.
