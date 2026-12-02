import json
from datetime import date, datetime, timedelta

import pytest
from rest_framework.test import APIClient

from ziyrak.market.schema import Lot

pytestmark = pytest.mark.django_db
START = date(2026, 11, 2)  # a Monday
DAYS = [START + timedelta(days=i) for i in range(10)]


def _frames(prices_by_day, offered=10.0):
    """Frames from {day index: {seller: price}} with equal volumes."""
    from radar.replay import build_frames

    lots = [(DAYS[i], s, p, offered) for i, row in prices_by_day.items() for s, p in row.items()]
    return build_frames(DAYS[: max(prices_by_day) + 1], lots, [])


def _kinds(events, kind):
    return [e for e in events if e["kind"] == kind]


def _flat(i):
    return {1: 100.0, 2: 130.0, 3: 160.0, 4: 190.0}


def test_planted_group_moving_together_only_on_those_days():
    from radar.replay import day_events

    rows = {i: dict(_flat(i)) for i in range(6)}
    rows[3] = {1: 106.0, 2: 137.8, 3: 169.6, 4: 190.0}  # three of four jump +6% on day 3
    rows[4] = {1: 106.0, 2: 137.8, 3: 169.6, 4: 190.0}
    rows[5] = dict(rows[4])
    ev = _kinds(day_events(_frames(rows)), "moved_together")
    assert [e["day"] for e in ev] == [DAYS[3]]
    e = ev[0]
    assert e["sellers"] == [1, 2, 3] and 0.5 <= e["strength"] <= 1
    assert e["id"] == f"moved_together:{DAYS[3].isoformat()}:1-2-3"
    assert "köterdi" in e["text"] and "+6,0%" in e["text"] and "kartel" not in e["text"].lower()


def test_lone_seller_move_is_no_moved_together():
    from radar.replay import day_events

    rows = {i: dict(_flat(i)) for i in range(5)}
    for i in (3, 4):
        rows[i][1] = 120.0
    assert _kinds(day_events(_frames(rows)), "moved_together") == []


def test_falling_group_says_tuşirdi():
    from radar.replay import day_events

    rows = {0: _flat(0), 1: {1: 94.0, 2: 122.2, 3: 150.4, 4: 190.0}}
    ev = _kinds(day_events(_frames(rows)), "moved_together")
    assert len(ev) == 1 and "tuşirdi" in ev[0]["text"]


def test_cluster_event_when_three_sellers_meet_at_one_price():
    from radar.replay import day_events

    rows = {i: dict(_flat(i)) for i in range(4)}
    rows[2] = {1: 100.0, 2: 100.2, 3: 100.4, 4: 190.0}
    rows[3] = dict(rows[2])
    ev = _kinds(day_events(_frames(rows)), "cluster")
    assert [e["day"] for e in ev] == [DAYS[2]]  # formed once, not repeated while it persists
    assert ev[0]["sellers"] == [1, 2, 3] and "bir narxga keldi" in ev[0]["text"]


def test_withhold_rise_when_volume_drops_and_index_rises():
    from radar.replay import build_frames, day_events

    lots = []
    for i in range(8):
        for s in (1, 2, 3, 4):
            high = i == 7
            lots.append((DAYS[i], s, 104.0 if high else 100.0, 5.0 if high else 10.0))
    frames = build_frames(DAYS[:8], lots, [])
    ev = _kinds(day_events(frames), "withhold_rise")
    assert [e["day"] for e in ev] == [DAYS[7]]
    assert ev[0]["sellers"] == [1, 2, 3, 4] and "tuşdi" in ev[0]["text"]


def test_leader_jump():
    from radar.replay import build_frames, day_events

    lots = []
    for i in range(8):
        for s in (1, 2, 3):
            price = 100.0 * (1.08 if s == 1 and i == 7 else 1.0) + 40 * s
            lots.append((DAYS[i], s, price, 50.0 if s == 1 else 10.0))
    ev = _kinds(day_events(build_frames(DAYS[:8], lots, [])), "leader_jump")
    assert [e["day"] for e in ev] == [DAYS[7]] and ev[0]["sellers"] == [1]


def test_regulated_market_never_alerts():
    from radar.replay import day_events

    rows = {0: _flat(0), 1: {1: 112.0, 2: 145.6, 3: 179.2, 4: 190.0}}
    free = _kinds(day_events(_frames(rows)), "moved_together")[0]
    capped = _kinds(day_events(_frames(rows), regulated=True), "moved_together")[0]
    assert free["strength"] > 0.4 and capped["strength"] == 0.4
    assert "tartibga solinadigan" in capped["text"]


def test_frames_sellers_and_sold():
    from radar.replay import build_frames

    frames = build_frames(
        DAYS[:2],
        [(DAYS[0], 1, 100.0, 30.0), (DAYS[0], 1, 110.0, 10.0), (DAYS[0], 2, 90.0, 60.0)],
        [(DAYS[0], 95.0, 50.0)],
    )
    f = frames[0]
    s1 = next(s for s in f["sellers"] if s["id"] == 1)
    assert s1["price"] == pytest.approx(102.5) and s1["offered"] == 40.0
    assert f["volume"] == 100.0 and f["deal_price"] == 95.0
    assert s1["sold"] == pytest.approx(20.0)  # sell-through 50 / 100
    assert frames[1]["sellers"] == [] and frames[1]["index"] is None


