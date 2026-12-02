from datetime import date

from ziyrak.market import synthetic
from ziyrak.market.groups import affiliation_groups
from ziyrak.market.schema import RegistryRow

END = date(2026, 11, 30)


def test_affiliation_groups_union_find():
    rows = [
        RegistryRow("1", "A", "D1", ("F1",), "X1"),
        RegistryRow("2", "B", "D1", ("F2",), "X2"),
        RegistryRow("3", "C", "D3", ("F2",), "X3"),  # joins A-B through founder F2
        RegistryRow("4", "D", "D4", ("F4",), "X4"),
        RegistryRow("5", "E", "D5", ("F5",), "X4"),  # shares an address with D
        RegistryRow("6", "F", "D6", ("F6",), "X6"),
    ]
    g = affiliation_groups(rows)
    assert g["A"] == g["B"] == g["C"]
    assert g["D"] == g["E"] != g["A"]
    assert "F" not in g


def test_generate_is_deterministic_and_synthetic():
    a = synthetic.generate(seed=3, days=40, end=END, markets=8)
    b = synthetic.generate(seed=3, days=40, end=END, markets=8)
    assert [l.start_price for l in a.lots[:50]] == [l.start_price for l in b.lots[:50]]
    assert all(l.synthetic and l.seller.startswith("Namuna") for l in a.lots)
    assert all(d.synthetic for d in a.deals)
    assert all(r.synthetic and r.mxik.startswith("SYN-") for r in a.retail)
    assert all(r.tin.startswith("9") for r in a.registry)
    assert len(a.days) == 40 and all(d.weekday() < 5 for d in a.days)


def test_generate_plants_every_scenario_kind():
    w = synthetic.generate(seed=7, days=120, end=END)
    kinds = {s.kind for s in w.scenarios}
    assert kinds == {"parallel_price", "supply_withholding", "price_rigidity", "dominant_spike", "pass_through"}
    assert {s.kind for s in w.innocent} >= {"seasonal", "fx_shock"}


def test_rebar_cartel_members_are_affiliated():
    w = synthetic.generate(seed=7, days=120, end=END)
    rebar = next(s for s in w.scenarios if s.market == "rebar")
    groups = affiliation_groups(w.registry)
    a, b = rebar.params["affiliated"]
    assert groups[a] == groups[b]


def test_usd_shock_is_in_the_rates():
    w = synthetic.generate(seed=7, days=120, end=END)
    first, last = w.usd[w.days[0]], w.usd[w.days[-1]]
    assert last / first > 1.08


def test_inject_collusion_shapes_a_joint_jump():
    days = synthetic.trading_days(20, END)
    lots = synthetic.inject_collusion("lpg", "Сжиженный газ", 8_000_000, days, members=4)
    assert len({l.seller for l in lots}) == 4 and len(lots) == 60
    early = [l.start_price for l in lots if l.trade_day == days[-15]]
    late = [l.start_price for l in lots if l.trade_day == days[-1]]
    assert min(late) > max(early) * 1.1
    assert all(l.source == "simulation" and l.synthetic for l in lots)
