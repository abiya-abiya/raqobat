"""Synthetic history before real data: seeding, clearing, and the boundary guards of every analysis.

The "real" markets here are hand-made rows with synthetic=False. No network, no LLM."""

import json
from datetime import date, datetime, timedelta

import pytest
from django.core.management import call_command
from rest_framework.test import APIClient

from radar import history, leadership, replay, scan
from radar import models as m
from radar.store import ingest_deals, ingest_lots
from ziyrak.market import factors, synthetic
from ziyrak.market.schema import Deal, Lot

pytestmark = pytest.mark.django_db
FIRST = date(2026, 11, 23)  # a Monday: the first real day
REAL_DAYS = [FIRST + timedelta(days=i) for i in (0, 1, 2, 3, 4, 7, 8)]
CODES = ["lpg", "sugar", "cement_42", "rebar", "wheat"]


@pytest.fixture(autouse=True)
def _env(tmp_path, settings, monkeypatch):
    settings.RADAR_DATA = tmp_path
    folder = tmp_path / "fx" / "cbu"
    folder.mkdir(parents=True)
    rates, d, r = {}, date(2026, 1, 1), 12_000.0
    while d <= date(2026, 12, 31):
        r *= 1.0002
        rates[d.isoformat()] = round(r, 2)
        d += timedelta(days=1)
    (folder / "usd.json").write_text(json.dumps(rates))

    def no_network(url):
        raise AssertionError("tests never fetch rates")

    monkeypatch.setattr(factors, "_cbu_get", no_network)
    leadership._cache.clear()


def _lot(code, n, seller, day, price, contracts=40):
    return Lot(
        "uzex", f"R{code}{n}{day:%m%d}", synthetic.MARKETS[code][0], seller, "тонна", 1.0, price, contracts, "Ombor", day, "11:00-11:20",
        datetime.combine(day, datetime.min.time()),
    )


def make_real(code, sellers=6, price=8_000_000.0, volume=50, days=REAL_DAYS, deals=True):
    lots = [_lot(code, s, f"Haqiqiy Kompaniya {code}-{s}", d, price * (1 + 0.003 * s), volume) for d in days for s in range(sellers)]
    ingest_lots(lots)
    if deals:
        ingest_deals(
            [Deal(f"{code}{i}", f"c{code}{i}", synthetic.MARKETS[code][0], 100.0, "тонна", 100.0 * price, "внутренний", "", d) for i, d in enumerate(days)]
        )


def real_snapshot():
    lots = list(m.LotObs.objects.filter(synthetic=False).order_by("id").values_list("id", "lot_id", "day", "unit_price", "offered", "seller__name"))
    deals = list(m.DealRow.objects.filter(synthetic=False).order_by("id").values_list("id", "row_key", "day", "price", "qty"))
    sellers = list(m.Seller.objects.filter(synthetic=False).order_by("id").values_list("id", "name"))
    return lots, deals, sellers


@pytest.fixture
def real():
    for c in CODES:
        make_real(c)
    return real_snapshot()


def seed(**kw):
    kw.setdefault("days", 120)
    kw.setdefault("plant", 3)
    return history.seed_history(**kw)


# ------------------------------------------------------------ seeding and clearing


def test_seed_puts_history_before_the_first_real_day_with_invented_sellers_only(real):
    out = seed()
    assert out["markets"] == len(CODES) and out["rates_ok"] and len(out["planted"]) == 3
    for code in CODES:
        mk = m.Market.objects.get(code=code)
        b = history.boundary(mk)
        assert b["real_from"] == FIRST and b["synthetic_until"] == date(2026, 11, 20)
        hist = history._history_lots(mk)
        assert hist.count() > 400 and hist.filter(day__gte=FIRST).count() == 0
        assert not hist.exclude(seller__name__startswith="Namuna ").exists()
        assert all(s.synthetic and s.tin.startswith("9") for s in m.Seller.objects.filter(lots__in=hist).distinct())
        assert hist.values("day").distinct().count() == 120
        assert history._history_deals(mk).count() > 300
    # an invented price level arrives at the real one
    mk = m.Market.objects.get(code="lpg")
    last = history._history_lots(mk).filter(day=date(2026, 11, 20))
    mean = sum(x.unit_price for x in last) / last.count()
    assert abs(mean / m.LotObs.objects.filter(market=mk, synthetic=False).first().unit_price - 1) < 0.1


