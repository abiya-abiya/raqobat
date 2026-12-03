# Market Pulse — demo video brief

Hand-off for the chat that makes the demo video (written 2026-12-03). Local working file:
`pitch/` is not in git. Every number in the video comes from this file or from the deck notes
(`pitch/deck/build.js`, `pitch/deck/speech-text.js`); nothing new is invented.

## 1. What the video is for

- Hackathon: Fair Tech (Raqobat qömitasi), **track 3, AI for Market Monitoring**. The switch from
  track 5 still needs the organizers' OK.
- Team: **New-Era** (team name only; no personal names anywhere).
- Product: **Market Pulse**, a radar over every market on the UZEX commodity exchange. It collects
  lots and deals every 5 minutes, removes the dollar-rate effect, and runs 5 rule screens plus the
  Imhof statistical model. Each signal names the article of the Law "On Competition" its facts point
  to (19 and 29 for sellers acting together, 13 and 18 for a seller with a 40% share). The inspector
  replays a market like a camera recording, ties evidence on an investigation board and downloads a
  DOCX conclusion. **The system proposes; the inspector decides.**
- Slogan: "Kartel birjada iz qoldiradi. Market Pulse uni erta köradi."

## 2. Requirements to confirm with the user first (one short round, a default each)

| Question | Proposed default |
|---|---|
| Length | ~1:45 (story, problem cards, features, outro) |
| Voice | Uzbek TTS (edge-tts `uz-UZ-MadinaNeural`), subtitles, quiet music |
| Scenes | Kuzatuv stop on signal, Tergov board plus DOCX, Devor, radar list |
| Site | local `http://127.0.0.1:8000` (AWS deploy is not up yet) |

On-screen text uses the 2026 alphabet (Ö Ğ Ş Ç ʼ). Text sent to TTS uses the classic spelling
(oʻ gʻ sh ch), because the voice reads it better.

## 3. Story → problems → features (proposed structure)

1. **Story (≈8 s).** Propane: on the exchange, 6,4 mln söm per tonne in December 2024, 9,27 mln on
   8 January 2026, **+45% in a year**. In the same days the volume offered fell **23%**.
2. **Intro.** "Yeçim — Market Pulse!"
3. **Problem 1: found late.** The Committee proved 12 companies acted together and fined them
   **28,9 mlrd söm**, but the decision came **more than 4 months** after the violation.
   → Feature: **Kuzatuv**. The market replays day by day and stops at the signal by itself, showing
   the article, the test accuracy and the estimated harm (`/radar/kuzatuv/demo/lpg`, 16x, Space).
4. **Problem 2: too much to watch.** **1,7 mln+** exchange deals in 9 months of 2026; **165**
   violations found in exchange trading in 2024.
   → Feature: **Bozor radari** and **Devor**. Every market checked automatically, the ones that need
   attention on top (`/radar`, `/radar/kuzatuv`).
5. **Problem 3: a signal is not evidence.** A case needs sellers, prices, articles and a document.
   → Feature: **Tergov stoli**. Signal, sellers, market and articles on one board with red strings,
   then "Xulosa (DOCX)" (`/tergov/21`, "Töliq ekran").
6. **Proof (optional card).** 30 synthetic markets with 180 planted collusion cases: **180 of 180
   found**, the right article each time, **0 false alarms** on innocent events such as a dollar
   jump, median **4,5 trading days** to detect.
7. **Outro.** Name and slogan.

## 4. Facts and sources (for subtitles and questions)

| Fact | Source |
|---|---|
| Propane 6,4 → 9,27 mln söm/t (+44,8%) | daryo.uz 2026-01-08 and 2026-02-04 |
| Volume offered 2 375 → 1 832 t (−23%) | kun.uz 2026-01-08 |
| 12 companies, 28,9 mlrd söm fine; violation Nov 2025 – Jan 2026, decision 30 March 2026 | kun.uz 2026-03-30, anhor.uz |
| 1,7 mln+ deals, Jan–Sep 2026 | uza.uz (UZEX) |
| 165 violations in exchange trading, 2024 | kun.uz, spot.uz, kursiv.media 2025-03-25 |
| Cartel caught in a year: ~13% (EU) | Combe, Monnier, Legal (2008) |
| Median cartel overcharge 23% | Connor (2014) |
| 180/180, 0 false alarms, 4,5 days | `docs/radar-benchmark.md` (synthetic test world, not real accuracy) |
| Pilot 300–400 mln söm, support 150–250 mln/yr | estimate, `docs/tashkiliy-biznes-savollar.html` |
| Article 32: free real-time access to the exchange base | lex.uz, ÖRQ-850 |

Do not use: daryo's "+28% in under a month" (8,08 → 9,27 is +14,7%).

## 5. The app as it stands (demo DB of 2026-12-03)

- Run it: in `backend/`, start `python manage.py runserver 127.0.0.1:8000`. For live data, also run
  `python manage.py radar_collect --loop --scan` (UZEX trading hours 9:00–18:00 Tashkent).
- Live numbers: 247 markets, 322 real sellers.
- "Diqqat talab qiladi" shows 5 markets, at most 2 signals of each kind: Armatura, Etil spirti,
  Portlandsement 42, Şakar, Suyultirilgan gaz (propan-butan).
- Useful pages:
  - `/`: landing page;
  - `/radar`: the market list;
  - `/radar/bozor/<code>`: a market page;
  - `/radar/kuzatuv`: Devor;
  - `/radar/kuzatuv/demo/lpg`: the propane replay that stops on the signal;
  - `/tergov/21`: propane case;
  - `/tergov/22`: Armatura case;
  - `/statistika`: statistics.
- Every company on the signal screens is synthetic ("Namuna ..."); real companies are never called a
  cartel. Say "sintetik" on screen where signals show.
- Avoid on camera:
  - the propane sparkline's last-day drop (lot start price 5,6 mln against deal prices ~11,7 mln);
  - the noisy Etil spirti real prices (UZEX mixes litre and decalitre);
  - the "Simulyatsiya" button: it is off and must stay off.

## 6. Before and after recording

- **The Tergov board autosaves.** Every drag, add or remove during recording changes the demo DB.
- A backup of the demo DB was taken before recording: `data/radar/backups/demo-2026-12-03.dump`
  (PostgreSQL custom format, ignored by git). Restore it with `pg_restore --clean` after recording if
  the board changed.
- Record against the local site unless the user says otherwise. At the end, report what the
  recording left in the DB.

## 7. Related files

- Deck: `pitch/deck/Market-Pulse-pitch.pptx` (build: `node build.js`). Speech: `Market-Pulse-nutq.docx`.
  Both are also in the user's Downloads folder.
- Screenshots used in the deck: `pitch/deck/shots/`.
- Judge Q&A: `docs/pitch-savollar.html`, `docs/texnik-savollar.html`, `docs/tashkiliy-biznes-savollar.html`.
