# Possible cartels and card placing: plan

Spec: `docs/superpowers/specs/2026-12-02-kartellar-design.md`. Inline execution, TDD per task, commits as abdulloh.

1. `backend/radar/cartels.py`: `day_prices`, `price_clusters(rows, tol=0.005, min_size=3)`, `group_stats(market, ids)`,
   `market_cartels(market)`, `all_cartels()`; `GET /api/radar/cartels[?market=]`.
   Tests `tests/test_radar_cartels.py`: 3 within 0.5% form a group and a far 4th stays out; 2 sellers never;
   a group repeated on 2 days has days == 2; sorted by days then share.
2. Entity kind `cartel` (facts, flag `competition:19`, expand members/market/laws); market expand `cartels`;
   seller fact on membership; `POST /cases` accepts `with: [rel]` and seeds those cards and strings.
   Tests in `tests/test_radar_entities.py` and `tests/test_radar_cases.py`.
3. Frontend types and client (`cartels`, `createCase(first, with)`), `custom` node kind with `title`, `text`, `ctype`;
   `board.ts`: `addAt`, `addCustom`, `updateCustom` with vitest tests.
4. Workbench: left pane tabs (Taxtada | Qöşiş | Kartellar), drag and drop onto the board, own cards and their
   editor, cartel card face, "Taxtaga qöy" for a group.
5. Case list: "Ehtimoliy kartellar" section with "Tergov boşlaş".
6. Verify (pytest, vitest, build, alphabet, UI on live data), README, privacy scan, commit.
