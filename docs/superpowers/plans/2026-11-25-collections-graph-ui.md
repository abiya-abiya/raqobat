# Collections, Legal Sources and Investigation-Board UI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the inspector check any document against a saved, reusable collection of legal sources (built-in laws, lex.uz links, uploaded files), and present the whole app as an investigation board (nodes and "red strings") instead of plain lists.

**Architecture:** Legal sources and their articles move from JSONL files into the database (`LegalSource`, `SourceArticle`); a `Collection` is a named set of sources, and every `Document` belongs to one collection. Analysis retrieves law articles only from the document's collection. The React app gains a Collections page and graph views built on React Flow (`@xyflow/react` 13), with page-specific header backgrounds, a new logo, and a new pitch visual in the landing hero.

**Tech Stack:** Django 5 + DRF, the framework-free `ziyrak` core, React 19 + Vite + Tailwind 4, Motion, `@xyflow/react` 13.

**Spec:** the user's request of 2026-11-25 (chat): "har bir yangi tekşirilmoqçi bölgan hujjat uçun alohida kolleksiya bölsin, u hujjat aynan şu kolleksiyadagi hujjatlar asosida tekşirilsin, kolleksiyalarni saqlaş mumkin bölsin … keyingi işlatişda tayyor kolleksiyani tanlagan holda işlayversin … graph nodelari kabi visual yondaşuv qiling, xuddi detektiv yoki inspektorlarnikidek … landingning 1-page backgroundi yoqdi, unga tegmang, boşqa pagelarga ham titlega mos backgroundlar … landing pageda öngdagi narsani örniga pitchda çiroyli körinadigan, hakamlarga yoqadigan meaningful nimadir qöying, logoni ham ustida işlang." Earlier agreed scope: a "Qonunlar" section (lex.uz link or PDF/DOCX upload, automatic split into articles), choosing the laws per document, and a "Boşqa qoidabuziliş" category outside the 12 codes. Base plan: `docs/superpowers/plans/2026-11-24-ziyrak-ai.md`.

**Execution:** the user asked to plan and implement without waiting ("tayyor bölgandan keyin men köraman"), inline in this session.

## Research summary

- Investigation boards (Redstring, Novite, CaseWave, ThreatQ Evidence Board, ServiceNow Investigation Canvas): cards as nodes, red strings as edges, a slight card tilt for the board feel, infinite pan and zoom, a "home node" that centres the view, and a detail panel beside the board.
- Link-analysis tools (Linkurious, Maltego, Palantir Gotham): automatic layouts, distinct node types, grouping and filtering, search; graph and text views of the same objects side by side.
- Evidence-grounded legal review (ContraVis, GRAPH-GRPO-LEX): clauses as nodes; the reviewer triages on the graph, then verifies against the source text, so every node must open its clause or article text.
- React Flow practice: `nodeTypes`/`edgeTypes` defined outside components, memoised custom nodes, typed node data, `nodrag` on buttons inside nodes, custom edges with `EdgeLabelRenderer`.

## Design decisions

- **Board language.** Nodes are index cards (document, clause, law article, collection, source) with a pin dot; violation edges are carmine "red strings" (curved, animated dash on hover/selection); support edges are thin cobalt lines. Cards tilt ±1.5° by a stable hash of their id. Board background: night or porcelain with a dot grid.
- **Graph views:** Collections (collection hub, its sources, the documents checked with it), Analysis board (document → flagged clauses → cited articles; detail panel on the right; the reader stays one click away), Documents map (collections → documents, sized by findings), Changes (edition chain with the 15-day check on each link).
- **Page header backgrounds:** every app page gets a night header band in the landing's family (night + aurora) with its own motif: Hujjatlar = stacked paper lines, Kolleksiyalar = constellation of nodes, Tahlil = lens rings and a scan grid, Özgarişlar = timeline ticks, Körsatma = seal rosette, Statistika = chart grid. The landing hero background stays exactly as it is.
- **Landing hero right side:** "Qonuniy iz" (legal trace), a live graph that tells the pitch in one picture: an offer splits into clauses, a clause is tied by a red string to the article it breaks, the inspector's stamp lands, and a directive node lights up. The stamp and the "45 → minutes" message carry the value for the judges.
- **Logo:** an eight-point Samarkand star (khatam) whose eight vertices are graph nodes joined by thin lines, a white Z inside, and a saffron brush stroke under the Z: tilework heritage + the board + the reviewer's marker.

## Global Constraints

- Privacy rules of `CLAUDE.md` apply unchanged (no personal data, team identity in commits, no push).
- All visible Uzbek text uses the 2026 alphabet; `tests/test_ui_alphabet.py` must pass.
- The 12 taxonomy codes stay; one new code is added: `X_other_violation` (label "Boşqa qoidabuziliş"), allowed in every profile, used only when a clause contradicts a provided article and fits no other code.
- Analysis uses only the articles of the document's collection; a document without a collection uses the default collection.
- Tests never call the paid API.
- The landing hero background (night + aurora + girih) is not changed.

