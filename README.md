# Ziyrak AI

AI review of digital-platform offers and contracts against Uzbek law, built for the Competition Committee hackathon (Track 5, AI for Digital Markets).

Ziyrak AI takes a platform's public offer, seller agreement or privacy policy (a URL or a file), splits it into clauses, finds the matching articles in five Uzbek laws, and flags unfair clauses with a category, the violated article, a severity and a short rationale. It tracks new editions of each document and checks the rule that a dominant platform must publish changes at least 15 days before they take effect. The inspector confirms or rejects every finding, and the confirmed ones become a directive draft (DOCX). The system only proposes; the inspector decides.

## How it works

```
URL or file ──> text ──> clauses ──> triage (Claude Haiku) ──> law retrieval (BM25 + anchors)
                                              │                              │
                                              └──> classify (Claude Sonnet) <┘
                                                         │
                         validation: only retrieved articles, only profile categories, exact quote
                                                         │
                       findings ──> inspector review ──> directive draft (DOCX)
versions ──> diff + 15-day notice check
```

- **Core** (`ziyrak/`, framework-free Python): ingestion, segmentation, 1995→2026 alphabet conversion, version diff, document profiles, law corpus and retrieval, LLM layer with response recording and replay, analysis pipeline, directive generator, benchmark.
- **Backend** (`backend/`, Django + Django REST Framework): storage, REST API, OpenAPI schema for the Fair Tech integration, admin, background analysis.
- **Frontend** (`frontend/`, React + Vite + Tailwind): document list, the annotated document reader with findings and review, version diff with the 15-day check, directive preview, statistics. All visible Uzbek text uses the 2026 alphabet.

## Quick start

Requirements: Python 3.11+, Node 20+.

```bash
python -m venv .venv
.venv/Scripts/activate            # Windows; on macOS/Linux: source .venv/bin/activate
pip install -e ".[dev]"
cp .env.example .env              # add ANTHROPIC_API_KEY to use Claude; leave it empty for the free keyword mode

cd frontend && npm install && npm run build && cd ..
cd backend
python manage.py migrate
python manage.py seed_demo --analyze   # loads the demo documents and analyzes them
python manage.py runserver             # open http://127.0.0.1:8000
```

