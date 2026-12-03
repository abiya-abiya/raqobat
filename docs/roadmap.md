# Scalability and public-sector deployment roadmap

## 0. Market radar: from synthetic to real (first)

- Dated seller-level lot history from UZEX or the Committee (public pages keep only today's lots and about a week of deals). With it, replay a known case, such as propane from November 2025 to January 2026, and measure the screens and the articles they name on real ground truth.
- The registry of groups of persons (common founders, directors, addresses) from the state registry, so article 10 groups and article 13 shares are computed on economic units, not single sellers.
- Shares of the whole market (exchange plus direct contracts) and revenue for the article 13 floor; cost data for article 11.
- Recalibrate the replay accuracy figures on confirmed real cases, and strengthen the weakest event ("volume fell, price rose", 11–17% in testing).
- Inspector accounts on the replay history and the cases, with an audit trail of every decision.

## Options (not built yet)

Two features kept as options; each can be added without changing the screens.

- **Telegram alerts.** When a replay alert or a new strong signal appears, a bot sends the inspector the market, the sellers, the articles with reasons, the estimated harm and a link to the market page and the memo. The bot token lives only in `.env`; the chat list is set by an administrator. In the demo, "Simulyatsiya" triggers a message on a phone.
- **Inspector assistant.** The inspector asks in Uzbek ("which markets saw prices rise together last month?") and an LLM answers by calling the radar API as tools (overview, market, signals, cartels, cases), citing the lots and signals it used. It never decides; every answer links to the facts. Risk for a live demo: a slow or busy LLM, so recorded answers are replayed offline.

## 1. Pilot inside the Competition Committee (months 0–3)

- Run Market Pulse as an internal service for one inspector team, on Committee infrastructure.
- Load the offers of the platforms recognised as dominant under the 2024 digital-platform criteria into the watchlist; the daily watcher stores every new edition and flags changes published less than 15 days before they take effect.
- The team lawyer confirms the draft benchmark labels (`data/gold/`), and the benchmark is rerun on the confirmed set.
- Measure time per review against the current manual process (March 2026: 45 shortcomings found in marketplace offers by hand).

## 2. Integration with Fair Tech (months 3–6)

- Market Pulse is a module, not a replacement: Fair Tech calls the REST API documented at `/api/schema/` (OpenAPI 3).
- Single sign-on and inspector roles come from Fair Tech; every decision (confirm / reject, note, time) is stored for audit.
- Directive drafts are exported to the Committee's document flow as DOCX, then as structured data.

## 3. Scale (months 6–12)

- PostgreSQL (already supported: set `POSTGRES_*` in `.env`) with pgvector; law articles and clauses get dense embeddings (bge-m3) for retrieval next to BM25.
- Analysis jobs move to a queue (Celery or RQ) so many documents are processed in parallel; the Claude Message Batches API halves the cost of large overnight runs.
- Watch every dominant platform and the largest sellers' public terms, not only marketplaces: banks (BNPL), telecom, ride-hailing, delivery.

## 4. More document types (profiles)

Each new document type is a profile: a taxonomy subset, the laws that apply and prompt hints. Planned profiles:

- tender technical specifications (state procurement portal),
- draft normative acts (regulation.gov.uz), checked for competition restrictions,
- construction, car sale and education contracts attached to citizen complaints,
- dealer and distributor agreements obtained under competition law art. 32.

## 5. Inputs

- OCR (Tesseract, Uzbek and Russian) for scanned complaints and contracts.
- Dark-pattern scanner for checkout pages: pre-ticked consent boxes, hidden fees, hard-to-find cancellation.

## 6. Data sovereignty

- Personal data in documents is not needed for analysis; a redaction step removes it before any text leaves the Committee network.
- For fully on-premises operation, the LLM layer (`ziyrak/llm.py`) has one interface; an on-premises model can replace Claude without changing the pipeline, the API or the UI. Quality is compared on the same benchmark before a switch.