## Review Focus

1. An uploaded law file with no "N-modda"/"Статья N" headings: it still yields articles (numbered headings, else paragraph chunks), never zero; an empty file gives 422. Test: `test_split_law_text_without_headings_uses_chunks`.
2. A collection with no sources: analysis does not crash; the analyze endpoint answers 422 "Kolleksiyada huquqiy manba yöq". Test: `test_analyze_rejects_empty_collection`.
3. The same lex.uz URL imported twice: the existing source is returned, no duplicate. Test: `test_create_source_from_same_url_returns_existing`.
4. A collection changed after an analysis: the next analysis uses the new set (retriever cache keyed by collection id and update time). Test: `test_retriever_cache_follows_collection_changes`.
5. Deleting a source that collections use: allowed for uploaded sources (collections lose it), refused (409) for built-in ones; existing findings still render their law refs with the code as fallback label. Test: `test_delete_builtin_source_is_refused`.

---

### Task 1: Law text splitting and lex.uz parsing in the core

**Files:** create `ziyrak/laws/split.py`, `ziyrak/laws/lexuz.py`, `tests/test_law_split.py`, `tests/fixtures/lex_mini.html`; modify `scripts/build_law_corpus.py` to import the parser from `ziyrak.laws.lexuz`.

**Interfaces, produced:**
- `split_law_text(text: str, code: str, source: str = "", act: str = "") -> list[LawArticle]`: headings `^\s*(\d+)(?:-(\d+))?-modda\.?\s*(.*)$`, `^\s*Статья\s+(\d+)(?:-(\d+))?\.?\s*(.*)$`, `^\s*(\d+)\.\s+(.+)$`; fallback chunks of at most 1500 characters numbered "1", "2", …; ids `f"{code}:{article}"`.
- `parse_lex_page(html: str, code: str, source: str) -> tuple[str, list[LawArticle]]` (act title, articles); `fetch_lex(url: str) -> str` (Latin page for a `/docs/-ID` link).
- `slugify_code(title: str) -> str`: lowercase ASCII, 2026 letters mapped (ö→o, ğ→g, ş→sh, ç→ch), max 24 characters.

- [ ] Tests: `test_split_law_text_modda_headings` (two articles "1", "2-1", titles kept), `test_split_law_text_statya_headings`, `test_split_law_text_without_headings_uses_chunks` (3600 chars → 3 chunks ≤ 1500), `test_parse_lex_page_fixture` (fixture with two CLAUSE_DEFAULT articles → ids `x:1`, `x:2`), `test_slugify_code`.
- [ ] Run: FAIL. Implement. Run: PASS. `python scripts/build_law_corpus.py` output unchanged (49/33/33/53/37 articles).
- [ ] Commit: `feat: law text splitter and lex.uz parser in the core`.

### Task 2: Legal sources, collections and analysis by collection

**Files:** modify `backend/core/models.py`, new migration, create `backend/core/library.py`, modify `backend/core/services.py`, `ziyrak/models.py` (`X_other_violation`), `ziyrak/profiles/*.yaml`, `ziyrak/profiles/__init__.py`, `ziyrak/llm.py` (rule text), tests `tests/test_library.py`.

**Interfaces, produced:**
- Models: `LegalSource(code: slug unique, title, act, url null, kind: builtin|lexuz|file|text, created_at)`, `SourceArticle(source FK, article, title, text, position)`, `Collection(name, description, color, created_at, updated_at, sources M2M LegalSource)`, `Document.collection FK null`.
- `library.import_builtin_sources(laws_dir: Path) -> int`, `library.default_collection() -> Collection`, `library.create_source(title: str, *, url: str|None=None, path: Path|None=None, text: str|None=None, code: str|None=None) -> tuple[LegalSource, bool]`, `library.collection_articles(collection_id: int) -> list[LawArticle]`, `library.article(law_id: str) -> LawArticle|None`.
- `services.get_retriever(collection_id: int) -> Retriever` cached by `(collection_id, updated_at)`; `services.run_analysis(version_id, profile_name, collection_id)`; `start_analysis` likewise.

- [ ] Tests: `test_import_builtin_sources_loads_jsonl`, `test_create_source_from_text_splits_articles`, `test_create_source_from_same_url_returns_existing`, `test_collection_articles_only_from_its_sources`, `test_retriever_cache_follows_collection_changes`, `test_profiles_include_other_violation`.
- [ ] Run: FAIL. Implement. Run full suite: PASS.
- [ ] Commit: `feat: legal sources and collections; analysis uses the document's collection`.

