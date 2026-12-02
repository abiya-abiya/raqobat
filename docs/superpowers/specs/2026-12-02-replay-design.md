# Market replay ("Kuzatuv"): design

Date: 2026-12-02. Draft, waiting for approval.

## Intent
The inspector watches a market's recent activity like a camera recording: put it on fast playback, watch sellers' prices
move, and stop when the screen flags a moment that looks like collusion. The same view should work for one market
(a possible cartel) and for the whole exchange at once (a "video wall").

## What the data allows (measured 2026-12-02)
- UZEX publishes the lot table once a day: 27 snapshots taken today between 10:44 and 13:49 were identical
  (no new, removed, re-priced or sold lots). One frame is therefore one trading day, not minutes.
- Seller-level history (lots) builds up one day per day through the collector; deals cover about 7 days but carry no
  seller. Until weeks of lots exist, the replay of a real market is short. The demo uses the existing simulation
  (an injected, labelled synthetic cartel) and the synthetic benchmark world.

## Research basis
- Trade surveillance replay tools (Trading Technologies Market Replay, SteelEye Order Book Replay, Nasdaq Workbench):
  play, pause, rewind, speed up and slow down a visual reconstruction, because tables hide behaviour; several
  instruments replayed side by side.
- CCTV review (Meraki Rapid Review up to 16x, Nx Witness 2x–16x, Milestone, Coram, Fortinet): scan fast, drop to 1x
  at an event; event markers on the timeline in their own colours; "next / previous event"; the selected event stays
  highlighted while playback continues.
- Cartel screens (OECD papers, Konkurransetilsynet 2019): parallel prices alone are not proof; screens give false
  positives; combining screens lowers them; accuracy is measured on simulations. So the alert shows a calibrated
  figure from our synthetic benchmark, worded as "accuracy in testing", never as "probability of guilt".

## Goals
1. **Market replay** (market page tab "Kuzatuv", and from a cartel card): a price lane where each seller is a dot
   (x = price relative to the market index, size = volume offered), dots glide between days; a band lights up when
   3+ sellers sit within ±0.5%; short trails show direction. Below: the market index and volume with a playhead.
2. **Player**: play/pause, speeds 1x (1 day = 2 s), 2x, 4x, 8x, 16x; step one day; timeline with event markers;
   "next event"; "stop at an alert" on by default; keyboard: Space, ←/→, 1–5 for speed, N for next event.
3. **Events per day** (computed server-side from stored lots): cluster formed or widened, members moved price the
   same way the same day (≥ two thirds, > 0.5%), supply cut while price rose, price jump by the dominant seller.
   Existing radar signals are shown as markers too.
4. **Alert with accuracy**: an event above the threshold raises a banner: what happened, which sellers, and
   "Sinovdagi aniqlik: 84%". That figure comes from a calibration table built by replaying the synthetic benchmark
   worlds through the same event rules: the share of events at that strength that fell inside a planted collusion.
   The banner links to the case workbench ("Tergov boşlaş").
5. **Whole-market wall** (radar page "Kuzatuv devori"): one tile per market, ordered by risk; the shared playhead runs
   over all markets; a tile glows on an event; an alert feed on the side lists events with their accuracy; clicking a
   tile opens that market's replay at that day.

## Non-goals
Intraday replay (the source does not change within a day). Video export. New detectors beyond the events above.

## Approaches considered
- **A. Day frames from stored lots, events and calibration on the server, animation in React with SVG + CSS/rAF**
  (chosen): no new libraries, fast, testable; the wall reuses one compact endpoint.
- B. Rebuild frames from raw snapshots: no gain, the snapshots within a day are identical.
- C. A canvas/WebGL renderer (e.g. deck.gl): smoother for thousands of dots, but our markets have tens of sellers;
  more weight and harder tests.

## Builder notes
- Alert copy is neutral (a reason to check, not a finding); synthetic data is marked.
- Accuracy is shown only when the calibration bucket has enough events (≥ 30); otherwise "kam maʼlumot".
