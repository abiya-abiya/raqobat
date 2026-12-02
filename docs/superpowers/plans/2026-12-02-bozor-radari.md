# Bozor radari (Market Radar) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A market-wide early-warning system for the Competition Committee. It watches the commodity exchange (UZEX) live and retail prices, flags signs of collusion and abuse of dominance with explainable screens, and hands the inspector graph-based reports and the existing interactive desk to confirm or reject each signal and draft an evidence memo.

**Architecture:** Framework-free core in `ziyrak/market/` covers parsing, the goods catalogue, daily panels, factor adjustment, screens, risk, the synthetic generator, the benchmark and the memo. A new Django app `backend/radar/` holds storage, the collector command, the scan job and the REST API under `/api/radar/`. The React UI reuses `PageHero`, `Desk` (with generalized cards), the StatsPage widgets and the review components, and adds one SVG chart primitive.

**Tech Stack:** Python 3.11+, Django 5 + DRF, httpx, python-docx, PyYAML. React 19, `@xyflow/react` 13, Tailwind 4, Motion, vitest. No new chart library. Optional `google-genai` for the Gemini provider.

**Spec:** the user's requests in chat of 2026-12-02, and `docs/radar-taklif.md`:
- "butun bozor uçun qilaveramiz" (the whole market, not only fuel);
- "reportni hozirgidek grafiklar asosida qilinsin" (graph-based reports, as now);
- "inspektor uçun iş stoli funksionalliği bunga ham qöllansin" (the inspector's desk applies here too);
- "iloji boriça hozirgi UI komponentlardan foydalaning" (reuse current UI components);
- German MTS-K idea (5-minute price reporting) extended to the whole market through Uzbek fiscal-receipt data (synthetic in the demo).

## Global Constraints

- Every Uzbek string a user sees uses the 2026 alphabet (Ö Ğ Ş Ç, ʼ). `tests/test_ui_alphabet.py` must pass. Add non-Uzbek words to its `KEEP` set only when they are English terms or names.
- Code comments, commits and docs for developers are in English. Commit messages carry **no** AI co-author line (user rule).
- No personal data anywhere: fixtures, seeds, logs, commits. Seller names of individual entrepreneurs (patterns `YATT`, `ЯТТ`, `ИП`, `XK`, `YaTT`) are masked as `YaTT #<6 hex of sha1(name)>` at parse time.
- Synthetic and simulated records carry `synthetic=True` and show a visible `Sintetik` or `Simulyatsiya` label everywhere they appear, including the DOCX.
- Collector politeness: fetch only `https://uzex.uz/Trade/NewSpotTable` and `https://uzex.uz/Trade/List`. Never fetch `/Trade/OffersSum*`, `/Trade/Offer*`, `/Servis/*` or `/Search/*` (robots.txt). Interval ≥ 300 s, only during 09:00–18:00 Asia/Tashkent, Monday–Friday. User-Agent `ZiyrakRadar/0.1`, timeout 20 s, exponential backoff up to 30 min.
- The system works fully with no LLM key (template texts). The LLM is used only to write prose; it never decides a signal.
- Signals are leads, not accusations. The UI and the DOCX say "signal", "belgi" or "tekşiriş uçun asos", never "kartel aniqlandi". Only the inspector's decision moves a signal to confirmed or rejected.
- Law references use the existing `"<source code>:<article>"` format, for example `competition:19`.
- Charts: read the `dataviz` skill before writing chart code. Hand-built SVG, accessible (title or aria-label, table fallback), works in light print.
- Gradle is not involved. Run backend tests with `pytest -q` from the repo root and frontend tests with `npm test` in `frontend/`.
- Work on branch `feat/bozor-radari`.

## Design decisions

**Data layers**
- Wholesale (real, live): UZEX "Birja savdolariga qöyildi (söm) Yangi" gives the lots: lot id, product, volume per contract, start price, contracts today, warehouse, seller, trade time. "Tuzilgan bitimlar reyestri" gives the deals: date, deal no, price, contract no, product mark, quantity, unit, type, status.
- Retail (synthetic now, real-ready): rows shaped like fiscal receipts: `at, mxik, seller_tin, seller_name, region, price, qty`. A CSV import command makes the real feed pluggable.
- Registry (synthetic now, real-ready): `tin, name, director_id, founder_ids, address_id`, used to build affiliation groups under art. 10.
- Cost factor: the USD/UZS daily rate from the Central Bank's public JSON (`https://cbu.uz/uz/arkhiv-kursov-valyut/json/USD/<YYYY-MM-DD>/`), cached on disk. **Verify the URL shape in Task 5**. With no network, use a flat rate and set `factor_ok=False` in the scan info.

**Whole market:** `goods.yaml` maps product-name patterns (ru/uz, regex) to about 40 named markets: LPG, diesel, AI-80/92/95, cement M400/M500, flour, sugar, sunflower oil, cottonseed oil, rebar, coal, polyethylene, polypropylene, sulfur, cotton fibre, wheat, maize, urea, ammonium nitrate, soda and others. Each market has `code, title_uz, unit, fx_beta, group`. Any unmatched product becomes an automatic market `auto:<slug of first 4 normalized words>`, so every lot belongs to some market.

**Screens** (all on factor-adjusted daily panels, trading days only):

| kind | label (UI) | fires when | law_refs |
|---|---|---|---|
| `parallel_price` | Parallel narx | ≥3 active sellers, and within a 5-day window ≥70% of them raise the adjusted start price by ≥5% | competition:19, competition:29 |
| `price_rigidity` | Narx qotişi | 10-day cross-seller CV < 0.4 × trailing 30-day median CV, and median price up ≥3% | competition:29 |
| `supply_withholding` | Hajm uşlaş | 10-day offered volume ≤ 0.7 × trailing 30-day level, sell-through ≥ 0.9, adjusted price ≥ +5% | competition:19 |
| `dominant_spike` | Ustun mavqe narxi | top seller's 30-day volume share ≥ 50%, and its adjusted price +10% in 10 days | competition:11, competition:18 |
| `pass_through` | Chakana uzatiş asimmetriyasi | wholesale index −5% over 14 days while the retail index of the same market moves > −1% with a 7-day lag (per region) | competition:19, competition:11 |

- Adjusted price = `price / (usd_t / usd_window_start) ** fx_beta`.
- Score in 0..1 per screen as defined in Task 6. Severity: `high` ≥ 0.75, `medium` ≥ 0.5, else `low`.
- If ≥2 flagged sellers belong to one affiliation group, the score is multiplied by 1.15, capped at 1. The evidence notes "10-modda: şaxslar guruhi".
- Market risk = `1 − Π(1 − score_i)` over that market's open (pending or confirmed) signals in the last 30 days.

**Desk reuse** (no new card components, only generalized props):
- Market desk: root `market` uses `DeskCompany` (kicker "Bozor", Store icon, chips: sellers, signals). Ring 1 holds law articles (`DeskLaw`, count label "signal"). Ring 2 holds signals (`DeskClause`, kicker = kind label, number `S-<id>`, excerpt = explanation, severity, decision). Ring 3 holds sellers (`DeskDoc`, kicker "Sotuvçi", chips: price change, share). Signal→law strings are cuttable (they edit `law_refs`). Seller→signal strings are support strings. Affiliated sellers get a dashed faint string labelled with the shared link (weak in the layout). Ring labels: "Qonun moddalari", "Signallar", "Sotuvçilar".
- Seller desk: root seller (`DeskCompany` kicker "Sotuvçi"), then markets (`DeskDoc` kicker "Bozor"), then signals, then laws, with affiliates as dashed strings.

**Pages** (all under `Shell`):
- `/radar`: Radar overview.
- `/radar/bozor/:code`: one market, with views `Grafiklar | Iş stoli | Hisobot`, the same tablist pattern as AnalysisPage.
- `/radar/sotuvchi/:id`: one seller desk.
- The Radar section on `/statistika`.
- Nav item "Radar" first in `Shell`.

**Report ("Hisobot")** is a printable page made of charts: price lines per seller with shaded signal windows, volume bars (offered and sold), wholesale vs retail index lines, a signals table with `Stamp` decisions, sellers with affiliations, cited articles (`LawCitation`), and an LLM or template summary. There is a "DOCX" button for the memo, and the browser prints the page to PDF through print CSS.

**Live demo:** react-query refetches radar pages every 30 s and shows a "Jonli" pulse with the last collect time. `POST /api/radar/simulate` (only when `RADAR_DEMO=1`) injects a labelled synthetic collusive group into today's data of a chosen real market and rescans. `DELETE` removes only simulated rows.

## Review Focus

1. **A market with fewer than 3 sellers, or a monopoly.** `parallel_price` and `price_rigidity` must stay silent. Only `dominant_spike` may fire. Test: `test_screens_silent_below_three_sellers` (Task 6).
2. **Re-scan after inspector decisions.** Existing signals keep their decision, note and `law_refs`. A rescan never duplicates a signal for the same market, kind and overlapping window. Test: `test_rescan_keeps_decisions_and_does_not_duplicate` (Task 9).
3. **Collector failures.** If UZEX returns an error, a changed layout (no table) or an empty table, the collector logs it, records the error in the live status, keeps earlier data and keeps looping. Tests: `test_parse_spot_table_layout_change_raises`, `test_collect_once_records_error_and_keeps_data` (Tasks 1 and 4).
4. **A common cost shock** (USD +12% in a week) lifts every import-heavy price. `parallel_price` must not fire on factor-adjusted prices in the synthetic "innocent shock" scenarios. Test: `test_fx_shock_is_not_a_signal` (Task 6), and benchmark false positives are reported (Task 8).
5. **Simulation and synthetic data never pass as real.** Every API row carries `synthetic`. `DELETE /simulate` removes only simulated rows. The DOCX marks synthetic sellers. Tests: `test_simulate_then_delete_leaves_real_rows`, `test_memo_marks_synthetic` (Tasks 10 and 12).

---

### Task 1: Market core package, schema and UZEX parsers

**Files:**
- Create: `ziyrak/market/__init__.py`, `ziyrak/market/schema.py`, `ziyrak/market/uzex.py`
- Create: `tests/fixtures/uzex_spot.html`, `tests/fixtures/uzex_deals.html`, `tests/fixtures/uzex_empty.html`
- Test: `tests/test_market_uzex.py`
- Modify: `.gitignore` (add `data/radar/`)

**Interfaces:**
- Produces:
  - `Lot(source:str, lot_id:str, product:str, seller:str, unit:str, volume:float, start_price:float, contracts:int, warehouse:str, trade_day:date, trade_window:str, observed_at:datetime, synthetic:bool=False)`
  - `Deal(deal_no:str, contract_no:str, product:str, qty:float, unit:str, price:float, kind:str, status:str, day:date, synthetic:bool=False)`
  - `RetailRow(at:datetime, mxik:str, seller_tin:str, seller_name:str, region:str, price:float, qty:float, synthetic:bool=True)`
  - `RegistryRow(tin:str, name:str, director_id:str, founder_ids:list[str], address_id:str, synthetic:bool=True)`
  - All are frozen dataclasses in `schema.py`.
  - `uzex.parse_spot_table(html:str, observed_at:datetime) -> list[Lot]`
  - `uzex.parse_deals(html:str) -> list[Deal]`
  - `uzex.mask_person(name:str) -> str`
  - `class LayoutChanged(ValueError)`

- [ ] **Step 1:** Save trimmed fixtures from the live pages. Keep the `<thead>` and 4–6 rows each. Replace every seller name with `Namuna Savdo MChJ 1..n` and one `YATT Namuna Shaxs`. `uzex_empty.html` is the page with the table element removed.
- [ ] **Step 2: Write failing tests**
  - `test_parse_spot_table_reads_rows`: there are n lots. The first has `start_price == 5400000.0`, `contracts == 400`, `trade_day == date(2026,12,2)`, `trade_window == "11:30-11:50"`, and `lot_id` is the number before the bracket.
  - `test_parse_spot_table_unescapes_cyrillic`: the product contains Cyrillic letters, not `&#x`.
  - `test_parse_spot_table_masks_individuals`: the YATT seller becomes `YaTT #` plus 6 hex characters, the same for the same input.
  - `test_parse_spot_table_layout_change_raises`: `uzex_empty.html` raises `LayoutChanged`.
  - `test_parse_deals_reads_rows`: `price == 116000000.0`, `qty == 10`, `day == date(2026,12,1)`.
  - `test_parse_numbers_handle_comma_and_space`: `"5 400 000,0"` gives `5400000.0`.
- [ ] **Step 3:** Run `pytest tests/test_market_uzex.py -q`. Expected: FAIL (module missing).
- [ ] **Step 4:** Implement with `re` + `html.unescape` (no new parser dependency). Detect columns by Uzbek header text, not by position. Raise `LayoutChanged` when a required header is missing.
- [ ] **Step 5:** Run the tests. Expected: PASS.
- [ ] **Step 6:** Commit `feat(radar): UZEX lot and deal parsers`.

### Task 2: Goods catalogue for the whole market

**Files:**
- Create: `ziyrak/market/goods.yaml`, `ziyrak/market/catalog.py`
- Modify: `pyproject.toml` (package-data `market/*.yaml`)
- Test: `tests/test_market_catalog.py`

**Interfaces:**
- Produces:
  - `MarketDef(code:str, title:str, unit:str, fx_beta:float, group:str, auto:bool)`
  - `catalog.load() -> list[MarketDef]`
  - `catalog.classify(product:str) -> MarketDef`, which always returns a market
  - `catalog.normalize_unit(unit:str, qty:float) -> tuple[str,float]` (kg → tonna ÷1000; "тонна", "tonna" → "tonna")

- [ ] **Step 1: Failing tests**
  - `test_classify_known_markets`: "Сжиженный газ пропан-бутан" → `lpg`; "Цемент М400" → `cement_m400`; "Мука пшеничная 1 сорт" → `flour_1`; "Арматура 12 мм Ст35ГС ... АО Узметкомбинат" → `rebar`.
  - `test_classify_unknown_creates_auto_market`: an unseen product gives `auto=True` and a code starting with `auto:`, stable across calls.
  - `test_seller_and_warehouse_words_do_not_split_markets`: two rebar lots from different sellers give the same code.
  - `test_every_market_has_uzbek_2026_title`: `to_new(title) == title` for all.
  - `test_normalize_unit_kg_to_tonna`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Write `goods.yaml` with about 40 markets (fields as in Design decisions). Defaults: `fx_beta` 0.6 for import-heavy goods (lpg, sugar, sunflower oil, polyethylene, polypropylene), 0.2 for domestic goods, 0.3 otherwise. Implement `classify` as an ordered regex match on a lower-cased name with seller and legal-form tails stripped (`АО|AJ|MChJ|ООО|МЧЖ|YATT…`).
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(radar): goods catalogue covering every exchange product`.

### Task 3: Radar Django app, models and store

**Files:**
- Create: `backend/radar/__init__.py`, `apps.py`, `models.py`, `admin.py`, `store.py`, `migrations/0001_initial.py` (via makemigrations)
- Modify: `backend/config/settings.py` (`INSTALLED_APPS += ["radar"]`, `RADAR_DEMO = os.getenv("RADAR_DEMO") == "1"`, `RADAR_DATA = ROOT_DIR / "data" / "radar"`)
- Test: `backend/radar/tests/test_store.py`

**Interfaces:**
- Produces models:
  - `Market(code PK, title, unit, group, auto, fx_beta)`
  - `Seller(name, tin null, region, synthetic, simulated)`, unique on (name, synthetic, simulated)
  - `LotObs(market FK, seller FK, lot_id, day, window, start_price, volume, contracts, warehouse, observed_at, synthetic, simulated)`, unique on (lot_id, day, observed_at)
  - `DealRow(market FK, deal_no, contract_no, day, price, qty, kind, status, synthetic, simulated)`, unique on (deal_no, contract_no, day, price, qty)
  - `RetailObs(market FK, seller FK, region, at, price, qty, synthetic, simulated)`
  - `Affiliation(a FK Seller, b FK Seller, kind in {director, founder, address}, detail, synthetic)`
  - `Signal(market FK, kind, start, end, score, severity, sellers M2M, evidence JSON, law_refs JSON, explanation, decision in {pending, confirmed, rejected}, note, reviewed_at, synthetic, created_at)`
  - `Snapshot(url, fetched_at, sha256 unique, path, ok, error)`
  - `CollectorStatus` singleton (`last_ok_at, last_error, last_error_at, lots_today`)
- Produces store functions (`backend/radar/store.py`):
  - `ingest_lots(lots:list[Lot], simulated=False) -> int` (rows added; classifies the market through `catalog.classify` and upserts Market and Seller)
  - `ingest_deals(deals) -> int`
  - `ingest_retail(rows, simulated=False) -> int`
  - `ingest_registry(rows) -> int` (builds Affiliation pairs)
  - `clear_simulated() -> int`

- [ ] **Step 1: Failing tests**
  - `test_ingest_lots_creates_market_and_seller`.
  - `test_ingest_lots_is_idempotent`: the same list twice gives 0 on the second call.
  - `test_ingest_registry_builds_pairs`: two sellers with the same `director_id` give one `director` affiliation.
  - `test_clear_simulated_keeps_real`.
- [ ] **Step 2:** Run `pytest backend/radar -q`. Expected: FAIL.
- [ ] **Step 3:** Implement the models, `makemigrations radar` and the store.
- [ ] **Step 4:** Run the tests. Expected: PASS. Run `pytest -q` (the whole suite stays green).
- [ ] **Step 5:** Commit `feat(radar): storage for lots, deals, retail, affiliations and signals`.

### Task 4: Live collector

**Files:**
- Create: `ziyrak/market/fetch.py`, `backend/radar/collector.py`, `backend/radar/management/commands/radar_collect.py`
- Test: `backend/radar/tests/test_collector.py`

**Interfaces:**
- Consumes: `uzex.parse_*` (Task 1) and `store.ingest_*` (Task 3).
- Produces:
  - `fetch.ALLOWED = ("https://uzex.uz/Trade/NewSpotTable", "https://uzex.uz/Trade/List")`
  - `fetch.polite_get(url:str, client:httpx.Client|None=None) -> bytes`: raises `PermissionError` for any URL whose path does not start with an allowed one.
  - `collector.collect_once(get=fetch.polite_get, now=None) -> dict` returns `{"lots": int, "deals": int, "ok": bool, "error": str|None}`, archives raw gzip under `RADAR_DATA/raw/<day>/<sha>.html.gz`, and updates `CollectorStatus`.
  - `collector.in_trading_hours(dt) -> bool`
  - Command: `python manage.py radar_collect [--loop] [--interval 300]`; `--loop` sleeps outside trading hours and backs off on errors (300 → 600 → … ≤ 1800 s).

- [ ] **Step 1: Failing tests** (inject a fake `get` that returns fixture bytes)
  - `test_polite_get_refuses_disallowed`: `/Trade/OffersSumNew` raises `PermissionError`.
  - `test_collect_once_ingests_and_archives`.
  - `test_collect_once_dedupes_same_snapshot`: the same bytes twice give one `Snapshot` and 0 new lots.
  - `test_collect_once_records_error_and_keeps_data`: the fake raises `httpx.HTTPError` after a good run, giving `ok=False`, `CollectorStatus.last_error` set, and the lot count unchanged.
  - `test_in_trading_hours`: Tuesday 10:00 Tashkent is True, Saturday is False, Tuesday 20:00 is False.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement, using `User-Agent: ZiyrakRadar/0.1` and a 20 s timeout. Request the deal registry with `Length=500` on page 1 only. Deeper history is out of scope because paging is form-driven.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Manual check, with network and only during trading hours: run `python backend/manage.py radar_collect` once and confirm a non-zero lot count. Record the result in the task notes.
- [ ] **Step 6:** Commit `feat(radar): polite live collector for UZEX`.

### Task 5: Daily panels and the cost factor

**Files:**
- Create: `ziyrak/market/series.py`, `ziyrak/market/factors.py`
- Test: `tests/test_market_series.py`

**Interfaces:**
- Produces:
  - `Panel(market:str, days:list[date], sellers:list[str], price:dict[str,list[float|None]], offered:dict[str,list[float]], sold:dict[str,list[float]], retail:dict[str,list[float|None]])`. `retail` is keyed by region and holds the median retail price per day.
  - `series.build_panel(market:str, lots:list[Lot], deals:list[Deal], retail:list[RetailRow], days:list[date]) -> Panel`. A seller's daily price is the median start price of their lots that day. `offered` = Σ volume × contracts. `sold` comes from deals matched by product market and day; when sellers cannot be matched, `sold` is market-level under the key `"*"`.
  - `series.index(panel) -> list[float|None]`: volume-weighted daily market price.
  - `factors.usd_rates(days:list[date], cache_dir:Path, get=None) -> tuple[dict[date,float], bool]`. Missing days carry the last known rate forward. Returns `ok=False` when the source failed.
  - `factors.adjust(prices:list[float|None], rates:list[float], beta:float) -> list[float|None]`

- [ ] **Step 1: Failing tests**
  - `test_build_panel_median_price_per_seller_day`.
  - `test_build_panel_offered_volume`.
  - `test_index_weights_by_volume`.
  - `test_adjust_removes_pure_fx_move`: prices that follow the USD rate exactly with beta 1 become flat.
  - `test_usd_rates_falls_back_when_offline`: `get` raises, so `ok is False` and the rates are flat.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement in pure Python (`statistics.median`). First fetch one real CBU JSON by hand and confirm the field names (`Rate`, `Date`). Write the parser to match what you see and pin it with a saved one-line fixture.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(radar): daily market panels and USD factor adjustment`.

### Task 6: Screens and risk

**Files:**
- Create: `ziyrak/market/screens.py`, `ziyrak/market/risk.py`
- Test: `tests/test_market_screens.py`

**Interfaces:**
- Consumes: `Panel` and `factors.adjust` (Task 5).
- Produces:
  - `SignalDraft(market:str, kind:str, start:date, end:date, score:float, sellers:list[str], evidence:dict, law_refs:list[str])`
  - `screens.KINDS: dict[str, dict]`, with `label` (Uzbek 2026) and `law_refs` per kind, exactly as in the Design table.
  - `screens.run_all(panel:Panel, rates:list[float], beta:float, groups:dict[str,str]) -> list[SignalDraft]`, where `groups` maps seller → affiliation group id.
  - `risk.severity(score) -> "high"|"medium"|"low"`
  - `risk.market_risk(scores:list[float]) -> float`
- Score formulas:
  - `parallel_price`: `share × min(1, median_rise / 0.15)`
  - `price_rigidity`: `min(1, (1 − cv_ratio / 0.4) + 0.5)` when it fires
  - `supply_withholding`: `min(1, (0.7 − vol_ratio) / 0.4 + 0.5)`
  - `dominant_spike`: `min(1, rise / 0.25)`
  - `pass_through`: `min(1, abs(wholesale_drop) / 0.15)`
  - Then the ×1.15 affiliation boost, capped at 1.
  - `evidence` holds the numbers a human needs: window, per-seller changes, ratios, factor_ok, beta.
- Merging: consecutive firing windows of one kind and market merge into one draft spanning them.

- [ ] **Step 1: Failing tests** (hand-built panels of 40 days)
  - `test_parallel_price_fires_on_coordinated_rise`: 4 of 5 sellers +12% within 3 days gives a draft with those 4 sellers and `law_refs == ["competition:19","competition:29"]`.
  - `test_screens_silent_below_three_sellers`: with 2 sellers both +20%, no `parallel_price` or `price_rigidity`.
  - `test_fx_shock_is_not_a_signal`: USD +12% and every price × 1.12^0.6, with beta 0.6, gives no `parallel_price`.
  - `test_price_rigidity_fires`.
  - `test_supply_withholding_fires`.
  - `test_dominant_spike_fires_for_monopoly`: one seller with 80% share +15%.
  - `test_pass_through_asymmetry_fires`: wholesale −10%, retail flat in one region, so the draft evidence names that region.
  - `test_affiliated_boost_and_note`.
  - `test_windows_merge`.
  - `test_severity_thresholds`.
  - `test_market_risk_combines`: `[0.5, 0.5]` gives `0.75`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement with the thresholds from the Design table. Treat a seller as active on a day when it has a price that day.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(radar): explainable collusion and dominance screens`.

### Task 7: Synthetic market generator and affiliations

**Files:**
- Create: `ziyrak/market/synthetic.py`, `ziyrak/market/groups.py`
- Test: `tests/test_market_synthetic.py`

**Interfaces:**
- Produces:
  - `Scenario(name:str, market:str, kind:str, members:list[str], start_day:int, params:dict)`
  - `World(lots, deals, retail, registry, scenarios:list[Scenario], innocent:list[Scenario], days:list[date], usd:dict[date,float])`
  - `synthetic.generate(seed:int=7, days:int=120, end:date|None=None, markets:int=24) -> World`. All names are `Namuna <Uzbek word> MChJ <n>` with `synthetic=True`. Tins are `9xxxxxxxx`. Retail rows have mxik `SYN-<market>`.
  - `synthetic.inject_collusion(world_or_today_lots, market:str, members:int=4, jump:float=0.14) -> list[Lot]` (used by the live simulation)
  - `groups.affiliation_groups(registry:list[RegistryRow]) -> dict[str,str]` (union-find over shared director, founder or address; keys are seller names)
- Scenarios in the default world (fixed seed):
  - `lpg`: parallel + withholding, 5 members (mirrors the public propane case shape: price +27%, offered volume −35%).
  - `cement_m400`: rigidity.
  - `sugar`: dominant spike.
  - `flour_1`: retail pass-through feathers in 2 regions.
  - `rebar`: parallel with an affiliated pair.
  - Innocent: a USD +12% week across import-heavy markets, and a seasonal rise in `wheat`.

- [ ] **Step 1: Failing tests**
  - `test_generate_is_deterministic`.
  - `test_generate_marks_everything_synthetic`.
  - `test_scenarios_have_ground_truth`.
  - `test_affiliation_groups_union_find`: a–b share a director and b–c share an address, so a, b and c are one group.
  - `test_inject_collusion_returns_labelled_lots`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement. Base price per market is a random walk with σ 0.6% per day plus the USD factor × `fx_beta`. Retail = wholesale index × markup (1.25–1.4) with a 3–7-day lag and a ±1.5% daily noise.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(radar): synthetic market world with ground-truth scenarios`.

### Task 8: Benchmark and propane backtest

**Files:**
- Create: `ziyrak/market/bench.py`, `scripts/radar_bench.py`, `data/radar_history/lpg_weekly.csv` (tracked, outside the ignored `data/radar/`)
- Create (generated): `docs/radar-benchmark.md`, `docs/radar-benchmark.json`
- Test: `tests/test_market_bench.py`

**Interfaces:**
- Consumes: `synthetic.generate`, `series.build_panel`, `screens.run_all` and `groups`.
- Produces:
  - `bench.evaluate(world:World) -> dict` with `precision, recall, fp_innocent, median_delay_days, by_kind`. A scenario counts as detected when a draft for its market and kind starts ≤ 20 trading days after `start_day` and shares ≥ 1 member.
  - `bench.backtest_weekly(csv_path) -> dict` with `first_signal_week, rows`. It applies the withholding and price rule at week granularity: offered ≤ 0.8 × the trailing 4-week mean and price ≥ +5% week over week.
- `lpg_weekly.csv` columns: `week_start, avg_price_uzs_t, offered_t, sold_t, source_url`. Fill it from public weekly UZEX reports (yuz.uz) for 2025-10 to 2026-03. **Every row cites its URL. Leave a week out rather than guess a number.**

- [ ] **Step 1: Failing tests**
  - `test_evaluate_reports_metrics_on_small_world`: seed 3, 60 days, 8 markets; the keys exist and the values are in [0, 1].
  - `test_backtest_weekly_finds_first_signal`: an inline CSV fixture with a drop in week 5 gives `first_signal_week == "<week 5 date>"`.
  - `test_backtest_rows_require_source_url`: a row without a URL raises `ValueError`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement. `scripts/radar_bench.py` writes the md and json. The md has a metrics table, a false-positive line for the innocent scenarios, the propane backtest result with its honest caveat (weekly, market-level, no per-seller data), and the date.
- [ ] **Step 4:** Run the tests. Expected: PASS. Run `python scripts/radar_bench.py` and read `docs/radar-benchmark.md`. If recall < 0.8 or fp_innocent > 0, tune only through the thresholds in `screens.py` and say so in the md. Never tune on the propane CSV.
- [ ] **Step 5:** Commit `feat(radar): synthetic benchmark and weekly propane backtest`.

### Task 9: Scan job, signal persistence and seeding

**Files:**
- Create: `backend/radar/scan.py`, `backend/radar/management/commands/radar_seed.py`, `backend/radar/management/commands/radar_scan.py`, `backend/radar/management/commands/radar_import_retail.py`
- Test: `backend/radar/tests/test_scan.py`

**Interfaces:**
- Consumes: Tasks 3, 5, 6 and 7.
- Produces:
  - `scan.scan_market(code:str, days:int=90) -> list[Signal]`
  - `scan.scan_all(days:int=90) -> dict` (`{"markets": n, "signals": n, "factor_ok": bool}`)
  - `scan.start_scan() -> bool` (background thread, same pattern as `core.services.start_analysis`)
  - `scan.explain(draft) -> str`: an Uzbek 2026 template sentence built from the evidence. The LLM may replace it later (Task 11).
  - Upsert rule: a draft matches an existing Signal with the same market and kind whose window overlaps. Then update score, end, evidence and sellers, and keep decision, note, law_refs and reviewed_at. Otherwise create a pending Signal.
  - Commands:
    - `radar_seed --synthetic [--seed 7 --days 120]` loads the World, ingests it and scans;
    - `radar_scan`;
    - `radar_import_retail <csv>` with columns `at,mxik,seller_tin,seller_name,region,price,qty`.

- [ ] **Step 1: Failing tests**
  - `test_seed_then_scan_creates_signals_for_scenarios`: lpg, cement_m400, sugar, flour_1 and rebar each have at least one signal.
  - `test_rescan_keeps_decisions_and_does_not_duplicate`.
  - `test_import_retail_csv`.
  - `test_explain_is_2026_alphabet`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS. Run `pytest -q` (all green).
- [ ] **Step 5:** Commit `feat(radar): scan job with decision-preserving upserts and seeding`.

### Task 10: REST API

**Files:**
- Create: `backend/radar/views.py`, `backend/radar/urls.py`, `backend/radar/serializers.py`
- Modify: `backend/config/urls.py` (`path("api/radar/", include("radar.urls"))` before `api/`)
- Test: `backend/radar/tests/test_api.py`

**Interfaces:** (JSON field names are fixed here; the frontend types in Task 13 mirror them)
- `GET /api/radar/overview` → `{live:{last_ok_at,last_error,last_error_at,lots_today,demo:bool}, totals:{markets,sellers,lots_today,signals_open,reviewed}, markets:[{code,title,group,unit,auto,synthetic_share,last_price,change_7d,change_30d,spark:[number],risk,signals_open,retail:boolean}]}`. Sorted by risk desc.
- `GET /api/radar/markets/<code>` → `{market:{...as row}, days:[iso], sellers:[{id,name,synthetic,simulated,share,change_30d,group}], price:{<seller_id>:[number|null]}, offered:{...}, sold:{...}, index:[...], retail:{<region>:[...]}, usd:[...], factor_ok, signals:[Signal]}`
- `Signal` JSON: `{id,market,kind,kind_label,start,end,score,severity,sellers:[{id,name,synthetic}],evidence,law_refs,laws:[{id,law,law_title,article,title}],explanation,decision,note,reviewed_at,synthetic}`
- `GET /api/radar/sellers/<id>` → `{seller, markets:[{code,title,signals:[Signal]}], affiliates:[{id,name,kind,detail}]}`
- `GET /api/radar/markets/<code>/affiliations` → `[{a,b,kind,detail}]` among that market's sellers
- `POST /api/radar/signals/<id>/review {decision,note}` → Signal
- `POST /api/radar/signals/<id>/laws {law_refs}` → Signal; 400 for an unknown article (reuse the `core.library` lookup)
- `POST /api/radar/scan` → `{started:bool}`
- `GET /api/radar/stats` → `{by_kind:{}, by_market:{}, by_severity:{}, by_decision:{}, benchmark:<radar-benchmark.json or null>}`
- `POST|DELETE /api/radar/simulate {market, members?, jump?}` → 404 unless `RADAR_DEMO`; POST returns `{market, sellers:[...], signals:n}`
- `GET /api/radar/markets/<code>/memo.docx` (Task 12)

- [ ] **Step 1: Failing tests** (seed a small synthetic world in a fixture)
  - `test_overview_sorted_by_risk`.
  - `test_market_detail_series_lengths_match_days`.
  - `test_review_signal`.
  - `test_set_law_refs_rejects_unknown_article`.
  - `test_set_law_refs_can_empty_list`.
  - `test_simulate_404_without_demo`.
  - `test_simulate_then_delete_leaves_real_rows`.
  - `test_every_row_has_synthetic_flag`.
  - `test_market_code_with_colon_and_slash_safe`: an `auto:` code is URL-encoded and found.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement (APIView classes and the `extend_schema` style as in `core/views.py`).
- [ ] **Step 4:** Run the tests. Expected: PASS. Open `/api/docs/` and check that the radar endpoints are listed.
- [ ] **Step 5:** Commit `feat(radar): REST API for markets, signals, sellers and simulation`.

### Task 11: LLM prose for signals and reports (Claude, Gemini, template)

**Files:**
- Modify: `ziyrak/llm.py` (protocol method + implementations), `ziyrak/config.py` (`ZIYRAK_LLM` in {`auto`,`claude`,`gemini`,`keyword`}, `GEMINI_API_KEY`, `ZIYRAK_GEMINI_MODEL`), `.env.example` (placeholders only)
- Modify: `pyproject.toml` (`[project.optional-dependencies] gemini = ["google-genai>=1.0"]`)
- Modify: `backend/radar/scan.py` (use `explain_signal` when an LLM is live), `backend/core/services.py` (`llm_mode` reports gemini)
- Test: `tests/test_llm_market.py`

**Interfaces:**
- Produces:
  - `LLM.explain_signal(evidence:dict, kind_label:str, laws:list[LawArticle]) -> str` (≤ 3 sentences, Uzbek 2026, no accusation words)
  - `LLM.report_summary(market_title:str, signals:list[dict]) -> str` (≤ 120 words)
  - `KeywordLLM` and `FakeLLM` return the template text from `scan.explain`.
  - `GeminiLLM(_PromptLLM)` uses `google.genai.Client(api_key).models.generate_content` with `system_instruction` and JSON output, recorded through the existing `Recorder`. **Check the current SDK call and the model name at implementation time.** The default model is read from `ZIYRAK_GEMINI_MODEL`.
  - Output passes through `alifbo.to_new` and a banned-word filter (`kartel aniqlandi`, `aybdor`, `jinoyat`). A hit falls back to the template.

- [ ] **Step 1: Failing tests**
  - `test_keyword_llm_explain_uses_template`.
  - `test_explain_output_converted_to_2026_alphabet` (fake client returns 1995 spelling).
  - `test_banned_words_fall_back_to_template`.
  - `test_gemini_replay_uses_recorder` (fake client; second call served from the recorder).
  - `test_get_llm_selects_gemini_when_configured` (key set, `ZIYRAK_LLM=gemini`).
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS. Run `pytest -q`.
- [ ] **Step 5:** Commit `feat(llm): signal explanations and report summaries, Gemini provider`.

### Task 12: Evidence memo (DOCX)

**Files:**
- Create: `ziyrak/market/memo.py`
- Modify: `ziyrak/directive.py` (export `_shade` as `shade` and the org line as `ORG_LINE` for reuse)
- Modify: `backend/radar/views.py` (`MemoView`)
- Test: `tests/test_market_memo.py`

**Interfaces:**
- Produces: `memo.build_memo(market:dict, signals:list[dict], sellers:list[dict], affiliations:list[dict], summary:str, out:Path) -> Path`
  - Sections: 1 Bozor (title, period, data sources, factor_ok note); 2 Belgilar (table: #, kind, window, sellers, numbers, articles, inspector decision); 3 Aloqadorlik (art. 10 pairs); 4 Xulosa (summary); 5 Keyingi qadamlar (32-modda axborot söroviga asos).
  - Confirmed signals only when any exist. Otherwise all pending signals, with a red "LOYIHA" banner (same rule as `directive.select_findings`).
  - Every synthetic seller name gets the suffix " (sintetik)". When the market holds synthetic data, a banner says so.

- [ ] **Step 1: Failing tests**
  - `test_memo_has_sections`.
  - `test_memo_draft_banner_without_confirmed`.
  - `test_memo_marks_synthetic`.
  - `test_memo_text_2026_alphabet` (read back with python-docx and run each paragraph through `to_new`).
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement and wire `GET /api/radar/markets/<code>/memo.docx`.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(radar): evidence memo DOCX`.

### Task 13: Frontend data layer and generalized desk cards

**Files:**
- Modify: `frontend/src/lib/types.ts` (radar types mirroring Task 10), `frontend/src/lib/api.ts` (`api.radar.*`)
- Modify: `frontend/src/components/desk/nodes.tsx`:
  - `DeskCompanyData += kicker?:string; icon?:"building"|"store"|"user"; chips?:{label:string; tone:"plain"|"red"|"green"}[]`;
  - `DeskDocData += kicker?, chips?`;
  - `DeskClauseData += kicker?:string`, which replaces the "N-band" label when set;
  - `DeskLawData += countLabel?:string` (default "band").
  The defaults keep today's look exactly.
- Modify: `frontend/src/components/desk/Desk.tsx` (`legend?: [color, label, dashed][]` prop replacing `STRINGS` when set; `titleOf` uses `kicker` when present)
- Create: `frontend/src/components/desk/radarGraphs.ts`
- Test: `frontend/src/components/desk/radarGraphs.test.ts`, existing `graphs.test.ts`/`tree.test.ts` still pass

**Interfaces:**
- Produces:
  - `marketGraph(detail:RadarMarketDetail, affiliations:RadarAffiliation[]) -> DeskGraph & {meta: Map<string,{signalId:number; code:string}>}`. Node ids: `market`, `law-<source>:<article>`, `signal-<id>`, `seller-<id>`. Edge ids: `cite-<signalId>-<lawId>` (cuttable), `own-…` (support), `aff-<a>-<b>` (dashed, faint, label = kind in Uzbek).
  - `sellerGraph(detail:RadarSellerDetail) -> DeskGraph & {meta}`, with root `seller`.

- [ ] **Step 1: Failing tests**
  - `marketGraph puts laws on ring 1 and sellers under signals`: `radialFrom("market", edges)` gives depth 1 = law ids, depth 2 = signal ids, depth 3 = seller ids.
  - `affiliation strings are weak`: `isWeak` is true for `aff-` ids, so they do not change the tree.
  - `signal without law_refs hangs on "law-none"`.
  - `cite edges carry tone from decision`: confirmed → `confirmed`.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement the builders and generalize the cards (optional props only).
- [ ] **Step 4:** Run `npm test` and `npm run build`. Expected: PASS, no type errors. Open `/tahlil/<id>` and `/kompaniya/<name>` and confirm they look unchanged.
- [ ] **Step 5:** Commit `feat(ui): radar API client and desk cards generalized for markets`.

### Task 14: Chart primitives

**Files:**
- Read first: the `dataviz` skill.
- Create: `frontend/src/components/charts/TimeChart.tsx`, `frontend/src/components/charts/Sparkline.tsx`, `frontend/src/components/charts/scale.ts`, `frontend/src/components/charts/BarList.tsx` (moved from `StatsPage.tsx`, same markup), `frontend/src/components/charts/RiskMeter.tsx`
- Modify: `frontend/src/pages/StatsPage.tsx` (import `BarList` from charts)
- Test: `frontend/src/components/charts/scale.test.ts`

**Interfaces:**
- Produces:
  - `TimeChart({days:string[], series:{id:string; label:string; values:(number|null)[]; kind:"line"|"bar"; color?:string; emphasis?:boolean; synthetic?:boolean}[], bands?:{start:string; end:string; tone:"high"|"medium"|"low"; label:string; onClick?:()=>void}[], yFormat?:(v:number)=>string, height?:number, title:string})`. It draws SVG with a hover crosshair and tooltip listing all series at that day, dashes synthetic series, and adds a "Jadval" toggle that shows the same data as a table.
  - `Sparkline({values:(number|null)[], tone?:"up"|"down"|"flat"})`
  - `RiskMeter({value:number})`, reusing the `SEVERITY_TONE` colours
  - `scale.linear(domain:[number,number], range:[number,number])`, `scale.niceTicks(min,max,count) -> number[]`, `scale.gaps(values) -> [number,number][]` (null runs are gaps, not zeros)

- [ ] **Step 1: Failing tests**
  - `niceTicks(0, 97, 5)` → `[0,20,40,60,80,100]`.
  - `linear maps ends`.
  - `gaps splits on null runs`.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement following the dataviz skill (palette, axis, tooltip, a11y). Use the brand tokens from `index.css` and no new dependency.
- [ ] **Step 4:** Run `npm test` and `npm run build`. Expected: PASS. `/statistika` looks the same as before.
- [ ] **Step 5:** Commit `feat(ui): SVG time chart, sparkline and risk meter`.

### Task 15: Radar overview page and navigation

**Files:**
- Create: `frontend/src/pages/RadarPage.tsx`
- Modify: `frontend/src/main.tsx` (routes `/radar`, `/radar/bozor/:code`, `/radar/sotuvchi/:id`), `frontend/src/components/Shell.tsx` (NavItem "Radar" first), `frontend/src/components/widgets.tsx` (export `Kpi`)
- Test: `tests/test_ui_alphabet.py` (existing) passes

**Content (reuse):**
- `PageHero motif="chart" scene="network" kicker="Bozor radari" title="Butun bozor, jonli kuzatuv"`.
- KPI row of 4 `Kpi`: Kuzatuvdagi bozorlar, Bugungi lotlar, Oçiq signallar (carmine), Inspektor körib çiqqan (`ProgressRing`).
- Live pill: a turquoise dot pulses when `last_ok_at` is < 15 min old, amber otherwise. The text reads "Jonli: soat HH:MM" or the last error.
- The market table has a search `Input`, a group `Select` and an "Faqat signallisi" toggle. Rows show title (+ "Sintetik" badge when `synthetic_share > 0`), last price, `Sparkline`, 30-day change, `RiskMeter`, open signals and a "Chakana" badge. A row click navigates to the market.
- "Qayta tekşiriş" `Button` calls `POST /scan`.
- When `live.demo`, a "Simulyatsiya" button opens a Radix dialog (pattern of `LibraryDialogs`): pick a market, members and jump.
- `EmptyState` when there is no data, with the hint `python manage.py radar_seed --synthetic` or `radar_collect`.
- `refetchInterval: 30_000`.

- [ ] **Step 1:** Implement.
- [ ] **Step 2:** Run `npm run build` and `pytest tests/test_ui_alphabet.py -q`. Expected: PASS.
- [ ] **Step 3:** Run `radar_seed --synthetic` then `runserver`. Open `/radar` and check: the KPI numbers match `/api/radar/overview`, the sort is by risk and the lpg scenario is near the top.
- [ ] **Step 4:** Commit `feat(ui): radar overview with live status and market table`.

### Task 16: Market page (Grafiklar, Iş stoli, Hisobot) and seller page

**Files:**
- Create: `frontend/src/pages/MarketPage.tsx`, `frontend/src/pages/SellerPage.tsx`, `frontend/src/components/radar/SignalList.tsx`, `frontend/src/components/radar/MarketReport.tsx`
- Modify: `frontend/src/index.css` (`@media print`: hide `Shell` header, tablist and buttons; white background; charts in ink colours; a page break before the signals table)

**Content (reuse):**
- Header: `PageHero motif="chart"` with the market title, the period and the lead sentence from `overview` numbers. The tablist uses the same markup as AnalysisPage lines 703–726, with keys `charts | desk | report`.
- **Grafiklar:**
  - `TimeChart` of adjusted price per seller. Sellers of the selected signal are emphasized and the bands are signal windows; a band click selects the signal.
  - `TimeChart` of bars for offered vs sold.
  - `TimeChart` of the wholesale index vs the retail regions (only if retail).
  - `SignalList` on the right: rows with `SeverityBadge`, `kind_label`, window, explanation, and confirm / reject / undo using the review flow of `AnalysisPage` (`T`/`R` keys, next pending).
- **Iş stoli:** `<Desk tone="teal" storageKey={"ziyrak.desk.market." + code} rootId="market" ringLabels={["Qonun moddalari","Signallar","Sotuvçilar"]} legend={...} .../>`, wired like `CompanyPage`:
  - `onDecide` → review;
  - `onCutEdge` → `setLawRefs` without that article;
  - `onConnectNodes` signal + law-article card → add that article directly (law cards are already article-level, so no `ArticlePicker` is needed); any other pair stays the inspector's own string;
  - `onOpenNode` seller → `/radar/sotuvchi/:id`, signal → switch to Grafiklar with it selected;
  - `defaultCollapsed` = laws with > 8 signals.
- **Hisobot** (`MarketReport`):
  - title block;
  - summary (LLM or template);
  - KPI strip;
  - the three charts at print size;
  - a signals table with `Stamp`;
  - sellers and affiliation pairs;
  - `LawCitation` for every cited article;
  - buttons "DOCX" (memo URL) and "Çop etiş / PDF" (`window.print()`).
- **SellerPage:** `PageHero scene="tower"` plus `Desk` with `sellerGraph`. Above the desk, a small `TimeChart` of this seller's price in each market vs the market index.

- [ ] **Step 1:** Implement MarketPage with the three views and SellerPage.
- [ ] **Step 2:** Run `npm test`, `npm run build` and `pytest tests/test_ui_alphabet.py -q`. Expected: PASS.
- [ ] **Step 3:** Manual check on the seeded world:
  - lpg desk shows laws → signals → sellers;
  - confirming a signal turns its string green and shows the `Stamp` in Hisobot;
  - cutting a signal→law string removes the article (reload keeps it);
  - Hisobot print preview fits A4 portrait;
  - DOCX downloads and opens.
- [ ] **Step 4:** Commit `feat(ui): market charts, inspector desk and printable report; seller desk`.

### Task 17: Statistics, landing, docs and final verification

**Files:**
- Modify: `frontend/src/pages/StatsPage.tsx` (section "Bozor radari": `BarList` by kind and by market, `SeverityBar` and `Decisions` fed from `/api/radar/stats`, benchmark dumbbells reusing `Benchmark` with radar metrics)
- Modify: `frontend/src/pages/LandingPage.tsx` (one section + CTA "Radarni oçiş"; existing layout kept)
- Modify: `README.md` (Radar section: data layers, commands, demo flag, honest limits), `docs/radar-taklif.md` (fix the encoding remark: UZEX serves HTML entities, nothing is broken), `.env.example`

- [ ] **Step 1:** Implement.
- [ ] **Step 2:** Run the full verification:
  - `pytest -q`: all pass;
  - `cd frontend && npm test && npm run build`: pass;
  - `python scripts/radar_bench.py`: the md is regenerated.
- [ ] **Step 3:** Privacy scan before the final commit:
  - `git diff main --stat`, then grep the diff for local paths (`C:\\Users`), e-mails, tokens and real person names;
  - check the fixtures hold only `Namuna` sellers and a masked `YaTT`;
  - report the findings to the user.
- [ ] **Step 4:** Commit `docs(radar): statistics, landing section and README`.