### Task 3: API for sources and collections

**Files:** modify `backend/core/views.py`, `backend/core/urls.py`, `tests/test_api.py`, `tests/test_collections_api.py`.

| Method | Path | Body | Returns |
|---|---|---|---|
| GET | `/api/sources` | | list `{id, code, title, act, kind, url, n_articles, n_collections}` |
| POST | `/api/sources` | form: `title`, one of `url`/`file`/`text`, `code?` | source, 201 (200 if it existed) |
| GET/DELETE | `/api/sources/{id}` | | source with `articles` / 204, 409 for built-in |
| GET/POST | `/api/collections` | `{name, description?, color?, source_ids}` | list with counts / collection |
| GET/PATCH/DELETE | `/api/collections/{id}` | same fields | detail with `sources`, `documents` |
| POST | `/api/documents` | adds `collection` (id, optional) | unchanged |
| POST | `/api/versions/{id}/analyze` | | 422 when the collection has no sources |

- [ ] Tests: `test_sources_create_from_text_and_list`, `test_delete_builtin_source_is_refused`, `test_collections_crud`, `test_document_uses_selected_collection`, `test_analyze_rejects_empty_collection`, `test_law_article_endpoint_reads_database`.
- [ ] Run: FAIL. Implement. Run: PASS. Commit: `feat: API for legal sources and collections`.

### Task 4: Seed and demo collections

**Files:** modify `backend/core/management/commands/seed_demo.py`, `tests/test_seed.py`.

- [ ] Seed imports built-in sources and creates "Asosiy töplam" (all five laws), "Marketpleys va raqobat" (competition, ecommerce, consumer), "Şaxsiy maʼlumotlar" (personal_data, consumer); each demo document gets the collection matching its profile.
- [ ] Test `test_seed_demo_creates_collections`. Commit: `feat: demo collections in the seed`.

### Task 5: Visual foundation: logo, page heroes, board primitives

**Files:** create `frontend/src/components/Logo.tsx`, `frontend/src/components/PageHero.tsx`, `frontend/src/components/board/{nodes.tsx,edges.tsx,Board.tsx,layout.ts}`, `frontend/src/components/board/layout.test.ts`; modify `Shell.tsx` (logo, new "Kolleksiyalar" item), `index.css` (board styles), `public/seal.svg`.

**Interfaces, produced:** `<Logo size?>`, `<PageHero title lead actions motif: "papers"|"constellation"|"lens"|"timeline"|"seal"|"chart">`, `radialLayout(center, items, r)`, `columnLayout(columns: string[][], gapX, gapY)`, `tilt(id): number` in `layout.ts` (unit-tested), node types `doc | clause | law | collection | source | edition`, edge type `string` (red string / support).

- [ ] Tests (vitest): `radialLayout` places n items on the circle, `columnLayout` x by column and y centred, `tilt` stable and within ±1.5.
- [ ] Commit with Task 6.

### Task 6: Collections page and collection-aware document dialog

**Files:** create `frontend/src/pages/CollectionsPage.tsx`, `frontend/src/components/CollectionDialog.tsx`, `frontend/src/components/SourceDialog.tsx`; modify `api.ts`, `types.ts`, `main.tsx`, `AddDocumentDialog.tsx`.

- [ ] Collections page: rail of saved collections; selected collection as a board (hub, sources radially, documents on the right); actions: new collection, edit sources, add source (lex.uz link / file / pasted text), delete.
- [ ] Document dialog: collection select (default first) and "Yangi kolleksiya" that opens the collection dialog and selects the result.
- [ ] Commit: `feat: collections page, source upload and collection choice`.

### Task 7: Graph views across the app

**Files:** modify `AnalysisPage.tsx` (board view default, reader toggle), `DocumentsPage.tsx` (map view default, list toggle), `ChangesPage.tsx` (edition chain), `DirectivePage.tsx`, `StatsPage.tsx` (page heroes).

- [ ] Analysis board: document card → flagged clause cards (severity colour) → law article cards; red strings labelled with the category; selecting a node opens the finding panel with confirm/reject; fair clauses summarised in one node.
- [ ] Commit: `feat: investigation-board views`.

### Task 8: Landing pitch visual and final checks

**Files:** create `frontend/src/components/landing/LegalTrace.tsx`; modify `LandingPage.tsx` (hero right side, logo), `README.md` (collections), `docs/superpowers/plans/…` ledger.

- [ ] LegalTrace loop: offer node → four clause pins → red string to "18-modda" → stamp → directive node; reduced motion shows the final frame.
- [ ] Playwright walk of landing (1440, 390) and every app page; console clean; `pytest -q`, `npm test`, alphabet test green.
- [ ] Commit: `feat: legal-trace hero visual and new logo`.
