# Benchmark

Date: 2026-11-25. Gold clauses: 200 (103 draft, 97 synthetic). Prompt version: n/a.

Models: n/a. LLM cost of the recorded run: $0.00.

| Metric | Ziyrak AI (LLM) | Keyword baseline |
|---|---|---|
| Precision | not run | 0.440 |
| Recall | not run | 0.541 |
| F1 | not run | 0.485 |
| Category accuracy (on true positives) | not run | 0.875 |
| Law article hit (on true positives) | not run | 0.975 |

## By label source

| Source | Method | Precision | Recall | F1 | n |
|---|---|---|---|---|---|
| draft | Baseline | 0.226 | 0.857 | 0.358 | 103 |
| synthetic | Baseline | 0.737 | 0.467 | 0.571 | 97 |

Label sources: `synthetic` clauses were written by the team with known labels; `draft` are real clauses from public offers, labelled by the team and still waiting for the lawyer's review (see data/gold/README.md). Numbers on `draft` change once the lawyer confirms the labels.

Reproduce: `python scripts/bench.py --baseline` (free) and `python scripts/bench.py --replay <run dir>` (recorded LLM answers, no API calls).
