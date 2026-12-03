from datetime import date

import pytest

from ziyrak.market.screens import SignalDraft

pytestmark = pytest.mark.django_db
END = date(2026, 11, 30)


@pytest.fixture(autouse=True)
def _radar_dir(tmp_path, settings):
    settings.RADAR_DATA = tmp_path


@pytest.fixture
def seeded():
    from radar.management.commands.radar_seed import seed_world

    return seed_world(seed=7, days=110, end=END, markets=8)


def test_seed_then_scan_creates_signals_for_scenarios(seeded):
    from radar import models as m
    from radar.scan import scan_all

    res = scan_all()
    assert res["factor_ok"] and res["markets"] == 8
    kinds = {(s.market_id, s.kind) for s in m.Signal.objects.all()}
    for code, kind in [
        ("lpg", "parallel_price"), ("lpg", "supply_withholding"), ("cement_42", "price_rigidity"),
        ("sugar", "dominant_spike"), ("flour_1", "pass_through"), ("rebar", "parallel_price"),
    ]:
        assert (code, kind) in kinds
    assert not m.Signal.objects.filter(market_id="wheat").exists()
    assert all(s.synthetic for s in m.Signal.objects.all())
    rebar = m.Signal.objects.get(market_id="rebar", kind="parallel_price")
    assert rebar.evidence.get("groups") and rebar.sellers.count() >= 3
    assert rebar.law_refs == ["competition:19", "competition:29"]


def test_rescan_keeps_decisions_and_does_not_duplicate(seeded):
    from radar import models as m
    from radar.scan import scan_all

    scan_all()
    n = m.Signal.objects.count()
    sig = m.Signal.objects.get(market_id="lpg", kind="parallel_price")
    sig.decision, sig.note, sig.law_refs = "confirmed", "Tekşirildi", ["competition:19"]
    sig.save()
    scan_all()
    assert m.Signal.objects.count() == n
    sig.refresh_from_db()
    assert (sig.decision, sig.note, sig.law_refs) == ("confirmed", "Tekşirildi", ["competition:19"])


def test_import_retail_csv(tmp_path):
    from django.core.management import call_command

    from radar import models as m

    p = tmp_path / "r.csv"
    p.write_text(
        "at,mxik,seller_tin,seller_name,region,price,qty\n"
        "2026-11-02T12:00:00,SYN-flour_1,970000101,Namuna Dökon MÇJ 1,Toşkent,6500,1\n"
        "2026-11-02T12:05:00,SYN-unknown,970000102,Namuna Dökon MÇJ 2,Toşkent,6600,1\n",
        encoding="utf-8",
    )
    call_command("radar_import_retail", str(p))
    obs = m.RetailObs.objects.get()
    assert obs.market_id == "flour_1" and obs.synthetic


def test_explain_is_2026_alphabet():
    from radar.scan import explain
    from ziyrak.text.alifbo import to_new

    d = SignalDraft(
        "lpg", "supply_withholding", date(2026, 10, 1), date(2026, 10, 14), 0.8, ["A", "B"],
        {"volume_ratio": 0.55, "sell_through": 0.97, "index_rise": 0.12, "groups": {"g1": ["A", "B"]}},
    )
    text = explain(d)
    assert "55%" in text and "+12,0%" in text and "guruh" in text
    assert to_new(text) == text
    assert not any("Ѐ" <= ch <= "ӿ" for ch in text)


def test_a_real_draft_never_merges_into_a_history_signal(seeded):
    """A mixed market keeps its two sides apart: a real-part draft that overlaps a history signal of the same kind
    is a new signal, so it neither stretches the history window nor inherits the inspector's decision on it."""
    from radar import models as m
    from radar.scan import _upsert

    mk = m.Market.objects.get(code="lpg")
    old = m.Signal.objects.create(
        market=mk, kind="parallel_price", start=date(2026, 11, 1), end=date(2026, 11, 20), score=0.6,
        severity="medium", synthetic=True, decision="rejected", explanation="tarix",
    )
    draft = SignalDraft("lpg", "parallel_price", date(2026, 11, 18), date(2026, 11, 28), 0.7, [], {"region": "", "share": 0.8, "median_rise": 0.06})
    new = _upsert(mk, draft, {}, synthetic=False, template_only=True)
    old.refresh_from_db()
    assert new.id != old.id and not new.synthetic and new.decision == "pending"
    assert (old.start, old.end, old.decision) == (date(2026, 11, 1), date(2026, 11, 20), "rejected")
    # the same side still merges
    again = _upsert(mk, SignalDraft("lpg", "parallel_price", date(2026, 11, 25), date(2026, 11, 30), 0.7, [], {"region": "", "share": 0.8, "median_rise": 0.06}), {}, synthetic=False, template_only=True)
    assert again.id == new.id and again.end == date(2026, 11, 30)
