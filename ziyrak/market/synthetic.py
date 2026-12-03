"""A synthetic market world with planted, known scenarios: the radar's test bench and demo data.

Everything here is invented and marked synthetic: seller names start with "Namuna", tax ids with 9,
retail lines use MXIK codes "SYN-<market>". Prices follow a common random walk per market plus the
USD factor (by the market's fx_beta), with seller premiums and small daily noise. Scenarios are
planted on top; "innocent" events (a currency shock, a slow seasonal rise) must not raise signals.
"""

from __future__ import annotations

import random
from dataclasses import dataclass, field, replace
from datetime import date, datetime, time, timedelta

from . import catalog
from .schema import Deal, Lot, RegistryRow, RetailRow

# market code -> (sample product name as UZEX writes it, typical price per tonne in UZS)
MARKETS: dict[str, tuple[str, float]] = {
    "lpg": ("Сжиженный газ", 8_100_000),
    "cement_42": ("Портландцемент II/А-И 42,5 Н (навал)", 640_000),
    "sugar": ("Сахар-песок", 11_200_000),
    "flour_1": ("Мука пшеничная 1 сорт", 4_200_000),
    "rebar": ("Арматура 12 ст 35 ГС мерной длины", 8_300_000),
    "wheat": ("Пшеница 3 класс", 3_050_000),
    "sunflower_oil": ("Масло подсолнечное рафинированное", 18_500_000),
    "polyethylene": ("Полиэтилен высокого давления", 16_000_000),
    "diesel": ("Дизельное топливо ЕВРО-Л К-4", 12_900_000),
    "cement_32": ("Портландцемент II/А-И 32,5 Н (навал)", 590_000),
    "coal": ("Уголь 2 БР", 520_000),
    "urea": ("Карбамид «Б» (в мешках)", 3_100_000),
    "ammophos": ("Аммофос 46:11 (в мешках)", 5_600_000),
    "ammonium_nitrate": ("Аммиачная селитра «Б» (в мешках)", 3_800_000),
    "steel_pipe": ("Труба стальная 76х4мм", 9_400_000),
    "cottonseed_oil": ("Масло хлопковое рафинированное", 15_800_000),
    "flour_top": ("Мука пшеничная высший сорт", 4_700_000),
    "maize": ("Кукуруза", 2_900_000),
    "polypropylene": ("Полипропилен", 15_200_000),
    "sulfur": ("Сера техническая", 1_400_000),
    "bran": ("Отруби пшеничные", 2_200_000),
    "gasoline_92": ("Бензин АИ-92", 11_900_000),
    "cotton_fiber": ("Хлопковое волокно средневолокнистое 1 сорт", 21_000_000),
    "soda": ("Сода кальцинированная", 4_300_000),
}
SCENARIO_MARKETS = ["lpg", "cement_42", "sugar", "flour_1", "rebar", "wheat", "sunflower_oil", "polyethylene"]
RETAIL_MARKETS = ["flour_1", "sugar", "sunflower_oil", "lpg"]
REGIONS = ["Toşkent", "Samarqand", "Farğona", "Buxoro", "Namangan", "Andijon"]
NAME_WORDS = ["Savdo", "Sanoat", "Baraka", "Barqaror", "Yulduz", "Tong", "Nur", "Ishonç", "Omad", "Zamin", "Vodiy", "Saxovat"]
USD_START = 12_000.0
FX_SHOCK = 0.12


@dataclass(frozen=True)
class Scenario:
    name: str
    market: str
    kind: str
    members: list[str]
    start_day: int
    params: dict = field(default_factory=dict)


@dataclass
class World:
    lots: list[Lot]
    deals: list[Deal]
    retail: list[RetailRow]
    registry: list[RegistryRow]
    scenarios: list[Scenario]
    innocent: list[Scenario]
    days: list[date]
    usd: dict[date, float]
    # market code -> per trading day, what buyers paid above the price without the planted collusion,
    # in UZS per unit, averaged over the day's lots (0 where nothing was planted). The harm benchmark's truth.
    overcharge: dict[str, list[float]] = field(default_factory=dict)
    leadership: list[Scenario] = field(default_factory=list)  # filled by plant_leadership only


def trading_days(n: int, end: date) -> list[date]:
    out: list[date] = []
    d = end
    while len(out) < n:
        if d.weekday() < 5:
            out.append(d)
        d -= timedelta(days=1)
    return out[::-1]


