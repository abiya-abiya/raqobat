from datetime import date

from ziyrak.market import bench, leaders, synthetic
from ziyrak.market.series import Panel
from ziyrak.text.alifbo import to_new

END = date(2026, 11, 30)
N = 60
DAYS = synthetic.trading_days(N, END)


def _steps(at: dict[int, float], base: float = 100.0) -> list[float]:
    """A flat price that is multiplied by (1 + size) from each listed day on."""
    out, level = [], base
    for i in range(N):
        level *= 1 + at.get(i, 0.0)
        out.append(level)
    return out


def _panel(series: dict[str, list[float | None]]) -> Panel:
    p = Panel("test", list(DAYS), sorted(series))
    for s, vals in series.items():
        p.price[s] = vals
        p.offered[s] = [1.0] * N
    return p


def _run(series, beta=0.0, rates=None, lots=None):
    return leaders.analyse(_panel(series), rates or [1.0] * N, beta, lots)


LEADER_DAYS = {6: 0.05, 15: -0.05, 29: 0.06, 33: -0.06, 47: 0.05, 55: -0.05}


def _follow(lag: int | dict[int, int]) -> dict[int, float]:
    return {d + (lag[d] if isinstance(lag, dict) else lag): s for d, s in LEADER_DAYS.items()}


def test_event_found_on_the_day_of_a_step():
    ev = leaders.find_events("A", _steps({10: 0.05}), DAYS)
    assert len(ev) == 1
    assert ev[0].i == 10 and ev[0].direction == 1 and 0.04 < ev[0].change < 0.06
    assert ev[0].day == DAYS[10]


def test_one_odd_quote_is_not_an_event():
    vals = _steps({})
    vals[20] = vals[20] * 1.2
    assert leaders.find_events("A", vals, DAYS) == []


def test_small_moves_and_gaps_are_not_events():
    vals: list[float | None] = _steps({10: 0.015, 20: -0.01})
    assert leaders.find_events("A", vals, DAYS) == []
    gappy = _steps({10: 0.05})
    gappy[11] = gappy[12] = None  # a seller skipping days still shows the step
    assert len(leaders.find_events("A", gappy, DAYS)) == 1


def test_downward_event_has_direction_minus_one():
    ev = leaders.find_events("A", _steps({10: -0.05}), DAYS)
    assert [e.direction for e in ev] == [-1]


def test_same_day_moves_are_not_following():
    r = _run({"A": _steps(LEADER_DAYS), "B": _steps(LEADER_DAYS), "C": _steps(LEADER_DAYS)})
    assert r.edges == []
    assert all(len(ev) == 6 for ev in r.events.values())


def test_follower_with_lag_gives_an_edge_with_dates_and_lag():
    lots = {("A", DAYS[6]): ["L1", "L2"], ("B", DAYS[7]): ["L9"]}
    r = _run({"A": _steps(LEADER_DAYS), "B": _steps(_follow({d: 1 + d % 2 for d in LEADER_DAYS})), "C": _steps({5: 0.04, 30: -0.04})}, lots=lots)
    assert [(e.leader, e.follower) for e in r.edges] == [("A", "B")]
    e = r.edges[0]
    assert e.count == 6 and e.opportunities == 6 and e.share == 1.0
    assert e.median_lag in (1.0, 1.5, 2.0) and e.reverse == 0
    assert e.expected < e.count / 2 and e.lift >= leaders.MIN_LIFT and e.p < 0.05
    first = e.pairs[0]
    assert first["leader_day"] == DAYS[6].isoformat() and first["follower_day"] == DAYS[7].isoformat()
    assert first["lag"] == 1 and first["direction"] == "up"
    assert first["leader_lots"] == ["L1", "L2"] and first["follower_lots"] == ["L9"]
    assert r.leaders()[0]["seller"] == "A" and r.leaders()[0]["followers"] == ["B"]


def test_wrong_direction_is_not_following():
    mirrored = {d + 1: -s for d, s in LEADER_DAYS.items()}
    assert _run({"A": _steps(LEADER_DAYS), "B": _steps(mirrored)}).edges == []


def test_too_late_is_not_following():
    assert _run({"A": _steps(LEADER_DAYS), "B": _steps(_follow(leaders.LAG + 3))}).edges == []


def test_unrelated_sellers_make_no_edge():
    other = {2: 0.05, 11: -0.05, 22: 0.05, 38: -0.05, 41: 0.05, 51: -0.05, 57: 0.04}
    assert _run({"A": _steps(LEADER_DAYS), "B": _steps(other)}).edges == []


def test_few_events_are_not_enough():
    few = {8: 0.05, 17: -0.05, 26: 0.06}
    assert _run({"A": _steps(few), "B": _steps({d + 1: s for d, s in few.items()})}).edges == []


def test_a_follower_that_also_leads_is_not_a_leader():
    # events alternate order, so neither seller precedes the other clearly
    b = {d + (1 if k % 2 == 0 else -1): s for k, (d, s) in enumerate(LEADER_DAYS.items())}
    assert _run({"A": _steps(LEADER_DAYS), "B": _steps(b)}).edges == []


def test_fx_shock_is_adjusted_away_and_the_same_day_move_is_no_edge():
    rate = [12_000.0 * (1.12 if i >= 30 else 1.0) for i in range(N)]
    fx = [r / 12_000.0 for r in rate]
    series = {s: [p * f for p, f in zip(_steps({}), fx)] for s in "ABC"}
    adjusted = _run(series, beta=1.0, rates=rate)
    assert all(not ev for ev in adjusted.events.values()) and adjusted.edges == []
    raw = _run(series, beta=0.0, rates=rate)  # unadjusted: all three step on the same day, still no edge
    assert all(len(ev) == 1 for ev in raw.events.values()) and raw.edges == []


def test_json_is_plain_and_in_the_new_alphabet():
    r = _run({"A": _steps(LEADER_DAYS), "B": _steps(_follow(1)), "C": _steps({})})
    j = r.as_json()
    assert j["market"] == "test" and len(j["days"]) == N
    assert {s["name"]: (s["leads"], s["follows"]) for s in j["sellers"]} == {"A": (1, 0), "B": (0, 1), "C": (0, 0)}
    text = j["edges"][0]["text"]
    assert "A dan keyin 6 marta" in text and "tasodifan kutilgani" in text
    for t in (text, j["note"]):
        assert to_new(t) == t
    assert "isbot emas" in j["note"]


def test_planted_leader_is_found_and_common_shocks_make_no_edge():
    base = synthetic.generate(seed=1, days=120, end=END)
    world = synthetic.plant_leadership(base, 1)
    sc = world.leadership[0]
    assert sc.kind == "price_leadership" and len(sc.members) == synthetic.LEADER_FOLLOWERS + 1
    res = bench.evaluate_leadership(world)
    assert res["leader_found"] == 1 and res["followers_found"] >= 2
    assert res["false_innocent"] == 0  # the dollar shock and the seasonal rise raise no edge on this seed


def test_planting_does_not_touch_the_base_world():
    base = synthetic.generate(seed=2, days=60, end=END, markets=8)
    prices = [lot.start_price for lot in base.lots]
    synthetic.plant_leadership(base, 2)
    assert [lot.start_price for lot in base.lots] == prices and base.leadership == []
