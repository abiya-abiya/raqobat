# Tergov stoli (inspector's workbench): design

Date: 2026-12-02. Status: approved in conversation ("plan asosida boshlang").

## Intent

The radar finds signals; an inspector then has to work a case: look at the market's structure, follow a seller into
other markets, connect facts, note doubts, and come back the next day to the same board. Today the radar has only a
read-only "Aloqalar xaritasi" built from signals, which is empty on real data (one trading day, no signals). The
workbench is the place where the investigation itself lives, in the way real investigators work (i2 Analyst's
Notebook, Palantir Gotham, Linkurious, Maltego): start from one object, expand step by step, every link backed by a
source, the case saved and resumed.

Who: a Competition Committee inspector. Also the hackathon demo, on real UZEX data.

## Goals

- A case ("ish") is a saved board with a title, a status (open, in review, closed) and the inspector's notes.
- A case starts from one object: a market, a seller or a signal ("Tergov boşlaş" on their pages).
- Expansion (pivot) on demand from a card: market's sellers, seller's other markets, seller's signals, market's
  signals, signal's sellers, signal's articles, seller's affiliates. Each choice shows how many results it adds.
- Facts computed from real data, from the first trading day: each seller's share of offered volume, the market's
  concentration (HHI), a seller with a share of 40% or more flagged as a sign of dominant position under article 13
  of the Competition law (threshold read from the law base: "bozordagi ulushi 40 foizni va undan ortiqni"), the
  seller's price against the market index, how many markets a seller is in.
- Every fact on the right panel carries its source: lot numbers, trading day, warehouse; signals carry their window.
- Detective board: drag cards, pin them, draw a red string between two cards with a short label (presets and free
  text), sticky notes. Board state autosaves.
- Ctrl+K palette: find a market, seller or article and put it on the board; run board commands.
- Three panes: evidence list (left), board (center), inspector card (right). Keyboard-friendly; minimap and
  "fit" against getting lost on the canvas.

## Non-goals (this phase)

- Timeline under the board, report generated from a case, activity log: phase 2.
- Several inspectors, assignment, comments, permissions.
- Map of regions.
- LLM prose. Facts are computed, text is templated.

## Anti-goals

- A board that opens with everything on it ("snowstorm").
- A fact without a source, or wording that states a violation as proven. Flags are "belgi", a reason to look.
- A canvas that needs a manual to use: every action has a visible control; shortcuts are extras.

## Constraints

- Django 5 + DRF backend (app `radar`), SQLite; React 19 + @xyflow/react + Tailwind 4 frontend. No new
  dependencies unless a step needs one.
- Uzbek UI in the 2026 alphabet (test `tests/test_ui_alphabet.py`); code comments and commits in English.
- No personal data in code, fixtures or commits; real seller names come only from the live database.
- Laptop limits: no heavy builds in parallel.

## Approaches considered

1. **Extend the existing radial Desk** (`components/desk/Desk.tsx`). It is built around rings computed from a fixed
   graph (law → signal → seller) with layouts recomputed on change. A free board that grows by expansion fights that
   model. Rejected.
2. **A new board on React Flow with free positions, reusing the desk's look** (chosen). Cards keep the positions the
   inspector gives them; an expansion places new cards in an arc beside the source card. Visual language (night
   canvas, paper cards, strings) is shared with the desk so the product stays one family.
3. **A third-party graph SDK** (KeyLines, ReGraph, Cytoscape). Licences or a new heavy dependency for features we
   need little of. Rejected.

Storage: the board is one JSON document on the case (entities by reference, positions, strings, notes). Facts are not
stored; they are computed when a card is opened, so they follow new data. Rejected alternative: tables per board
item. More migrations and queries for no gain at this size.

## Design

### Backend (app `radar`)

- Model `Case`: `title`, `status` (`open` | `review` | `closed`), `board` (JSON), `created_at`, `updated_at`,
  `synthetic` (true when it was opened on synthetic or simulated data). Board JSON:
  `{nodes: [{id, kind, ref, x, y, pinned}], strings: [{id, a, b, label}], notes: [{id, text, x, y}]}` where `kind` is
  `market | seller | signal | law` and `id` is `"{kind}:{ref}"`.
- `GET/POST /api/radar/cases`, `GET/PATCH/DELETE /api/radar/cases/{id}`. POST takes `{kind, ref}` of the first
  object and makes the title from it.
- `GET /api/radar/entities/{kind}/{ref}`: title, subtitle, facts (`[{label, value, tone, source}]`), flags
  (`[{label, law_ref}]`), and the available expansions with counts (`[{rel, label, count}]`).
- `GET /api/radar/entities/{kind}/{ref}/expand/{rel}`: the related entities (`[{kind, ref, title}]`) and the edges
  between the source and them (`[{a, b, label, kind}]`), capped at 25 with the total.
- `GET /api/radar/search?q=`: markets, sellers and articles matching the text, 8 of each.
- Market structure (`backend/radar/structure.py`): shares of offered volume over the last 30 trading days, HHI on
  shares in percent (0–10 000), dominance flag at share ≥ 0.40 citing `competition:13`, seller price against the
  market index on the last day it offered.

### Frontend

- Navigation gains "Tergov" (`/tergov`: list of cases; `/tergov/{id}`: the workbench).
- "Tergov boşlaş" on the market page header, on the selected signal in the signal list and on the seller page.
- Workbench: header (title editable, status select, Ctrl+K hint, back), left evidence list (board items grouped by
  kind, notes; click focuses the card), center board, right inspector card for the selected card (facts with
  sources, flags, expansion menu with counts, pin, remove from board, open its radar page).
- Board: React Flow, free positions, cards in the desk's style (market, seller, signal, article, note), red strings
  with labels (drag from a card's handle to another card, then pick a label: "bir manzil", "bir guruh",
  "narxni birga kötardi", "bir ombor", or free text), minimap, fit, zoom. Autosave 800 ms after the last change.
- Ctrl+K palette: search results (add to board), and commands (new note, fit view, expand selected).

## Left to the builder

Card visuals within the desk's family; placement arc radius; debounce detail; exact copy of empty states.

## Review focus

- A case opened on a market with one trading day must still show shares, HHI and flags.
- Expanding twice must not duplicate cards or strings.
- Deleting an entity from the database (simulation cleared) must not break a saved board: the card shows "topilmadi".
- Autosave must not overwrite a newer board from another tab (version check on PATCH).
- Ctrl+K must not fire while typing in the title or a note.