def test_real_rows_survive_seeding_reseeding_and_clearing(real):
    seed()
    assert real_snapshot() == real
    first = (m.LotObs.objects.filter(synthetic=True).count(), m.Seller.objects.filter(synthetic=True).count())
    seed()  # idempotent: replaces the history
    assert real_snapshot() == real
    assert (m.LotObs.objects.filter(synthetic=True).count(), m.Seller.objects.filter(synthetic=True).count()) == first
    seed(seed=99)
    assert real_snapshot() == real
    out = history.clear_history()
    assert out["lots"] > 0 and out["deals"] > 0 and out["sellers"] > 0
    assert real_snapshot() == real
    assert not m.LotObs.objects.filter(synthetic=True).exists() and not m.DealRow.objects.filter(synthetic=True).exists()
    assert not m.Seller.objects.filter(synthetic=True).exists()
    assert history.boundary(m.Market.objects.get(code="lpg")) is None


def test_clear_keeps_other_synthetic_data_and_real_signals(real):
    from radar.management.commands.radar_seed import seed_world

    seed_world(seed=1, days=30, end=date(2026, 11, 20), markets=3)  # a fully synthetic world elsewhere: no HIS- rows
    world_lots = m.LotObs.objects.filter(synthetic=True).count()
    mk = m.Market.objects.get(code="lpg")
    keep = m.Signal.objects.create(market=mk, kind="parallel_price", start=FIRST, end=FIRST, score=0.5, severity="medium", synthetic=False)
    seed()
    history.clear_history()
    assert m.LotObs.objects.filter(synthetic=True).count() == world_lots
    assert m.Signal.objects.filter(id=keep.id).exists()


def test_one_market_and_planted_choice_is_stable(real):
    a = seed(plant=2)
    history.clear_history()
    b = seed(plant=2, code="lpg")
    assert b["markets"] == 1
    assert history.boundary(m.Market.objects.get(code="lpg")) and not history.boundary(m.Market.objects.get(code="sugar"))
    assert set(b["planted"]) <= set(a["planted"])  # the same markets are planted with or without --market


def test_a_market_without_real_rows_gets_no_history():
    ingest_lots([Lot("synthetic", "S1", synthetic.MARKETS["lpg"][0], "Namuna X MÇJ 1", "тонна", 1.0, 8e6, 10, "w", FIRST, "w", datetime(2026, 11, 23), True)])
    assert seed()["markets"] == 0


def test_one_odd_row_does_not_set_the_history_level():
    """Real exchange rows carry odd ones (a unit typed wrong, a huge lot at a token price). The history is built
    backward from the real level, so that level must follow the typical row, not a volume-weighted outlier."""
    price = 3_600.0
    days = REAL_DAYS[:3]
    deals = [Deal(f"e{i}{d:%d}", f"c{i}{d:%d}", synthetic.MARKETS["sugar"][0], 1_000.0, "тонна", 1_000.0 * price * (1 + 0.01 * i), "внутренний", "", d) for d in days for i in range(5)]
    deals.append(Deal("odd", "codd", synthetic.MARKETS["sugar"][0], 11_576_944.0, "тонна", 11_576_944.0 * 133.0, "внутренний", "", days[1]))
    ingest_deals(deals)
    p = history.profile_of(m.Market.objects.get(code="sugar"))
    assert price * 0.95 < p.level < price * 1.1
    assert p.daily_offered < 20_000  # the odd 11.6 million is not the market's daily volume

    lots = [_lot("lpg", s, f"Haqiqiy Kompaniya lpg-{s}", d, 8_000_000.0, 50) for d in days for s in range(5)]
    lots.append(_lot("lpg", 9, "Haqiqiy Kompaniya lpg-9", days[0], 80_000.0, 5_000))  # 100x lower, 100x the volume
    ingest_lots(lots)
    assert 7_500_000 < history.profile_of(m.Market.objects.get(code="lpg")).level < 8_500_000


def test_command_seeds_rescans_and_calls_no_llm(real, monkeypatch, capsys):
    from core import services

    monkeypatch.setattr(services, "get_llm", lambda: (_ for _ in ()).throw(AssertionError("no LLM allowed")))
    call_command("radar_seed_history", "--days", "120", "--plant", "3")
    assert m.LotObs.objects.filter(synthetic=True).exists() and m.Signal.objects.filter(synthetic=True).exists()
    assert real_snapshot() == real
    call_command("radar_seed_history", "--days", "100", "--plant", "3", "--market", "lpg")
    assert history._history_lots(m.Market.objects.get(code="lpg")).values("day").distinct().count() == 100
    call_command("radar_seed_history", "--clear")
    assert not m.LotObs.objects.filter(synthetic=True).exists() and not m.Signal.objects.filter(synthetic=True).exists()
    assert real_snapshot() == real