# ------------------------------------------------------------ API


def _lot(lot_id, seller, price, day, volume=10.0):
    return Lot(
        source="uzex", lot_id=lot_id, product="Сжиженный газ", seller=seller, unit="тонна", volume=volume,
        start_price=price * volume, contracts=1, warehouse="Namuna ombor", trade_day=day,
        trade_window="11:30-11:50", observed_at=datetime(2026, 12, 2, 9, 50), synthetic=True,
    )


@pytest.fixture
def api(settings, tmp_path):
    settings.RADAR_DATA = tmp_path
    from radar.store import ingest_lots

    lots = []
    for i, d in enumerate(DAYS):
        for n, base in enumerate((100.0, 130.0, 160.0, 190.0)):
            up = 1.07 if i >= 6 and n < 3 else 1.0
            lots.append(_lot(f"L{i}-{n}", f"Namuna {n}", base * up, d))
    ingest_lots(lots)
    return APIClient()


def test_market_replay_shape(api):
    r = api.get("/api/radar/replay/lpg?days=7")
    assert r.status_code == 200
    j = r.json()
    assert j["market"]["code"] == "lpg" and j["market"]["regulated"] is False
    assert j["period_days"] == 7 and len(j["days"]) == 7 and len(j["frames"]) == 7
    assert j["synthetic"] is True
    assert {"id", "name", "synthetic", "simulated"} <= set(j["sellers"][0])
    f = j["frames"][-1]
    assert f["day"] == j["days"][-1] and {"index", "volume", "deal_price", "sellers"} <= set(f)
    assert {"id", "price", "offered", "sold"} == set(f["sellers"][0])
    ev = [e for e in j["events"] if e["kind"] == "moved_together"]
    assert ev and {"id", "kind", "day", "sellers", "strength", "text", "accuracy", "accuracy_n", "alert"} <= set(ev[0])
    assert ev[0]["accuracy"] is None and ev[0]["accuracy_n"] == 0  # no calibration file
    assert j["signals"] == []


def test_days_clamped_and_colon_codes(api):
    assert len(api.get("/api/radar/replay/lpg?days=3").json()["days"]) == 7
    assert api.get("/api/radar/replay/lpg").json()["period_days"] == 30
    assert api.get("/api/radar/replay/lpg?days=500").json()["period_days"] == 120


def test_unknown_market_404(api):
    assert api.get("/api/radar/replay/nope").status_code == 404
    assert api.get("/api/radar/replay/auto:nope").status_code == 404


def test_accuracy_from_calibration_file(api, settings):
    table = {"built": "2026-12-02", "seeds": [1], "kinds": {
        "moved_together": [{"lo": 0.5 + 0.1 * i, "hi": 0.6 + 0.1 * i, "n": 100, "true": 80} for i in range(5)]}}
    (settings.RADAR_DATA / "replay_calibration.json").write_text(json.dumps(table))
    ev = [e for e in api.get("/api/radar/replay/lpg?days=7").json()["events"] if e["kind"] == "moved_together"]
    assert ev and ev[0]["accuracy"] == 0.8 and ev[0]["accuracy_n"] == 100


def test_wall_shape_and_alert_feed(api):
    j = api.get("/api/radar/replay?days=7").json()
    assert j["period_days"] == 7 and len(j["days"]) == 7
    mk = j["markets"][0]
    assert mk["code"] == "lpg" and len(mk["change"]) == 7 and len(mk["heat"]) == 7
    assert {"title", "risk", "synthetic"} <= set(mk)
    assert mk["change"][0] == 0.0 and max(mk["heat"]) > 0
    risks = [x["risk"] for x in j["markets"]]
    assert risks == sorted(risks, reverse=True)
    assert all(e["alert"] and e["market"] == {"code": "lpg", "title": mk["title"]} for e in j["events"])
    days = [e["day"] for e in j["events"]]
    assert days == sorted(days, reverse=True)


# ------------------------------------------------------------ calibration


def test_accuracy_needs_thirty_events():
    from ziyrak.market.replay_calib import accuracy, bucket_n

    table = {"kinds": {"cluster": [
        {"lo": 0.5, "hi": 0.6, "n": 29, "true": 20}, {"lo": 0.6, "hi": 0.7, "n": 30, "true": 15},
        {"lo": 0.7, "hi": 0.8, "n": 0, "true": 0}, {"lo": 0.8, "hi": 0.9, "n": 0, "true": 0}, {"lo": 0.9, "hi": 1.0, "n": 0, "true": 0}]}}
    assert accuracy(table, "cluster", 0.55) is None and bucket_n(table, "cluster", 0.55) == 29
    assert accuracy(table, "cluster", 0.65) == 0.5
    assert accuracy(table, "cluster", 0.3) is None and accuracy(table, "nope", 0.65) is None
    assert accuracy(None, "cluster", 0.65) is None


