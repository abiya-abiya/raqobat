# Gold benchmark clauses

`clauses.jsonl` holds 200 labelled clauses, one JSON object per line:

```json
{"id": "...", "doc_slug": "...", "profile": "consumer_offer", "text": "...",
 "unfair": true, "category": "C1_unilateral_change", "law_refs": ["consumer:21"], "label_source": "synthetic"}
```

- `category` uses only the fixed taxonomy codes (C1–C6, S1–S6). It is `null` when `unfair` is false.
- `law_refs` are article ids from `data/laws/*.jsonl`.
- `profile` decides which categories and laws the system may use for the clause.

## Label sources

| `label_source` | Rows | Who labelled | Status |
|---|---|---|---|
| `synthetic` | 97 | Ziyrak AI team, written with a known label | Final: 60 unfair (5 per category) and 37 hard fair cases that use similar wording |
| `draft` | 103 | Ziyrak AI team (analyst role) | Waiting for review by the team lawyer |

The `draft` rows are real clauses from the public documents in `data/docs/`: every clause the keyword baseline flagged (53) plus 50 random other clauses. This sample over-represents clauses that contain trigger words, so `draft` precision of the keyword baseline is lower and its recall higher than on a random sample. 14 of the 103 are labelled unfair.

## Labelling rules

1. A clause is **unfair** when it moves a right or a risk to the consumer or seller in a way named by one of the taxonomy categories, and a reasonable reading of the cited law makes it invalid or abusive (consumer law art. 21 for consumer terms, personal data law art. 21 for consent, competition law art. 18 for terms imposed by a platform with dominant position or dominant bargaining power).
2. Ordinary terms are **fair**: force majeure, user obligations, informational clauses, maintenance pauses, moderation of user reviews, refunds or notices that meet the law.
3. Changing prices for future orders is fair; changing the price of a confirmed order, or the contract itself without notice or with "continued use means consent", is `C1_unilateral_change`.
4. When two categories fit, the one closest to the harm is chosen (for example, withholding seller money is `S5_payment_delay`, not `C2_liability_exclusion`).
5. Russian and Uzbek copies of the same clause are labelled the same.

## Lawyer review

The reviewer confirms or changes `unfair`, `category` and `law_refs` for each `draft` row and sets `label_source` to `lawyer`. After that, rerun `python scripts/bench.py --baseline` and the LLM benchmark. Record the reviewer's role here, not a personal name.