def test_seed_without_rates_still_works_and_says_so(real, monkeypatch, tmp_path):
    (tmp_path / "fx" / "cbu" / "usd.json").unlink()
    monkeypatch.setattr(factors, "_cbu_get", lambda url: (_ for _ in ()).throw(OSError("offline")))
    out = seed()
    assert out["rates_ok"] is False and out["lots"] > 0


# ------------------------------------------------------------ scan: separate segments




def test_planted_scenarios_raise_synthetic_signals_that_stay_on_their_side(real):
    out = seed(plant=5)
    scan.scan_all(template_only=True)
    planted = set(out["planted"])
    assert planted
    sigs = list(m.Signal.objects.prefetch_related("sellers"))
    assert any(s.market_id in planted and s.synthetic for s in sigs)
    for s in sigs:
        b = history.boundary(s.market)
        assert b is not None
        side_syn = s.end < b["real_from"]
        assert side_syn or s.start >= b["real_from"], "a signal straddles the boundary"
        if side_syn:
            assert s.synthetic
            assert all(x.synthetic and x.name.startswith("Namuna ") for x in s.sellers.all())
        else:
            assert not any(x.name.startswith("Namuna ") for x in s.sellers.all())
    # nothing real is named in a synthetic signal
    assert not m.Signal.objects.filter(synthetic=True, sellers__synthetic=False).exists()


def test_synthetic_signals_never_go_to_the_llm(real, monkeypatch):
    calls = []

    class Live:
        def explain_signal(self, *a, **k):
            calls.append(1)
            return "LLM"

    from core import services

    seed(plant=5)
    monkeypatch.setattr(services, "get_llm", lambda: Live())
    scan.scan_all()
    assert not calls and m.Signal.objects.filter(synthetic=True).exists()


def test_boundary_level_gap_and_new_sellers_make_no_signal():
    """History flat at 100 with five invented sellers, real data flat at 130 with five real ones."""
    code = "lpg"
    name = synthetic.MARKETS[code][0]
    hist_days = synthetic.trading_days(80, date(2026, 11, 20))
    lots = []
    for d in hist_days:
        for s in range(5):
            lots.append(Lot("synthetic", f"{history.LOT_PREFIX}t-{s}", name, f"Namuna Savdo MÇJ {s + 100}", "тонна", 1.0, 100.0, 40, "w", d, "w", datetime.combine(d, datetime.min.time()), True))
    ingest_lots(lots)
    make_real(code, sellers=5, price=130.0, volume=20)  # a +30% gap and half the volume
    mk = m.Market.objects.get(code=code)
    assert history.boundary(mk) == {"synthetic_until": date(2026, 11, 20), "real_from": FIRST}
    scan.scan_market(code)
    assert not m.Signal.objects.filter(market=mk).exists()
    segs = scan.segments(mk, 200, full_history=True)
    assert [s.part for s in segs] == ["synthetic", "real"] and segs[0].days[-1] < FIRST <= segs[1].days[0]
    assert set(segs[0].panel.sellers).isdisjoint(segs[1].panel.sellers)


def test_replay_events_and_alerts_do_not_cross_the_boundary():
    code = "lpg"
    name = synthetic.MARKETS[code][0]
    hist_days = synthetic.trading_days(30, date(2026, 11, 20))
    lots = [
        Lot("synthetic", f"{history.LOT_PREFIX}t-{s}", name, f"Namuna Savdo MÇJ {s + 100}", "тонна", 1.0, 100.0, 40, "w", d, "w", datetime.combine(d, datetime.min.time()), True)
        for d in hist_days
        for s in range(5)
    ]
    ingest_lots(lots)
    make_real(code, sellers=5, price=130.0, volume=10)
    mk = m.Market.objects.get(code=code)
    days = scan._days(mk, 60)
    frames = replay.market_frames(mk, days)
    bound = history.boundary(mk)
    cut = replay.cut_for(days, bound)
    assert cut == len(hist_days)
    blended = replay.day_events(frames)
    guarded = replay.day_events(frames, False, cut)
    assert any(e["day"] == FIRST for e in blended)  # the level gap would look like an event
    assert not any(e["day"] == FIRST for e in guarded)
    assert guarded == [] or all(e["day"] != FIRST for e in guarded)
    # alerts: the harm counter stays zero over the synthetic days and counts nothing across
    from radar import harm_api

    rates = [12_000.0] * len(days)
    t = harm_api.track(code, frames, blended, None, rates, 0.3, "t", cut)
    assert t["cumulative"][:cut] == [0] * cut and t["boundary"] == cut