def _ramp(i: int, start: int, length: int, size: float) -> float:
    """1 before `start`, 1+size after start+length, linear between."""
    if i < start:
        return 1.0
    return 1.0 + size * min(1.0, (i - start + 1) / max(1, length))


def generate(seed: int = 7, days: int = 120, end: date | None = None, markets: int = 24) -> World:
    rng = random.Random(seed)
    end = end or (date.today() - timedelta(days=1))
    dlist = trading_days(days, end)
    n = len(dlist)
    defs = {m.code: m for m in catalog.load()}
    codes = [c for c in SCENARIO_MARKETS if c in MARKETS][: max(1, markets)]
    codes += [c for c in MARKETS if c not in codes][: max(0, markets - len(codes))]

    # the dollar: a quiet walk with an innocent shock of +12% over five days at 60% of the period
    shock_at = int(n * 0.6)
    usd, rate = {}, USD_START
    for i, d in enumerate(dlist):
        rate *= 1 + rng.gauss(0, 0.0012) + (FX_SHOCK / 5 if shock_at <= i < shock_at + 5 else 0)
        usd[d] = rate
    fx = [usd[d] / USD_START for d in dlist]

    lots: list[Lot] = []
    deals: list[Deal] = []
    retail: list[RetailRow] = []
    registry: list[RegistryRow] = []
    scenarios: list[Scenario] = []
    innocent: list[Scenario] = []
    overcharge: dict[str, list[float]] = {}
    used_names: set[str] = set()
    deal_no = 0

    def name() -> str:
        while True:
            cand = f"Namuna {rng.choice(NAME_WORDS)} MÇJ {rng.randint(1, 99)}"
            if cand not in used_names:
                used_names.add(cand)
                return cand

    for code in codes:
        product, base = MARKETS[code]
        beta = defs[code].fx_beta if code in defs else 0.3
        k = {"lpg": 8, "rebar": 5, "sugar": 4, "cement_42": 6, "flour_1": 6}.get(code, rng.randint(3, 8))
        sellers = [name() for _ in range(k)]
        premium = {s: rng.uniform(0.94, 1.08) for s in sellers}
        capacity = {s: rng.randint(20, 80) for s in sellers}
        price_mult = {s: [1.0] * n for s in sellers}
        vol_mult = {s: [1.0] * n for s in sellers}
        through = [rng.uniform(0.62, 0.85) for _ in range(n)]
        converge: tuple[int, float] | None = None
        retail_stuck: set[str] = set()
        wholesale_drop: tuple[int, float] | None = None

        if code == "lpg":  # the shape of the public propane case: price +27%, volume -35%
            start = n - 50
            members = sellers[:6]
            for s in members:
                price_mult[s] = [_ramp(i, start, 10, 0.27) for i in range(n)]
                vol_mult[s] = [0.5 if i >= start else 1.0 for i in range(n)]
            for i in range(start, n):
                through[i] = rng.uniform(0.96, 1.0)
            scenarios += [
                Scenario("propan", code, "parallel_price", members, start, {"rise": 0.27}),
                Scenario("propan", code, "supply_withholding", members, start, {"volume": -0.5}),
            ]
        elif code == "cement_42":
            start = n - 40
            for s in sellers:
                premium[s] = rng.choice([0.86, 0.92, 1.0, 1.08, 1.14])
            level = round(sum(premium.values()) / len(premium) * 1.08, 3)  # one agreed price, 8% over the old mean
            converge = (start, level)
            scenarios.append(Scenario("sement", code, "price_rigidity", list(sellers), start, {"level": level}))
        elif code == "sugar":
            start = n - 35
            big = sellers[0]
            capacity[big] = 300
            price_mult[big] = [_ramp(i, start, 8, 0.18) for i in range(n)]
            scenarios.append(Scenario("şakar", code, "dominant_spike", [big], start, {"rise": 0.18, "share": 0.7}))
        elif code == "flour_1":
            start = n - 45
            wholesale_drop = (start, -0.12)
            retail_stuck = {"Toşkent", "Samarqand"}
            scenarios.append(Scenario("un", code, "pass_through", [], start, {"regions": sorted(retail_stuck)}))
        elif code == "rebar":
            start = n - 30
            members = sellers[:4]
            for s in members:
                price_mult[s] = [_ramp(i, start, 4, 0.12) for i in range(n)]
            scenarios.append(Scenario("armatura", code, "parallel_price", members, start, {"rise": 0.12, "affiliated": members[:2]}))
        elif code == "wheat":  # innocent: a slow seasonal rise of 7% over 25 days
            start = n - 60
            for s in sellers:
                price_mult[s] = [_ramp(i, start, 25, 0.07) for i in range(n)]
            innocent.append(Scenario("mavsum", code, "seasonal", list(sellers), start, {"rise": 0.07}))
        if beta >= 0.6:
            innocent.append(Scenario("kurs", code, "fx_shock", list(sellers), shock_at, {"usd": FX_SHOCK}))

        # the market's common walk
        walk, level = [], 1.0
        for i in range(n):
            level *= 1 + rng.gauss(0, 0.006)
            if wholesale_drop and i == wholesale_drop[0]:
                level *= 1 + wholesale_drop[1]
            walk.append(level)

        index = [0.0] * n
        true_over = [0.0] * n
        level_ref = [0.0] * n
        for i, d in enumerate(dlist):
            day_value = day_qty = day_over = 0.0
            for s in sellers:
                if rng.random() > 0.9:
                    continue  # a seller skips some days
                if converge and i >= converge[0]:
                    p = base * walk[i] * converge[1] * (1 + rng.gauss(0, 0.0008))
                else:
                    p = base * walk[i] * premium[s] * price_mult[s][i] * (1 + rng.gauss(0, 0.004))
                p *= fx[i] ** beta
                # the same lot without the planted collusion (a seasonal rise is innocent: it stays in the price)
                if converge and i >= converge[0]:
                    cf = p * premium[s] / converge[1]
                elif code == "wheat":
                    cf = p
                else:
                    cf = p / price_mult[s][i]
                contracts = max(1, int(capacity[s] * vol_mult[s][i] * rng.uniform(0.9, 1.1)))
                lots.append(
                    Lot(
                        source="synthetic", lot_id=f"S{code[:6]}{len(lots)}", product=product, seller=s, unit="тонна",
                        volume=1.0, start_price=round(p, -2), contracts=contracts, warehouse="Namuna ombor",
                        trade_day=d, trade_window="11:00-11:20", observed_at=datetime.combine(d, time(10, 0)),
                        synthetic=True,
                    )
                )
                day_value += p * contracts
                day_qty += contracts
                day_over += (p - cf) * contracts
            true_over[i] = day_over / day_qty if day_qty else 0.0
            index[i] = day_value / day_qty if day_qty else (index[i - 1] if i else base)
            # the cost a shop sees: the market's level, not who happened to trade that day
            mults = [converge[1] if converge and i >= converge[0] else premium[s] * price_mult[s][i] for s in sellers]
            level_ref[i] = base * walk[i] * (sum(mults) / len(mults)) * fx[i] ** beta
            sold = day_qty * through[i]
            for part in (0.5, 0.3, 0.2):
                q = round(sold * part, 1)
                if q <= 0:
                    continue
                deal_no += 1
                deals.append(
                    Deal(str(deal_no), f"9{deal_no:06d}", product, q, "тонна", round(q * index[i] * rng.uniform(1.0, 1.03), -2),
                         "внутренний", "", d, synthetic=True)
                )

        overcharge[code] = true_over
        if code in RETAIL_MARKETS:
            for region in REGIONS:
                lag = rng.randint(3, 6)
                markup = rng.uniform(1.25, 1.4)
                shops = [f"Namuna Dökon MÇJ {region[:3]}{j}" for j in range(1, 4)]
                for i, d in enumerate(dlist):
                    ref = level_ref[max(0, i - lag)]
                    if region in retail_stuck and wholesale_drop and i >= wholesale_drop[0]:
                        k0 = wholesale_drop[0] - 1  # stuck at the old cost, though still passing on the dollar
                        ref = level_ref[k0] * (fx[max(0, i - lag)] / fx[k0]) ** beta
                    for j, shop in enumerate(shops):
                        retail.append(
                            RetailRow(
                                at=datetime.combine(d, time(12, j)), mxik=f"SYN-{code}", seller_tin=f"97{REGIONS.index(region):05d}{j:02d}",
                                seller_name=shop, region=region, price=round(ref * markup * (1 + rng.gauss(0, 0.005)), -2), qty=1,
                            )
                        )

        affiliated = set()
        for sc in scenarios:
            if sc.market == code and sc.params.get("affiliated"):
                affiliated.update(sc.params["affiliated"])
        for j, s in enumerate(sellers):
            director = "D-shared-" + code if s in affiliated else f"D-{code}-{j}"
            registry.append(RegistryRow(f"9{len(registry):08d}", s, director, (f"F-{code}-{j}",), f"A-{code}-{j}"))

    # a decoy pair in a quiet market shares an address: affiliation alone must not create a signal
    quiet = [r for r in registry if r.name not in {m for sc in scenarios for m in sc.members}]
    if len(quiet) >= 2:
        a, b = quiet[-1], quiet[-2]
        registry = [r for r in registry if r.name not in (a.name, b.name)]
        registry += [RegistryRow(a.tin, a.name, a.director_id, a.founder_ids, "A-decoy"), RegistryRow(b.tin, b.name, b.director_id, b.founder_ids, "A-decoy")]

    return World(lots, deals, retail, registry, scenarios, innocent, dlist, usd, overcharge)