def test_calibration_table_from_small_worlds():
    from ziyrak.market.replay_calib import BUCKETS, build_table

    table = build_table([1, 2], days=60, markets=8, end=date(2026, 11, 30))
    assert table["seeds"] == [1, 2]
    assert set(table["kinds"]) == {"cluster", "moved_together", "withhold_rise", "leader_jump"}
    for rows in table["kinds"].values():
        assert [(r["lo"], r["hi"]) for r in rows] == BUCKETS
        assert all(0 <= r["true"] <= r["n"] for r in rows)
    assert sum(r["n"] for rows in table["kinds"].values() for r in rows) > 0


def test_radar_calibrate_command_writes_file(settings, tmp_path):
    from django.core.management import call_command

    settings.RADAR_DATA = tmp_path
    call_command("radar_calibrate", "--seeds", "1", "--days", "40", "--markets", "4")
    table = json.loads((tmp_path / "replay_calibration.json").read_text(encoding="utf-8"))
    assert table["seeds"] == [1] and "cluster" in table["kinds"]


def test_no_alert_for_a_kind_that_was_mostly_wrong_in_testing():
    from radar.replay import is_alert

    def rows(*nt):
        return [{"lo": 0.5 + i / 10, "hi": 0.6 + i / 10, "n": n, "true": t} for i, (n, t) in enumerate(nt)]

    table = {"kinds": {
        "cluster": rows((778, 20), (176, 1), (65, 0), (42, 21), (510, 276)),
        "moved_together": rows((1277, 140), (124, 112), (47, 47), (10, 10), (35, 35)),
    }}
    assert not is_alert(table, "cluster", 0.65)  # 1% in testing: shown on the timeline, no alert
    assert is_alert(table, "moved_together", 0.65)
    assert is_alert(table, "moved_together", 0.85)  # few cases, all true: still an alert
    assert not is_alert(table, "moved_together", 0.55)  # below the strength threshold
    assert is_alert(None, "cluster", 0.65)  # no calibration: strength alone


def test_wall_heat_glows_only_for_alerts():
    from radar.replay import ALERT, tile_heat

    table = {"kinds": {"cluster": [{"lo": 0.5 + i / 10, "hi": 0.6 + i / 10, "n": 100, "true": 1} for i in range(5)]}}
    assert tile_heat({"kind": "cluster", "strength": 0.7}, table) < ALERT  # often wrong in testing: faint, no glow
    assert tile_heat({"kind": "cluster", "strength": 0.7}, None) == 0.7


# ---------------------------------------------------------------- demo archive (synthetic, in memory)


def test_demo_archive_wall_and_market_follow_the_contract_and_touch_no_table(db):
    from radar import models as m

    api = APIClient()
    wall = api.get("/api/radar/replay/demo?days=60").json()
    assert wall["demo"]["synthetic"] is True and wall["demo"]["period"][1] < date.today().isoformat()
    assert len(wall["days"]) == 60 and wall["markets"] and wall["events"]
    assert all(e["alert"] for e in wall["events"])
    code = wall["events"][0]["market"]["code"]
    one = api.get(f"/api/radar/replay/demo/{code}?days=60").json()
    assert one["synthetic"] is True and len(one["frames"]) == 60
    assert all(isinstance(s["id"], int) for s in one["sellers"])
    assert any(e["alert"] for e in one["events"])
    assert api.get("/api/radar/replay/demo/no-such-market").status_code == 404
    assert m.LotObs.objects.count() == 0 and m.Seller.objects.count() == 0  # nothing written


def test_events_name_articles_from_parties_and_share():
    from datetime import date as _d

    from radar import replay as rp

    moved = rp._event("moved_together", _d(2026, 11, 2), [1, 2, 3], 0.8, "t", False, 0.5)
    assert [x["ref"] for x in rp.event_laws(moved)["laws"]] == ["competition:19", "competition:29"]
    # the same three sellers in one group of persons are one party: no agreement article
    one = rp.event_laws(moved, {1: "g", 2: "g", 3: "g"})
    assert one["laws"] == [] and one["law_note"]
    small_leader = rp._event("leader_jump", _d(2026, 11, 2), [7], 0.7, "t", False, 0.3)
    assert rp.event_laws(small_leader)["laws"] == []
    big_leader = rp._event("leader_jump", _d(2026, 11, 2), [7], 0.7, "t", False, 0.55)
    assert [x["ref"] for x in rp.event_laws(big_leader)["laws"]][:2] == ["competition:13", "competition:18"]
    # a volume cut with no seller cutting their own offer names nobody, so no article
    market_wide = rp._event("withhold_rise", _d(2026, 11, 2), [1, 2], 0.7, "t", False, 0.0, [])
    assert rp.event_laws(market_wide)["laws"] == []
