# Possible cartels and placing cards on the workbench: design

Date: 2026-12-02. Approved in conversation.

## Intent
The inspector should see groups of sellers that may act together, and put any object on the board where they want it.
Detection uses only what the user chose: sellers in the same market and their prices.

## Goals
- A possible cartel: in one market on one trading day, 3 or more sellers whose prices lie within ±0.5% of the lowest
  of them. Repeated days strengthen the group (counted over the last 30 trading days: days on which at least
  two thirds of the members, and at least 3, fall in one such cluster).
- Each group: members with shares and prices, combined share, price spread, days repeated, source lots.
  A sign under article 19 (agreements and concerted actions), worded as a reason to look, with lawful causes named
  (exchange start price, regulated price, common costs).
- A group is an entity on the board (kind `cartel`, ref `{market}~{sorted seller ids}`), tied to its members
  ("bir narx") and market ("bozor"). Market cards expand into their cartels; seller cards show membership.
- Lists: workbench left pane "Kartellar"; case list top section with "Tergov boşlaş" (case opens with the group,
  its members and market on the board).
- Placing cards: left pane tabs Taxtada | Qöşiş | Kartellar. "Qöşiş": search results and own cards (Shaxs,
  Manzil, Hujjat, Fakt) that can be dragged to any spot on the board or clicked to land beside the selected card.
  Own cards hold a title and text, are edited in the right pane, and take strings like any card.

## Non-goals
Warehouse, address or name similarity signals (not chosen). Time-series co-movement is already in the radar screens.

## Approach
Backend module `radar/cartels.py` computes groups from stored lots on request (no new table); the `cartel` kind
plugs into the existing entity/expand machinery. Own cards are board-only nodes (kind `custom`) with no server
entity. Rejected: storing detected groups (stale as data arrives), and a separate cartel page (the inspector works
in the workbench).