For UI development run `npm run dev` in `frontend/` (http://127.0.0.1:5173, API calls are proxied to Django).

### LLM modes

| Mode | When | Cost |
|---|---|---|
| Keyword mode | no `ANTHROPIC_API_KEY`, or `ZIYRAK_FAKE_LLM=1` | free; profile keywords, used as the benchmark baseline |
| Claude | key set in `.env` | Haiku triages every clause, Sonnet classifies the suspicious ones; a typical offer costs a few cents |
| Gemini | no Claude key, `GEMINI_API_KEY` set | `gemini-3.8-flash`; on any error the backup key `GEMINI_API_KEY_ZAXIRA` is tried, then the lighter fallback model |

`ZIYRAK_LLM` picks the mode: `auto` (Claude, then Gemini, then keyword), `claude`, `gemini` or `keyword`. Models are pinned in `ziyrak/config.py` (`claude-haiku-5-5`, `claude-sonnet-5-5`, `gemini-3.8-flash`). Every Claude answer is saved under `data/runs/`, so repeated analysis of the same text costs nothing and a benchmark run can be replayed offline.

## Collections of legal sources

Every document is checked only against the laws of its **collection**.

- **Legal sources** are laws, regulations or internal rules split into articles. The five built-in laws are imported on first use. New sources come from a lex.uz link, a PDF/DOCX/TXT file or pasted text; the text is split by "N-modda" or "Статья N" headings (numbered headings or 1500-character chunks otherwise).
- **Collections** are saved, named sets of sources ("Kolleksiyalar" page). Choose one when adding a document, or create a new one in the same dialog; the next documents can reuse it.
- Clauses that contradict a provided article but fit none of the 12 categories are reported as "Boşqa qoidabuziliş" (`X_other_violation`).

The app shows its data as an investigation board: documents, clauses and law articles are cards, and a red string ties each unfair clause to the article it breaks (Hujjatlar map, Kolleksiyalar, Tahlil "Taxta" view, Özgarişlar edition chain).

### Backgrounds

Every app page opens with a night band that carries its subject as a small 3D object (three.js): sheets of paper for Hujjatlar, a network of laws for Kolleksiyalar, a lens for Tahlil, a timeline of editions for Özgarişlar, the khatam seal for Körsatma, a bar chart for Statistika and towers for a company. The page body sits on a slow mesh of brand colours with fine grain. The landing page keeps its first screen; its later sections get the mesh, a dot field and corner glows, and the closing section shows the network and the seal over a grid floor. three.js loads only when the page is idle (or, on the landing page, when the reader scrolls near it), draws only while on screen, stays still for readers who prefer reduced motion, and falls back to the drawn motif without WebGL.

Every graph (the desk on Tahlil and company pages, the documents map, collections and editions) sits on a night sky in its page's colours: a slow nebula, two layers of stars that drift slower than the graph when it pans and zooms, a faint girih, a soft light under the pointer, grain and a vignette. The graph's own fine dot grid and saffron registration crosses move one to one with the cards.

### Inspector's desk

The Tahlil "Taxta" view and the company page (`/kompaniya/<name>`) are interactive radial boards:

- **Analysis:** the document is the root, the laws of its collection form the first ring (clean laws included), and the clauses that break each law form the second ring. A clause hangs under the first law it cites; further laws are joined by quiet dashed strings, labelled with the article numbers.
- **Company:** company, then its documents, then the laws each document breaks, then the clauses. Busy laws start folded (`+N`).
- **Decide on the board:** select a card and use its toolbar. Confirmed clauses turn green, rejected ones red; undecided ones keep their severity colour.
- **Link any two cards:** press "Ulaş" on a card and click the other card, or drag from the yellow "+" port on its edge. A clause and a law become a citation (pick the article); any other pair is the inspector's own string on the board.
- **Strings:** click a string or its article label to select it; the hit line is wide at any zoom. A card's "Iplar" list shows its strings, each with select and cut. Cutting a citation drops that law's articles from the finding, with undo in the toast.
- **Rings or tree:** "Halqa" lays the board out in rings around the root. "Daraxt" grows a tree from the root to the right, one column per generation (the yellow arrow turns it downward, one row per generation). "Ildiz" on any card makes it the root of either view; a clause always hangs under its first cited law.
- **Arrange:** drag cards, fold or unfold a law, pin sticky notes, filter by decision. "Asl holga" restores the original layout. Layout, notes and the inspector's strings are kept in the browser per board; decisions and citations are saved on the server.
- **Zoom and full size:** inside the page the wheel scrolls the page and Ctrl + wheel (or a pinch) zooms; on the full-size desk the wheel zooms. Wheel zoom glides softly around the pointer, about 20% per notch, and quick notches add up. The zoom bar has −, the scale (click: show all), + and the full-size toggle; keys: `+`, `-`, `0`, `F`, `Esc`. Zoomed out, cards switch to big-type faces.

## Market radar (Bozor radari)

The radar watches the whole commodity exchange (UZEX), not a fixed list of goods, and flags signs of collusion and dominance for the inspector. Every product belongs to a market: named markets come from `ziyrak/market/goods.yaml`, and an unknown product becomes an automatic market of its own.

**Data layers**

| Layer | Source | Notes |
|---|---|---|
| Lots | UZEX spot table (`/Trade/NewSpotTable`) | the seller's starting price and offered volume; only live lots are published, so history starts the day collection starts |
| Deals | UZEX deal list (`/Trade/List`) | price and quantity per deal; UZEX does not show the seller, so sold volume and the deal price are market-level series |
| Retail | fiscal receipts (CSV import) | synthetic in the demo; `radar_import_retail --real` for a real export |
| USD rate | cbu.uz daily JSON | prices are cleaned of the exchange-rate effect before any screen runs |
| Affiliations | registry pairs (common director, founder, address) | joins sellers into one group of persons (article 10) |

The collector is polite: one request per page, a fixed allow-list of pages that robots.txt permits, a 5-minute minimum interval with back-off, and every raw page archived under `data/radar/raw/`.

**Screens** (`ziyrak/market/screens.py`):

| Signal | What it sees |
|---|---|
| Parallel narx | at least 3 sellers raise prices by 5% or more in the same window, and they are 70% of active sellers or hold 65% of offered volume |
| Narx qotişi | prices converge and stop moving while the index rises |
| Hajmni uşlab qoliş | offered volume drops, nearly all of it still sells, the price rises |
| Ustun mavqe narxi | a seller with 40% or more of offered volume (the article 13 threshold) raises its price by 10% or more |
| Çakana narx asimmetriyasi | wholesale falls, retail in a region does not follow |
| Statistik ekran (Imhof) | a small model on the Imhof price-distribution screens gives a collusion probability that stays above its threshold for 5 trading days (see below) |

**Imhof statistical screens (Statistik ekranlar).** Competition authorities such as the Swiss COMCO detect collusion from the distribution of competitors' prices (Imhof, SES Working Paper 484, 2017; Huber and Imhof, "Machine learning with screens for detecting bid-rigging cartels", Int. J. Industrial Organization, 2019). Under a cartel the spread falls (lower coefficient of variation), the distribution gets peaked (higher kurtosis), and skewness and the gap between the two lowest prices (relative distance) change with cover pricing. `ziyrak/market/imhof.py` computes, per market and trading day over the sellers' exchange-rate-adjusted prices: CV, spread, kurtosis, skewness, relative distance and the seller count (a screen that is not defined for a day, such as kurtosis under four sellers or any shape screen on equal prices, is left empty, never invented). The rolling medians of the last 10 days and their change against the 30 days before are the features of a logistic regression written in pure Python (gradient descent, L2, standardized features, no numpy); the weights, means and standard deviations live in `data/radar/imhof_model.json` and are rebuilt with `python manage.py radar_train_imhof` (about 15 seconds). The output per day is the screens, a "kelişuv ehtimoli" and the features that pushed it up (coefficient times standardized value). The signal `variance_screen` fires when the probability stays at or above the threshold for 5 trading days, and carries articles 19 and 29 like the other coordinated patterns.

The model is trained on synthetic worlds (seeds 1001-1012, label: inside a planted cartel scenario) and its threshold is chosen on other synthetic worlds (seeds 1013-1020, the lowest false-alarm count); the benchmark seeds 1-30 never took part. A first version that also used the screens' levels leaned on market structure and was dropped for changes only. On the benchmark (`docs/radar-benchmark.md`, section 3): the rule screens are unchanged (precision 1.0, recall 1.0, no innocent alarms); the Imhof signal found 35 of the 90 planted cartels (agreed price 25 of 30, parallel rise in an LPG-like market 5 of 30, in a rebar-like market 5 of 30), all 37 of its signals sat in a planted cartel market, none on an innocent event, and it never found a cartel the rules missed. It was later than the rules every time (median 9 trading days against 3), because it needs a 10-day window and 5 days above the threshold. So the model is a slower, explainable second opinion from an internationally recognised method, not a better detector. The market page shows the five screens as sparklines with their baseline band and the probability with its threshold; endpoint `GET /api/radar/markets/{code}/imhof` (`?demo=1` for the synthetic archive).

**Which article.** The article is picked from the facts of each signal, not from its kind (`ziyrak/market/lawmap.py`), and every article carries its reason in plain words:

| Facts | Articles |
|---|---|
| two or more independent sellers move prices or volume together | 19 (agreements and concerted actions), 29 (exchange trading) |
| one seller with a 40% or larger share cuts volume or raises its price | 13 (dominant position), 18 (abuse); for a price jump also 11 (monopoly high price, needs cost data) |
| one seller below 40% | none: no dominance, and an agreement needs two parties |
| the sellers belong to one group of persons (article 10) | they count as one party, so article 19 does not apply |
| retail asymmetry | none: the retailers are not named; a market indicator for the inspection |

An empty pick carries a note saying why no article fits. A rescan updates the articles only while the inspector has not edited them. On the benchmark every planted case gets the expected article (see `docs/radar-benchmark.md`).

Affiliated sellers in a signal raise its score. Each signal carries an Uzbek explanation (a template, or LLM prose checked against the template's numbers) and goes to the inspector, who confirms or rejects it on the market page or on the desk. Article 32 (the investigation procedure) is the "next steps" section of the memo.

**Commands**

```bash
cd backend
python manage.py radar_seed --synthetic        # a synthetic world: 24 markets, 120 trading days, planted cases
python manage.py radar_collect --loop --scan   # live collection from UZEX in trading hours, then a scan
python manage.py radar_scan                    # run the screens again over stored data
python manage.py radar_collect --replay --scan # rebuild real rows from the archived raw pages (after a parser fix)
python manage.py radar_backfill                # load older public deal pages (about a week exists upstream)
python manage.py radar_calibrate               # rebuild the replay accuracy table from 30 synthetic worlds
python manage.py radar_train_imhof              # retrain the Imhof screens model on synthetic worlds
python manage.py radar_import_retail FILE.csv  # retail rows: at,mxik,seller_tin,seller_name,region,price,qty
```

Set `RADAR_DEMO=1` to enable the "Simulyatsiya" button (`POST /api/radar/simulate`): it injects an invented cartel into a market so the radar can be shown catching it. Injected rows are marked and removed with one click.

**UI.** `/radar` puts the markets with open signals first ("Diqqat talab qiladi"); with none, it says why (how many trading days are collected and how many the screens need), then lists every market. A market page shows seller prices against the market index, offered against sold volume and wholesale against retail, with the signal list beside them for confirm or reject; with one trading day it shows that day's seller prices instead of empty charts. "Aloqalar xaritasi" (the map of articles, signals, sellers and their affiliations) and "Hisobot" (a printable A4 report, the same memo as DOCX) open from the header. A seller page shows the seller's price in each market. The landing page stays at `/`. The earlier document-analysis screens (public offers) are no longer in the UI; their API stays, and git tag `arxiv/hujjat-tahlili` holds the UI as it was.

**Tergov stoli (investigation workbench).** `/tergov` lists cases; "Tergov boşlaş" on a market, seller or signal opens a new case with that one object on a board (`/tergov/{id}`). The inspector grows the board step by step instead of seeing everything at once: a card's "Taxtaga qöşiş" adds the market's sellers, the seller's other markets, signals, affiliates or cited articles, each with its count. The right pane shows the selected card's facts, each with its source (UZEX lot numbers, trading day, warehouse), and flags: a seller whose share of offered volume is 40% or more gets a sign of dominant position under article 13 of the Competition law, from the first trading day. Concentration is the HHI over the last 30 trading days (DOJ/FTC bands: under 1500 low, under 2500 medium, else high). The inspector drags cards, pins them, draws red strings between cards with a reason ("bir manzil", "bir guruh", "narxni birga kötardi", "bir ombor" or free text) and leaves sticky notes; the board saves itself 800 ms after the last change, with a version check so a second tab cannot overwrite a newer board. Ctrl+K finds any market, seller or article and puts it on the board. A flag is a reason to look, not a finding.

The left pane has three tabs. "Taxtada" lists what is on the board. "Qöşiş" holds the inspector's own cards (person, address, document, fact: named and described in the right pane, tied to other cards with strings) and a search over markets, sellers and articles; anything there can be dragged to a spot on the board or clicked in beside the selected card. "Kartellar" lists possible cartels.

**Possible cartels.** On a trading day, 3 or more sellers in one market whose volume-weighted prices lie within 0.5% of the lowest of them form a group. Over the last 30 trading days a group is stronger the more days it repeats (a day counts when at least two thirds of its members, and no fewer than 3, sit in one price cluster). Each group shows its members, combined share, price, spread and source lots, with a sign under article 19 (agreements and concerted actions). The same price can also come from the exchange start price, a regulated price or common costs; when every seller in the market is in the group the card says so. A group goes on the board with its members and market in one click, or opens a new case from `/tergov`.

**Kuzatuv (replay).** The exchange publishes its lot table once a day, so the radar replays a market like a camera recording: one frame is one trading day, and the tape plays at 1x (a day in 2 seconds) up to 16x.

- `/radar/kuzatuv` (the wall) shows every market as a tile under one shared player; a tile glows on a day with an alert, and the feed beside it lists the alerts. A tile opens that market's own replay on that day.
- A market replay (`/radar/bozor/{code}?tab=kuzatuv`) shows each seller's price as a lane, the market index, the timeline with event marks and the radar's signals as bands. Keys: Space play or pause, arrows one day, 1–5 speed, N and P next and previous signal.
- Events found day by day: sellers at one price (`cluster`), sellers moving their price together on one day (`moved_together`), offered volume falling while the index rises (`withhold_rise`) and the largest seller jumping above its own average (`leader_jump`). On a market with a regulated price (marked on the market page, "Narx tartibi") an event is capped below the alert level.
- The tape stops by itself on an alert: an event at strength 0.6 or more whose kind and strength were right at least half the time in testing. The alert card shows "Sinovdagi aniqlik": the share of such events that fell inside a planted collusion on 30 synthetic worlds (`python manage.py radar_calibrate`, table in `data/radar/replay_calibration.json`; no figure below 30 events). It also shows the articles with reasons, and "Tergov boşlaş" opens a case. After a stop, the rest of that run of alert days (gaps of up to two quiet days) plays through.
- **Demo arxiv** (`?demo=1` on the wall): a synthetic market world recorded over a past period (120 trading days to 2025-11-28), built in memory and never written to the database; every screen marks it as synthetic.
- **Kuzatuv tarixi** (`/radar/kuzatuv/tarix`): every sitting is saved as it goes (what was watched, period, day, speed, the alert days the tape stopped at, a note). "Davom ettiriş" reopens it on the same day, period and speed, and opening a market again offers the last unfinished sitting.

**Workbench extras.** "Xulosa (DOCX)" on a case writes the investigation conclusion (cards, strings, notes, a short LLM summary that keeps the names). Full screen gives the whole screen to the board: the side panes and the top bar slide in from handles on the screen edges.

**Benchmark.** `python scripts/radar_bench.py` runs the screens over 30 synthetic worlds with planted cases and innocent events (a seasonal rise, an exchange-rate jump) and writes `docs/radar-benchmark.md`. Current result: precision 1.0, recall 1.0, no signal on an innocent event, median detection delay 4.5 trading days, and the expected article on every planted case. In the replay, "sellers moved together" alerts were right 90–100% of the time at strength 0.6 and above, and a leader's jump 84–100%; "volume fell, price rose" only 11–17%, so it never stops the tape. This measures the rules on a world we built, not on the real market.

**Honest limits**

- History starts when collection starts: UZEX publishes only live lots, and the weekly price digests have no year. A real back-test needs dated history the Committee can supply.
- Deals do not name the seller, so volume-based screens work at market level.
- Prices are compared per market unit. Fuel and vegetable oil sold by the litre are converted to tonnes with a typical density (`kg_per_litr` in `goods.yaml`); a lot in a unit that cannot be converted (pipe by the metre in a tonnes market, glass by the piece) is left out rather than mixed in.
- A parallel rise can have lawful causes. The exchange-rate effect is removed and regulated markets are capped; import costs and taxes are not, so a signal is a reason to look, not proof.
- Shares are shares of exchange volume, not of the whole market, and the article 13 revenue floor cannot be checked without revenue data.
- The real case found in the news (propane, November 2025 to January 2026: the Committee fined 31 importers) cannot be replayed yet: public UZEX pages keep only today's lots and about a week of deals.
- The Imhof model is trained on synthetic worlds that we built, with only three kinds of planted cartel; it was not tested on a real cartel. On the benchmark it finds 39% of them and always after the rule screens, so treat its probability as an indicator beside the rules. Because it measures change against the 30 days before its 10-day window, the probability falls back once the cartel's prices have become the baseline.
- Retail data in the demo is synthetic; real fiscal data needs an agreement with the Tax Committee.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/radar/overview` | collector status, totals, every market with risk and sparkline |
| GET | `/api/radar/markets/{code}` | days, seller prices and volumes, index, retail, USD, signals |
| GET | `/api/radar/markets/{code}/imhof` | daily Imhof screens, baseline band, collusion probability and its drivers (`?days=`, `?demo=1`) |
| GET | `/api/radar/markets/{code}/affiliations` | affiliation pairs among the market's sellers |
| GET | `/api/radar/markets/{code}/summary` | the report summary (confirmed signals, or a draft of pending ones) |
| GET | `/api/radar/markets/{code}/memo.docx` | evidence memo |
| GET | `/api/radar/sellers/{id}` | a seller's markets, signals and affiliates |
| POST | `/api/radar/signals/{id}/review` | `{"decision": ..., "note": ""}` |
| POST | `/api/radar/signals/{id}/laws` | replace the cited articles |
| POST | `/api/radar/scan` | run the screens in the background |
| GET | `/api/radar/stats` | signals by kind, market, severity, decision, and the benchmark |
| POST/DELETE | `/api/radar/simulate` | demo only: inject or remove an invented cartel |
| GET/POST | `/api/radar/cases` | investigation cases; POST `{"kind": "market", "ref": "diesel"}` opens one, `"with": ["members", "market"]` also seeds those relations |
| GET/PATCH/DELETE | `/api/radar/cases/{id}` | a case and its board; PATCH carries `version`, a stale one gets 409 |
| GET | `/api/radar/entities/{kind}/{ref}` | facts with sources, flags and expansion counts for a market, seller, signal or article |
| GET | `/api/radar/entities/{kind}/{ref}/expand/{rel}` | related entities and the strings to them, at most 25 |
| GET | `/api/radar/search?q=` | markets, sellers and competition-law articles |
| GET | `/api/radar/cartels[?market=]` | possible cartels: same-market sellers within 0.5% of one price |
| GET | `/api/radar/cases/{id}/memo.docx` | the investigation conclusion of a case |
| PATCH | `/api/radar/markets/{code}/regulated` | `{"regulated": true, "note": ""}`: the state fixes or caps this market's price |
| GET | `/api/radar/replay[?days=]` | the wall: every market's index change and alert heat per day, and the alert feed |
| GET | `/api/radar/replay/{code}[?days=]` | one market's frames (seller prices and volumes per day), events with accuracy and articles, signals |
| GET | `/api/radar/replay/demo[/{code}]` | the same over the synthetic demo archive |
| GET/POST | `/api/radar/sessions[?demo=0\|1]` | replay sittings, newest first / start one `{"scope": "wall" \| "market", "market_code", "demo", ...}` |
| GET/PATCH/DELETE | `/api/radar/sessions/{id}` | a sitting: position, speed, stops (added up), note |

## API

The REST API is under `/api/`; the interactive OpenAPI page is at `/api/docs/` and the schema at `/api/schema/`.

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/documents` | add a document from `url` or `file` (exactly one), optional `collection` |
| GET | `/api/documents` | list documents with the latest version |
| POST | `/api/documents/{id}/versions` | add a version from text (`effective_date` optional) |
| POST | `/api/documents/{id}/refresh` | fetch the URL again |
| GET | `/api/documents/{id}/diff?from_id&to_id` | clause-level diff and 15-day notice |
| POST | `/api/versions/{id}/analyze` | start the analysis (`?sync=1` waits) |
| GET | `/api/versions/{id}/findings` | findings with clause text and cited articles |
| POST | `/api/findings/{id}/review` | `{"decision": "confirmed" \| "rejected" \| "pending", "note": ""}` |
| POST | `/api/findings/{id}/laws` | replace the cited articles `{"law_refs": ["competition:18"]}` |
| GET | `/api/companies/{name}` | a company's documents with their latest findings |
| GET | `/api/versions/{id}/directive.docx` | directive draft |
| GET | `/api/stats` | totals per category, company, severity, decision, and the benchmark |
| GET/POST | `/api/sources` | list legal sources / add one from `url`, `file` or `text` |
| GET/DELETE | `/api/sources/{id}` | articles of a source / delete an uploaded source |
| GET/POST | `/api/collections` | list / create `{name, description, source_ids}` |
| GET/PATCH/DELETE | `/api/collections/{id}` | collection with its sources and documents |

## Benchmark

`data/gold/clauses.jsonl` has 200 labelled clauses (97 synthetic with known labels, 103 real clauses labelled as a draft and waiting for the lawyer's review; see `data/gold/README.md`).

```bash
python scripts/bench.py --baseline          # keyword baseline, free
python scripts/bench.py --run               # Claude run, costs money, records answers in data/runs/
python scripts/bench.py --replay data/runs/<run>   # recompute from recorded answers, no API calls
```

Results are written to `docs/benchmark.md` and `docs/benchmark.json` and shown on the Statistics page. Current keyword baseline: precision 0.44, recall 0.54, F1 0.49.

## Data

- **Laws** (`data/laws/`): official Uzbek (Latin) texts from lex.uz, split into articles by `scripts/build_law_corpus.py`: Competition (O‘RQ-850), Consumer rights (221-I), E-commerce (O‘RQ-792), Advertising (O‘RQ-776), Personal data (O‘RQ-547).
- **Documents** (`data/docs/`): public offers and policies, with older editions from the Internet Archive, collected by `scripts/collect_docs.py`. The seller agreement of "Namuna Market" is a synthetic sample: the company does not exist.
- **Watcher**: `python scripts/watch.py` checks the URLs in `data/watchlist.yaml` and stores new editions; schedule it daily.

## Tests

```bash
pytest -q                 # core, API, store, benchmark, watcher, UI alphabet check
cd frontend && npm test   # UI logic
```

Tests never call the paid API.

## Layout

```
ziyrak/      core package          backend/   Django project (config/, core/)
frontend/    React app             scripts/   corpus, collection, benchmark, watcher
data/        laws, documents, gold docs/      benchmark, roadmap, rules
tests/       pytest suite
```

## Privacy and limits

- No personal data is needed for the analysis; demo documents are public or synthetic.
- API keys live only in `.env` (git-ignored).
- Findings are proposals. Each one shows the quoted clause and the cited article text, and nothing reaches a directive without the inspector's decision.
- Demo build: the API has no login and `DEBUG` is on by default. Run it only on a trusted machine or network; Fair Tech single sign-on is in the roadmap.
- With `DJANGO_DEBUG=0`, restart the server after `npm run build`; in debug mode new UI files are picked up automatically.

See `docs/roadmap.md` for the deployment plan.

---

## Qisqaça (özbekça)

Ziyrak AI raqamli platformalarning ofertalari va şartnomalarini Özbekiston qonunlari bilan soliştiradi. Hujjat bandlarga ajratiladi, har bir band uçun mos qonun moddasi topiladi, AI adolatsiz bandlarni toifa, modda, jiddiylik va asos bilan belgilaydi. Tizim hujjatning yangi tahrirlarini kuzatadi va ustun mavqedagi platforma şartlar özgarişini 15 kun oldin eʼlon qilganini tekşiradi. Inspektor har bir topilmani tasdiqlaydi yoki rad etadi, tasdiqlanganlari körsatma loyihasiga (DOCX) kiradi. Tahlil "Taxta"da inspektorning iş stoli bor: ildiz hujjat, undan kolleksiya qonunlari, ulardan şu qonunga zid bandlar; kartalarni surib, iplarni uzib yoki yangi ip tortib, qarorni töğridan töğri taxtada qabul qiliş mumkin. Har bir kompaniyaning hujjatlari ham şunday grafda körinadi. Yakuniy qaror doim inspektorda.

**Bozor radari** butun tovar birjasini kuzatadi: lotlar, bitimlar, çakana narxlar va dollar kursi. Parallel narx ösişi, narx qotişi, hajmni uşlab qoliş, ustun mavqe narxi va çakana narx asimmetriyasi topilsa (qöşimça ikkinçi fikr sifatida Imhof statistik ekranlari va kiçik model: sotuvçilar narxlari tarqoqligining özgarişidan kelişuv ehtimolini baholaydi), signal Raqobat töğrisidagi qonunning 10, 11, 13, 18, 19, 29 va 32-moddalari bilan inspektorga çiqadi. Har bozorda grafiklar, iş stoli va çop etiladigan hisobot (PDF yoki DOCX) bor. Signal tekşiriş uçun asos, isbot emas.

**Tergov stoli** inspektorning iş joyi: bozor, sotuvçi yoki signaldan iş oçiladi, taxtaga bitta karta tuşadi va inspektor uni ketma-ket kengaytiradi (bozordagi sotuvçilar, sotuvçining boşqa bozorlari, signallar, moddalar). Har bir fakt manbasi bilan körsatiladi: lot raqami, savdo kuni, ombor. Bozordagi uluşi 40 foiz va undan ortiq sotuvçi Raqobat töğrisidagi qonunning 13-moddasi böyiça ustun mavqe belgisi bilan çiqadi. Kartalar orasiga sabab yozilgan qizil ip tortiladi, izoh qöğozlari qoldiriladi, iş öz-özidan saqlanadi. Ctrl+K bilan istalgan bozor, sotuvçi yoki moddani topib taxtaga qöşiş mumkin. Çap paneldan kartani taxtaning kerakli joyiga sudrab qöyiş mumkin, inspektor öz kartalarini ham qöşadi: şaxs, manzil, hujjat, fakt.

**Kuzatuv.** Bozor kamera yozuvi kabi körinadi: bir kadr bir savdo kuni, tasma 1x dan 16x gaça tezlikda öynaydi. Devorda barça bozorlar bir lentada, signal çiqqan bozor yoruğ böladi. Aniq kelişuv belgisi topilsa, tasma özi töxtaydi va alert sinovdagi aniqlik foizi hamda moddalar bilan çiqadi. Demo arxiv tarixdagi sintetik bozor yozuvini körsatadi. Har bir kuzatuv tarixga saqlanadi va töxtagan kunidan davom ettiriladi.

**Moddalar faktlardan tanlanadi.** Ikki va undan ortiq mustaqil sotuvçi birga harakat qilsa 19 va 29-moddalar, bitta sotuvçining uluşi 40 foiz va undan ortiq bölsa 13 va 18-moddalar körsatiladi. Bir şaxslar guruhidagi sotuvçilar bitta taraf hisoblanadi. Har bir modda yonida nega tanlangani yoziladi.

**Ehtimoliy kartellar.** Bir bozorda bir savdo kunida 3 va undan ortiq sotuvçining narxi bir-biridan 0,5 foizdan kam farq qilsa, ular guruh sifatida körsatiladi. Guruh 30 savdo kuni içida qança köp takrorlansa, belgi şunça kuçli. Bu 19-modda (kelişuvlar va muvofiqlaştirilgan harakatlar) böyiça tekşiriş uçun sabab, isbot emas: bir xil narx birja boşlanğiç narxi, tartibga solingan narx yoki umumiy xarajatdan ham kelib çiqişi mumkin. Guruhni bir tugma bilan aʼzolari va bozori bilan taxtaga qöyiş yoki undan yangi iş oçiş mumkin.

Işga tuşiriş: yuqoridagi "Quick start" bölimidagi buyruqlar. API kaliti bölmasa, tizim bepul kalit söz rejimida işlaydi.

Ziyrak AI team