# ------------------------------------------------------------ the API


def test_overview_counts_sellers_without_the_invented_history(real):
    """The header's seller count is the market as it is: history ("Namuna") and simulated sellers are not counted."""
    before = APIClient().get("/api/radar/overview").json()["totals"]["sellers"]
    seed()
    assert m.Seller.objects.filter(synthetic=True).exists()
    assert APIClient().get("/api/radar/overview").json()["totals"]["sellers"] == before == m.Seller.objects.filter(synthetic=False).count()


def test_api_carries_the_boundary_and_each_analysis_stays_on_one_side(real):
    seed(plant=5)
    scan.scan_all(template_only=True)
    api = APIClient()
    ov = api.get("/api/radar/overview").json()
    row = next(r for r in ov["markets"] if r["code"] == "lpg")
    assert row["history"] == {"synthetic_until": "2026-11-20", "real_from": "2026-11-23"}
    assert 0.8 < row["synthetic_share"] < 1.0  # the share of synthetic lots stays meaningful

    d = api.get("/api/radar/markets/lpg?days=120").json()
    assert d["history"]["real_from"] == "2026-11-23"
    assert d["days"][0] < "2026-11-23" <= d["days"][-1]
    names = {s["name"]: s["synthetic"] for s in d["sellers"]}
    assert any(n.startswith("Namuna") and syn for n, syn in names.items()) and any(n.startswith("Haqiqiy") and not syn for n, syn in names.items())

    rp = api.get("/api/radar/replay/lpg?days=120").json()
    assert rp["history"]["real_from"] == "2026-11-23"
    assert rp["harm"]["boundary"] == rp["days"].index("2026-11-23")
    assert not rp["synthetic"]  # its real part is real
    by_id = {s["id"]: s["name"] for s in rp["sellers"]}
    for e in rp["events"]:
        side = [by_id[i].startswith("Namuna") for i in e["sellers"]]
        assert len(set(side)) <= 1, "an event mixes invented and real sellers"
        assert side[0] == (e["day"] < "2026-11-23") if side else True

    wall = api.get("/api/radar/replay?days=120").json()
    assert next(t for t in wall["markets"] if t["code"] == "lpg")["history"]["real_from"] == "2026-11-23"

    im = api.get("/api/radar/markets/lpg/imhof?days=120").json()
    assert [p["part"] for p in im["parts"]] == ["synthetic", "real"] and im["history"] and not im["synthetic"]
    assert len(im["days"]) == 120 and im["parts"][1]["from"] == im["days"].index("2026-11-23")
    cut = im["parts"][1]["from"]
    assert all(p is None for p in im["probability"][cut:])  # a week of real data has no baseline of its own
    for a in im["alarms"]:
        assert (a["end"] < "2026-11-23") or (a["start"] >= "2026-11-23")


def test_leadership_never_joins_invented_and_real_sellers(real):
    seed(plant=6)
    api = APIClient()
    for code in CODES:
        for part in (None, "real", "synthetic"):
            r = api.get(f"/api/radar/markets/{code}/leaders" + (f"?part={part}" if part else ""))
            if r.status_code == 404:
                continue
            d = r.json()
            for e in d["edges"]:
                assert e["leader"].startswith("Namuna") == e["follower"].startswith("Namuna") == d["synthetic"]
            if part == "real":
                assert d["synthetic"] is False and not d["edges"]  # a week of real data
            if part == "synthetic":
                assert d["synthetic"] is True and d["part"] == "synthetic"
    planted = [c for c, k in seed(plant=6)["planted"].items() if k == "leader"]
    for code in planted:
        d = api.get(f"/api/radar/markets/{code}/leaders").json()
        assert d["part"] == "synthetic" and d["synthetic"] and d["edges"] and d["history"]["real_from"] == "2026-11-23"