def inject_collusion(
    market: str,
    product: str,
    base_price: float,
    days: list[date],
    members: int = 4,
    jump: float = 0.14,
    contracts: int = 40,
    cut: float = 0.5,
) -> list[Lot]:
    """Lots of `members` invented sellers over the last 15 trading days: ten calm days, then a joint
    jump with volumes cut to `cut`. Used by the live demo; the caller stores them as simulated rows."""
    rng = random.Random(f"{market}-{len(days)}-{members}")
    window = days[-15:]
    out = []
    for m in range(1, members + 1):
        seller = f"Simulyatsiya Savdo MÇJ {m}"
        for i, d in enumerate(window):
            hot = i >= len(window) - 5
            price = base_price * (1 + jump if hot else 1) * (1 + rng.gauss(0, 0.004))
            out.append(
                Lot(
                    source="simulation", lot_id=f"SIM-{market}-{m}-{d.isoformat()}", product=product, seller=seller, unit="тонна",
                    volume=1.0, start_price=round(price, -2), contracts=max(1, round(contracts * cut)) if hot else contracts, warehouse="Simulyatsiya ombori",
                    trade_day=d, trade_window="11:00-11:20", observed_at=datetime.combine(d, time(10, 0)), synthetic=True,
                )
            )
    return out


LEADER_MARKETS = ["polyethylene", "coal", "urea", "ammophos", "steel_pipe", "maize", "polypropylene"]
LEADER_FOLLOWERS = 3


