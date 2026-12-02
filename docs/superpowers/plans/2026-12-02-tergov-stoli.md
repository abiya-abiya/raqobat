# Tergov stoli (inspector's workbench) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A saved, expandable investigation board for a Competition Committee inspector, built on live UZEX radar data.

**Architecture:** Backend app `radar` gains a `Case` model (board as JSON), a market-structure module (shares, HHI, dominance at 40%), and entity / expand / search endpoints. Frontend gains `/tergov` (case list) and `/tergov/:id` (three-pane workbench): evidence list, a free-position React Flow board with red strings and notes, and an inspector card with facts, sources and expansions; Ctrl+K palette.

**Tech Stack:** Django 5 + DRF, pytest; React 19, @xyflow/react 13, Tailwind 4, react-query 5, Radix Dialog/Popover, vitest.

**Spec:** `docs/superpowers/specs/2026-12-02-tergov-stoli-design.md`

## Global Constraints

- Uzbek UI text in the 2026 alphabet (Ö Ğ Ş Ç, ʼ); `tests/test_ui_alphabet.py` must pass. Code comments and commits in English.
- Facts are "belgi" (signs), never a stated violation. Dominance flag: share of offered volume ≥ 0.40, cites `competition:13`.
- No new npm or pip dependencies.
- No personal data in code, fixtures, tests or commits; test sellers are "Namuna …" names.
- Commits as abdulloh via `GIT_AUTHOR_*`/`GIT_COMMITTER_*` env vars (`abdulloh <abdulloh@ziyrak-ai.invalid>`), no AI co-author line, no git config change.
- Board JSON shape: `{nodes: [{id, kind, ref, x, y, pinned}], strings: [{id, a, b, label}], notes: [{id, text, x, y}]}`; node `id` = `"{kind}:{ref}"`; `kind` ∈ `market | seller | signal | law`.

## Review Focus

1. A market with one trading day: entity facts still give shares, HHI and the dominance flag (Task 2 test).
2. Expanding the same relation twice adds no duplicate cards or strings (Task 6 test).
3. A board referencing a deleted entity (simulation cleared) loads; the card shows "topilmadi" (Task 3 test: entity 404 handled; Task 8 renders it).
4. A stale autosave (older `version`) gets 409 and the client reloads instead of overwriting (Task 1 test, Task 8 handling).
5. Ctrl+K and Delete do nothing while focus is in an input, textarea or contenteditable (Task 10 test on the key guard).

---

### Task 1: Case model and CRUD API

**Files:**
- Modify: `backend/radar/models.py` (add `Case`), `backend/radar/urls.py`
- Create: `backend/radar/migrations/0002_case.py` (via `makemigrations`), `backend/radar/cases.py` (views)
- Test: `tests/test_radar_cases.py`

**Interfaces:**
- Produces: `Case(title: str, status: "open"|"review"|"closed", board: dict, version: int, synthetic: bool, created_at, updated_at)`; JSON `{id, title, status, board, version, synthetic, created_at, updated_at, size}` where `size` = number of board nodes.
- `GET /api/radar/cases` → list, newest `updated_at` first. `POST /api/radar/cases {kind, ref}` → 201 case whose board has that one node at (0,0) and title from the entity ("Benzin AI-92 bozori", seller name, "Signal: Parallel narx · Benzin AI-92", "13-modda"). Unknown entity → 404.
- `GET/PATCH/DELETE /api/radar/cases/{id}`. PATCH body may carry `title`, `status`, `board`, and must carry `version`; mismatch → 409 `{version: current}`; success increments `version`.

- [ ] **Step 1: Write failing tests** in `tests/test_radar_cases.py` with a fixture market `lpg` and seller "Namuna Savdo MÇJ 1" (reuse the `_lot` helper style from `tests/test_radar_store.py`):
  - `test_create_case_from_market_seeds_one_node`: POST `{kind:"market", ref:"lpg"}` → 201, `board.nodes == [{"id":"market:lpg","kind":"market","ref":"lpg","x":0,"y":0,"pinned":False}]`, `status=="open"`, `version==1`.
  - `test_create_case_unknown_entity_404`.
  - `test_patch_board_bumps_version` and `test_patch_with_stale_version_409` (second PATCH with `version:1` after the first → 409, body `{"version": 2}`).
  - `test_list_newest_first` and `test_delete`.
- [ ] **Step 2:** `pytest tests/test_radar_cases.py -q` → FAIL.
- [ ] **Step 3:** Implement the model (status choices, `board = JSONField(default=dict)`, `version = PositiveIntegerField(default=1)`), migration, views in `cases.py` (plain `APIView`s like `views.py`), URLs `cases` and `cases/<int:case_id>`. Title of an entity comes from Task 3's `entity_title(kind, ref)`; until Task 3 exists put that helper in `cases.py` and move it in Task 3.
- [ ] **Step 4:** tests PASS; `pytest -q` all green.
- [ ] **Step 5:** Commit `feat(radar): investigation cases with a versioned board`.