def test_harm_is_one_part_and_says_which(real):
    seed(plant=5)
    scan.scan_all(template_only=True)
    mk = m.Market.objects.get(code="lpg")
    from radar import harm_api

    res = harm_api.market_harm(mk)
    if res:
        assert res["part"] in ("synthetic", "real") and res["synthetic"] == (res["part"] == "synthetic")
    # no real price signal exists, so a harm figure can only come from the history
    assert not m.Signal.objects.filter(market=mk, synthetic=False).exists()
    d = APIClient().get("/api/radar/markets/lpg?days=120").json()
    assert d["harm"] is None or d["harm"]["synthetic"] is True


def test_cartels_and_structure_see_only_the_real_part(real):
    from radar.cartels import day_prices, market_cartels
    from radar.structure import market_structure

    seed()
    mk = m.Market.objects.get(code="lpg")
    st = market_structure(mk, 30)
    assert st["days"][0] >= FIRST and not any(s["name"].startswith("Namuna") for s in st["sellers"])
    dlist, prices = day_prices(mk, 30)
    assert dlist[0] >= FIRST
    for g in market_cartels(mk, 30):
        assert not any(x["name"].startswith("Namuna") for x in g["members"])


def test_a_deals_only_market_takes_its_sellers_from_the_history(real):
    """UZEX lists no live lots for some markets, only deals. Their "now" analyses then fall back to the history,
    and say so, instead of showing a market with no sellers on the board."""
    from radar.cartels import day_prices
    from radar.structure import market_structure

    m.LotObs.objects.filter(market_id="rebar", synthetic=False).delete()
    seed()
    mk = m.Market.objects.get(code="rebar")
    b = history.boundary(mk)
    st = market_structure(mk, 30)
    assert st["history"] and st["sellers"] and all(s["name"].startswith("Namuna") for s in st["sellers"])
    assert st["days"][-1] <= b["synthetic_until"]
    assert day_prices(mk, 30)[0]

    api = APIClient()
    facts = api.get("/api/radar/entities/market/rebar").json()["facts"]
    assert facts[0]["value"] == str(len(st["sellers"])) and facts[0]["source"].startswith("Sintetik tarix")
    assert len(api.get("/api/radar/entities/market/rebar/expand/sellers").json()["items"]) == len(st["sellers"])
    # its real deals make it a real market, not a "fully synthetic" one
    row = next(r for r in api.get("/api/radar/overview").json()["markets"] if r["code"] == "rebar")
    assert 0 < row["synthetic_share"] < 1
    assert api.get("/api/radar/entities/market/rebar").json()["synthetic"] is False
    # the data dialog counts collected rows only, not the invented history
    data = api.get("/api/radar/backfill").json()["data"]
    assert data["lots"]["first"] >= FIRST.isoformat() and data["deals"]["first"] >= FIRST.isoformat()
    # a market with real lots keeps to its real part
    assert not market_structure(m.Market.objects.get(code="lpg"), 30)["history"]


def test_a_history_seller_card_shows_its_market(real):
    """Signals of the history name invented sellers. When the market's real part has lots, its "now" structure has
    only real sellers, yet the seller's own card must still show the market it sold in, marked as history."""
    seed()
    mk = m.Market.objects.get(code="lpg")
    seller = m.Seller.objects.filter(synthetic=True, lots__market=mk).first()
    api = APIClient()
    e = api.get(f"/api/radar/entities/seller/{seller.id}").json()
    count = next(f for f in e["facts"] if f["label"] == "Bozorlar soni")
    assert int(count["value"]) >= 1
    share = next(f for f in e["facts"] if f["label"].startswith("Uluş:") and mk.title in f["label"])
    assert share["source"].startswith("Sintetik lotlar")
    refs = [x["ref"] for x in api.get(f"/api/radar/entities/seller/{seller.id}/expand/markets").json()["items"]]
    assert "lpg" in refs
    # the market's own "now" list stays real
    assert not any(x["title"].startswith("Namuna") for x in api.get("/api/radar/entities/market/lpg/expand/sellers").json()["items"])


def test_ordinary_markets_are_unchanged():
    from radar.management.commands.radar_seed import seed_world

    seed_world(seed=1, days=60, end=date(2026, 11, 20), markets=3)
    mk = m.Market.objects.filter(lots__isnull=False).first()
    assert history.boundary(mk) is None
    segs = scan.segments(mk, 60)
    assert len(segs) == 1 and segs[0].part == "plain" and segs[0].synthetic and not segs[0].mixed
    d = APIClient().get(f"/api/radar/markets/{mk.code}").json()
    assert d["history"] is None