def plant_leadership(world: World, seed: int = 0) -> World:
    """A copy of `world` with one planted price leader: in a market with no other scenario one seller moves its
    price in steps of 4-8% every 9+ trading days and three others copy each step 1 or 2 days later, by about the
    same size. Opt-in and separate from `generate`, so the existing worlds, seeds and benchmark do not change.
    The new Scenario (kind "price_leadership", members = leader first, then followers) is in `leadership`."""
    rng = random.Random(f"leadership-{seed}")
    busy = {sc.market for sc in world.scenarios + world.innocent}
    code_of = {lot.product: catalog.classify(lot.product).code for lot in world.lots}
    sellers: dict[str, list[str]] = {}
    for lot in world.lots:
        sellers.setdefault(code_of[lot.product], [])
        if lot.seller not in sellers[code_of[lot.product]]:
            sellers[code_of[lot.product]].append(lot.seller)
    pick = next((c for c in LEADER_MARKETS if c in sellers and c not in busy and len(sellers[c]) >= LEADER_FOLLOWERS + 2), None)
    if pick is None:
        return world
    n = len(world.days)
    members = sorted(sellers[pick])
    rng.shuffle(members)
    members = members[: LEADER_FOLLOWERS + 1]
    steps, day = [], rng.randint(10, 16)
    while day < n - 6:
        steps.append((day, rng.choice([-1, 1]) * rng.uniform(0.04, 0.08)))
        day += rng.randint(9, 14)
    mult = {s: [1.0] * n for s in members}
    for day, size in steps:
        for k, s in enumerate(members):
            at = day if k == 0 else day + rng.randint(1, 2)
            f = 1 + size * (1 if k == 0 else rng.uniform(0.9, 1.1))
            for i in range(min(at, n), n):
                mult[s][i] *= f
    pos = {d: i for i, d in enumerate(world.days)}
    lots = [
        replace(lot, start_price=round(lot.start_price * mult[lot.seller][pos[lot.trade_day]], -2))
        if code_of[lot.product] == pick and lot.seller in mult
        else lot
        for lot in world.lots
    ]
    sc = Scenario("yetakçi", pick, "price_leadership", members, steps[0][0], {"steps": len(steps), "lags": [1, 2]})
    return replace(world, lots=lots, leadership=[sc])