### Task 2: Market structure

**Files:**
- Create: `backend/radar/structure.py`
- Test: `tests/test_radar_structure.py`

**Interfaces:**
- Produces: `market_structure(market: Market, days: int = 30) -> dict` with `{days: [date], index: float|None, hhi: int, level: "low"|"medium"|"high", sellers: [{id, name, share, price, vs_index, lots: [{lot_id, day, warehouse, unit_price, offered}]}], dominant: [seller_id]}`. Shares from summed `offered` of non-simulated-or-simulated real rows over the last `days` trading days of that market (same filter the market page uses); `price` = the seller's volume-weighted unit price on its last day; `index` = volume-weighted price of the last day; `hhi = round(sum((share*100)**2))`; level: `< 1500` low, `< 2500` medium, else high (US DOJ/FTC bands); `dominant` = shares ≥ `DOMINANCE_SHARE = 0.40`. `lots` newest first, at most 5.

- [ ] **Step 1: Failing tests:**
  - `test_one_day_market_has_shares_hhi_and_flag`: two sellers on one day offering 90 and 10 tonnes → shares 0.9/0.1, `hhi == 8200`, `level == "high"`, `dominant == [id_of_first]`.
  - `test_share_below_threshold_not_dominant`: three sellers 39/31/30 → `dominant == []`.
  - `test_vs_index`: seller price 110 with index 100 → `vs_index == pytest.approx(0.10)`.
  - `test_lots_are_sources`: each seller row carries its lot ids, newest first, max 5.
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(radar): market structure: shares, HHI, dominance at 40%`.

### Task 3: Entity facts endpoint

**Files:**
- Create: `backend/radar/entities.py`
- Modify: `backend/radar/urls.py`, `backend/radar/cases.py` (use `entity_title`)
- Test: `tests/test_radar_entities.py`

**Interfaces:**
- Consumes: `market_structure` (Task 2), `signal_json` (`views.py`), `core.library.article`.
- Produces: `entity_title(kind, ref) -> str | None`; `GET /api/radar/entities/{kind}/{ref}` → `{kind, ref, title, subtitle, synthetic, facts: [{label, value, tone: "plain"|"red"|"green", source: str|None}], flags: [{label, law_ref}], expand: [{rel, label, count}], link: str|None}` (`link` = the radar page). 404 for an unknown entity.
- Facts by kind:
  - market: sellers count, index price, HHI with level, top seller and share (source: "UZEX lotlari, {first}–{last}"); flags: each dominant seller "Ustun mavqe belgisi: {name}, ulush {p}%" → `competition:13`; expand: `sellers`, `signals`.
  - seller: share and price in each market it is in (source: lot ids and day), markets count, open signals count; flags: dominance in any market; expand: `markets`, `signals`, `affiliates`.
  - signal: kind label, window, score, decision, explanation; flags: one per `law_refs`; expand: `sellers`, `laws`, `market`.
  - law (`competition:13` style ref): article title and first 280 characters; expand: none.
- Expansion counts are real counts (0 kept in the list so the menu can show it disabled).

- [ ] **Step 1: Failing tests:** facts for a one-day market include an HHI fact and a dominance flag citing `competition:13`; seller facts carry a `source` naming a lot id; signal flags mirror `law_refs`; unknown kind/ref → 404; law entity returns the article title from the law base fixture used by other tests (see `tests/conftest.py`).
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5:** Commit `feat(radar): entity facts with sources and expansions`.

### Task 4: Expand and search endpoints

**Files:**
- Modify: `backend/radar/entities.py`, `backend/radar/urls.py`
- Test: `tests/test_radar_entities.py`

**Interfaces:**
- `GET /api/radar/entities/{kind}/{ref}/expand/{rel}` → `{items: [{kind, ref, title, subtitle}], edges: [{a, b, label}], total: int}`, at most 25 items, ordered by relevance (sellers by share desc, signals by score desc, markets by the seller's share desc). Edge labels: market→seller "ulush {p}%", seller→market same, seller→signal "signalda", signal→law "modda", seller→affiliate the affiliation kind label (`umumiy rahbar`, `umumiy taʼsisçi`, `bir manzil`). Unknown `rel` for the kind → 400.
- `GET /api/radar/search?q=` (q ≥ 2 chars, else empty lists) → `{markets: [...], sellers: [...], laws: [...]}`, items `{kind, ref, title, subtitle}`, 8 each; markets by title/code icontains, sellers by name icontains, laws: competition articles by number or title icontains.

- [ ] **Step 1: Failing tests:** `test_expand_market_sellers_ordered_by_share`, `test_expand_caps_at_25_with_total`, `test_expand_unknown_rel_400`, `test_search_finds_market_seller_and_article`, `test_search_short_query_empty`.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5:** Commit `feat(radar): expand and search for the workbench`.

### Task 5: Frontend client and types

**Files:**
- Modify: `frontend/src/lib/types.ts`, `frontend/src/lib/api.ts`

**Interfaces:**
- Types `EntityKind`, `BoardNode`, `BoardString`, `BoardNote`, `Board`, `Case`, `EntityFact`, `EntityFlag`, `EntityExpand`, `Entity`, `EntityRef {kind, ref, title, subtitle}`, `Expansion {items, edges, total}`, `SearchResult {markets, sellers, laws}` matching Tasks 1–4.
- `urls.radar.{cases, case(id), entity(kind, ref), expand(kind, ref, rel), search(q)}`; `api.radar.{cases, createCase({kind, ref}), getCase(id), patchCase(id, {version, ...}), deleteCase(id), entity(kind, ref), expand(kind, ref, rel), search(q)}`. `patchCase` rejects with an error whose `status` is 409 on conflict (check how `request` in `api.ts` surfaces status; extend it if it does not).

- [ ] **Step 1:** implement; `npx tsc --noEmit` clean.
- [ ] **Step 2:** Commit `feat(ui): workbench API client`.

### Task 6: Board model (pure, tested)

**Files:**
- Create: `frontend/src/components/tergov/board.ts`
- Test: `frontend/src/components/tergov/board.test.ts`

**Interfaces:**
- `nodeId(kind, ref): string`
- `addEntities(board: Board, from: string | null, items: EntityRef[], edges: {a, b, label}[]): Board` — skips items already on the board, places new ones on an arc of radius 320 to the right of `from` (or around the origin), adds strings for edges whose both ends are on the board, never duplicating a string with the same unordered pair and label.
- `addString(board, a, b, label): Board` (no self-loops, no duplicates), `removeNode(board, id): Board` (also its strings), `moveNode(board, id, x, y)`, `togglePin(board, id)`, `addNote(board, text, x, y): Board`, `updateNote`, `removeNote`.
- `arc(center: {x, y}, n: number, radius: number): {x, y}[]` — `n` points spread over at most 150°, facing right.

- [ ] **Step 1: Failing tests:** adding the same expansion twice leaves node and string counts unchanged; new nodes do not land on existing positions (distance > 60 px); removing a node removes its strings; `addString` refuses `a === b`; `arc(…, 1, r)` returns one point at `(x + r, y)`.
- [ ] **Step 2–4:** `npx vitest run src/components/tergov` FAIL → implement → PASS.
- [ ] **Step 5:** Commit `feat(ui): workbench board model`.

### Task 7: Routes, navigation and case list

**Files:**
- Create: `frontend/src/pages/CasesPage.tsx`
- Modify: `frontend/src/main.tsx` (`/tergov`, `/tergov/:id`), `frontend/src/components/Shell.tsx` (NavItem "Tergov" between "Bozor radari" and "Statistika")

**Interfaces:**
- CasesPage: `RadarHeader` "Tergov işlari"; list rows (title, status chip "Oçiq" / "Tekşiruvda" / "Yopilgan", cards on board, updated time), click opens `/tergov/{id}`; empty state explains that a case starts from a market, seller or signal with "Tergov boşlaş", linking to `/radar`.

- [ ] **Step 1:** implement; tsc clean; alphabet test passes.
- [ ] **Step 2:** Commit `feat(ui): case list and Tergov navigation`.

### Task 8: Workbench page and board canvas

**Files:**
- Create: `frontend/src/pages/WorkbenchPage.tsx`, `frontend/src/components/tergov/BoardCanvas.tsx`, `frontend/src/components/tergov/cards.tsx`, `frontend/src/components/tergov/useAutosave.ts`

**Interfaces:**
- Consumes: Task 5 client, Task 6 model.
- `WorkbenchPage`: full-height grid `[260px | 1fr | 360px]` (left and right panes collapse below `lg`), header with editable title (blur saves), status select, "Ctrl+K" hint button, back link to `/tergov`. Holds `board` state and `selected: string | null`.
- `BoardCanvas({board, selected, onSelect, onChange, onConnect})`: React Flow, free positions from the board, node types `entity` (card in the desk's paper style: kicker by kind, title, one or two chips, red left rule when the entity has flags, "topilmadi" state when its entity query 404s) and `note` (yellow sticky, editable text); edge type `string` (red, label pill at the midpoint); minimap, zoom bar, fit button; drag end → `moveNode`; connect → `onConnect(a, b)`; Delete key removes the selected card unless focus is in an input.
- Connecting opens a Radix Popover at the midpoint with presets "bir manzil", "bir guruh", "narxni birga kötardi", "bir ombor" and a text field; choosing adds the string.
- `useAutosave(caseId, board, version)`: PATCH 800 ms after the last change; on 409 refetch the case, replace local state, toast "Iş boşqa oynada özgardi: yangi holat yuklandi".

- [ ] **Step 1:** implement; open a case created via API on a real market; drag, connect with a label, add a note, reload: state persists. Check a board with a node whose entity no longer exists renders "topilmadi".
- [ ] **Step 2:** tsc clean, vitest green, alphabet test passes.
- [ ] **Step 3:** Commit `feat(ui): workbench board with strings, notes and autosave`.

### Task 9: Inspector card and evidence list

**Files:**
- Create: `frontend/src/components/tergov/InspectorCard.tsx`, `frontend/src/components/tergov/EvidenceList.tsx`
- Modify: `frontend/src/pages/WorkbenchPage.tsx`

**Interfaces:**
- `InspectorCard({kind, ref, onExpand(rel), onRemove, onTogglePin, pinned})`: entity query; title, subtitle, flags (red, with the article label and a link-styled button that adds the article card to the board), facts as a definition list with each source in small faint text under the value, expansion buttons "Bozordagi sotuvçilar (7)" etc., disabled at 0; "Radarda oçiş" link when `link` is set; "Taxtadan olib taşlaş"; pin toggle. Nothing selected: short help on how to expand and connect.
- `onExpand` calls the expand API and `addEntities(board, selectedId, items, edges)`; a toast says how many cards were added and "hammasi taxtada" when zero; when `total > items.length` the toast says "{total} tadan {n} tasi qöşildi".
- `EvidenceList`: board nodes grouped by kind with counts, notes and strings counts; click selects and centres the card.

- [ ] **Step 1:** implement; on a real market: expand sellers, select the 89% seller, see the dominance flag with article 13, add the article card.
- [ ] **Step 2:** tsc, vitest, alphabet test.
- [ ] **Step 3:** Commit `feat(ui): inspector card with sources, flags and expansions`.

### Task 10: Ctrl+K palette

**Files:**
- Create: `frontend/src/components/tergov/CommandPalette.tsx`, `frontend/src/components/tergov/keys.ts`
- Test: `frontend/src/components/tergov/keys.test.ts`
- Modify: `frontend/src/pages/WorkbenchPage.tsx`

**Interfaces:**
- `isTyping(target: EventTarget | null): boolean` — true for input, textarea, select, contenteditable.
- Palette (Radix Dialog): input with 200 ms debounced `api.radar.search`; groups "Bozorlar", "Sotuvçilar", "Moddalar"; commands "Yangi izoh", "Hammasini körsat", "Tanlanganni kengaytiriş…" (lists the selected card's expansions); arrow keys move, Enter runs, Esc closes. Choosing an entity adds it next to the selected card (or the centre) and selects it.
- Ctrl+K / Cmd+K opens it unless `isTyping`.

- [ ] **Step 1: Failing test** for `isTyping` (input, textarea, contenteditable div → true; button, body → false). **Step 2:** FAIL → implement → PASS.
- [ ] **Step 3:** implement the palette; check by hand that Ctrl+K inside the title field does not open it.
- [ ] **Step 4:** Commit `feat(ui): Ctrl+K palette for the workbench`.

### Task 11: "Tergov boşlaş" entry points

**Files:**
- Modify: `frontend/src/pages/MarketPage.tsx` (header button), `frontend/src/components/radar/SignalList.tsx` (button on the active signal, prop `onInvestigate(id)`), `frontend/src/pages/SellerPage.tsx` (header action)
- Create: `frontend/src/components/tergov/useStartCase.ts` (`useStartCase(): (kind, ref) => void` creates the case and navigates)

- [ ] **Step 1:** implement; each entry opens a new case with that object on the board.
- [ ] **Step 2:** tsc, vitest, alphabet test.
- [ ] **Step 3:** Commit `feat(ui): start an investigation from a market, signal or seller`.

### Task 12: Verify, document, privacy, commit

- [ ] **Step 1:** `pytest -q`; `cd frontend && npx vitest run && npm run build`; alphabet test.
- [ ] **Step 2:** Screenshots (Playwright via msedge) of `/tergov`, a workbench on a real market after expanding sellers, the palette open; check layout at 1280 and 390 px wide.
- [ ] **Step 3:** README: "Tergov stoli" paragraph under the radar UI section and the new API rows; Uzbek summary line.
- [ ] **Step 4:** Privacy scan of `git diff` for paths, emails, tokens, names; test fixtures only "Namuna …".
- [ ] **Step 5:** Commit `docs(radar): investigation workbench` as abdulloh.
