"""Synthetic history before the real data of real markets: the boundary, and seeding / clearing it.

A market is "mixed" when it has synthetic history rows (lot ids starting with HIS-, deal keys with hist-) that
lie before its first real day. The boundary is that first real day. Every analysis runs on the synthetic part
and the real part separately (see `scan.segments`), so no window, baseline, edge or alarm spans it.

Only synthetic rows of real markets are ever written or removed here: a real row (synthetic=False) is never
touched.
"""

from __future__ import annotations

from collections import defaultdict
from collections.abc import Callable
from datetime import date, datetime, time

from django.db import transaction
from django.db.models import Max, Min, Q
from django.utils import timezone

from ziyrak.market import factors
from ziyrak.market import history as core
from ziyrak.market.series import typical

from . import models as m

LOT_PREFIX = core.LOT_PREFIX
DEAL_PREFIX = core.DEAL_PREFIX
REAL = Q(synthetic=False, simulated=False)


def _history_lots(market: m.Market):
    return market.lots.filter(synthetic=True, simulated=False, lot_id__startswith=LOT_PREFIX)


def _history_deals(market: m.Market):
    return market.deals.filter(synthetic=True, simulated=False, row_key__startswith=DEAL_PREFIX)


def real_from(market: m.Market) -> date | None:
    """The first day with a real lot or deal; None when the market has no real rows."""
    a = market.lots.filter(REAL).aggregate(d=Min("day"))["d"]
    b = market.deals.filter(REAL).aggregate(d=Min("day"))["d"]
    days = [d for d in (a, b) if d]
    return min(days) if days else None


def boundary(market: m.Market) -> dict | None:
    """{"synthetic_until", "real_from"} for a mixed market, else None. A value primed by `prime_boundaries`
    on this very instance is used as is (the overview primes every market with a few grouped queries)."""
    if _PRIMED in market.__dict__:
        return market.__dict__[_PRIMED]
    rf = real_from(market)
    if rf is None:
        return None
    last = [
        d
        for d in (
            _history_lots(market).filter(day__lt=rf).aggregate(d=Max("day"))["d"],
            _history_deals(market).filter(day__lt=rf).aggregate(d=Max("day"))["d"],
        )
        if d
    ]
    if not last:
        return None
    return {"synthetic_until": max(last), "real_from": rf}


_PRIMED = "_history_boundary"


def prime_boundaries(markets: list[m.Market]) -> None:
    """Work out `boundary` for many markets at once and keep it on each instance, for one request only.
    Same answer as `boundary`: the first real lot or deal day, and the last history day before it."""
    codes = [mk.code for mk in markets]
    first: dict[str, date] = {}
    for model in (m.LotObs, m.DealRow):
        for code, d in model.objects.filter(REAL, market_id__in=codes).values("market_id").annotate(d=Min("day")).values_list("market_id", "d"):
            first[code] = min(first.get(code, d), d)
    last: dict[str, date] = {}
    for model, field, prefix in ((m.LotObs, "lot_id", LOT_PREFIX), (m.DealRow, "row_key", DEAL_PREFIX)):
        rows = model.objects.filter(market_id__in=codes, synthetic=True, simulated=False, **{f"{field}__startswith": prefix})
        for code, d in rows.values_list("market_id", "day").distinct():
            rf = first.get(code)
            if rf is not None and d < rf and d > last.get(code, date.min):
                last[code] = d
    for mk in markets:
        rf, su = first.get(mk.code), last.get(mk.code)
        mk.__dict__[_PRIMED] = {"synthetic_until": su, "real_from": rf} if rf is not None and su is not None else None


def boundary_json(market: m.Market) -> dict | None:
    b = boundary(market)
    return None if b is None else {k: v.isoformat() for k, v in b.items()}


def now_lots(market: m.Market):
    """(lots, from_history): the lots a "now" analysis may use. All of an ordinary market, only the real part of a
    mixed one. When that real part has deals but no lots (UZEX lists no live lots for some markets), the analysis
    falls back to the synthetic history and `from_history` is True, so the board still has sellers and says why."""
    b = boundary(market)
    if b is None:
        return market.lots, False
    real = market.lots.filter(day__gte=b["real_from"]).exclude(lot_id__startswith=LOT_PREFIX)
    if real.exists():
        return real, False
    return _history_lots(market), True


def current_lots(market: m.Market):
    return now_lots(market)[0]


def history_lots(market: m.Market):
    """The synthetic history's lots only (empty for a market without one)."""
    return _history_lots(market)


# ------------------------------------------------------------ profile of a real market


def _typical(rows) -> list[tuple]:
    """(day, seller, price, qty) rows without the odd ones (see series.typical)."""
    return typical(list(rows), price=lambda r: r[2])


def profile_of(market: m.Market) -> core.MarketProfile | None:
    """What the stored real rows say about the market, from its first real trading days. The history is built
    backward from this level, so odd rows are left out first: one mistyped deal must not set it."""
    rf = real_from(market)
    if rf is None:
        return None
    lots = market.lots.filter(REAL)
    days = sorted(set(lots.values_list("day", flat=True)))[:3]
    per_day: dict = defaultdict(lambda: [0.0, 0.0, set()])  # offered, price * offered, sellers
    for d, seller, price, offered in _typical(lots.filter(day__in=days).values_list("day", "seller_id", "unit_price", "offered")):
        row = per_day[d]
        row[0] += offered
        row[1] += price * offered
        row[2].add(seller)
    total = sum(v[0] for v in per_day.values())
    if total > 0:
        level = sum(v[1] for v in per_day.values()) / total
        volume = total / len(per_day)
        sellers = round(sum(len(v[2]) for v in per_day.values()) / len(per_day))
    else:  # deals only: the price and the quantity traded, seen through an assumed sell-through
        deal_days = sorted(set(market.deals.filter(REAL).values_list("day", flat=True)))[:3]
        rows = _typical((d, None, p, q) for d, p, q in market.deals.filter(REAL, day__in=deal_days).values_list("day", "price", "qty"))
        qty = sum(q for *_, q in rows)
        if qty <= 0:
            return None
        val = sum(p * q for _, _, p, q in rows)
        level, volume, sellers = val / qty, qty / max(1, len({r[0] for r in rows})) / 0.75, 4
    return core.MarketProfile(
        market.code, market.title, market.unit or "тонна", level, volume, max(1, sellers), rf, market.fx_beta
    )


# ------------------------------------------------------------ seeding


def real_markets(code: str | None = None) -> list[m.Market]:
    qs = m.Market.objects.filter(Q(lots__synthetic=False, lots__simulated=False) | Q(deals__synthetic=False, deals__simulated=False)).distinct()
    if code:
        qs = qs.filter(code=code)
    return list(qs.order_by("code"))


@transaction.atomic
def clear_history(code: str | None = None) -> dict:
    """Remove the synthetic history of real markets: its lots and deals, the synthetic signals of those markets,
    and the invented sellers left with nothing. Real rows are never touched."""
    lot_qs = m.LotObs.objects.filter(synthetic=True, simulated=False, lot_id__startswith=LOT_PREFIX)
    deal_qs = m.DealRow.objects.filter(synthetic=True, simulated=False, row_key__startswith=DEAL_PREFIX)
    if code:
        lot_qs, deal_qs = lot_qs.filter(market_id=code), deal_qs.filter(market_id=code)
    markets = set(lot_qs.values_list("market_id", flat=True)) | set(deal_qs.values_list("market_id", flat=True))
    sellers = set(lot_qs.values_list("seller_id", flat=True))
    out = {"signals": 0}
    if markets:
        sig = m.Signal.objects.filter(market_id__in=markets, synthetic=True).exclude(sellers__simulated=True)
        out["signals"] = m.Signal.objects.filter(id__in=list(sig.values_list("id", flat=True))).delete()[0]
    out["lots"] = lot_qs.delete()[0]
    out["deals"] = deal_qs.delete()[0]
    orphans = m.Seller.objects.filter(id__in=sellers, synthetic=True, simulated=False, lots__isnull=True, retail__isnull=True, signals__isnull=True)
    out["sellers"] = m.Seller.objects.filter(id__in=list(orphans.values_list("id", flat=True))).delete()[0]
    return out


def _aware(d: date, h: int) -> datetime:
    return timezone.make_aware(datetime.combine(d, time(h, 0)))


def _store(market: m.Market, world: core.HistoryWorld) -> dict:
    sellers = {}
    for name in sorted({x.seller for x in world.lots}):
        sellers[name], _ = m.Seller.objects.get_or_create(
            name=name, synthetic=True, simulated=False, defaults={"tin": core.seller_tin(name)}
        )
    lots = [
        m.LotObs(
            market=market, seller=sellers[x.seller], lot_id=x.lot_id, day=x.trade_day, window=x.trade_window, product=market.title[:400],
            unit_price=x.start_price / x.volume, offered=x.volume * x.contracts, contracts=x.contracts, warehouse=x.warehouse,
            first_seen=_aware(x.trade_day, 10), last_seen=_aware(x.trade_day, 10), synthetic=True, simulated=False,
        )
        for x in world.lots
    ]
    deals = [
        m.DealRow(
            market=market, row_key=core.deal_key(market.code, int(x.deal_no)), deal_no=x.deal_no, contract_no=x.contract_no,
            product=market.title[:400], day=x.day, price=x.total / x.qty, qty=x.qty, total=x.total, kind=x.kind, status=x.status,
            synthetic=True, simulated=False,
        )
        for x in world.deals
    ]
    m.LotObs.objects.bulk_create(lots, batch_size=2000)
    m.DealRow.objects.bulk_create(deals, batch_size=2000)
    return {"lots": len(lots), "deals": len(deals), "sellers": len(sellers)}


def seed_history(
    days: int = core.HISTORY_DAYS,
    plant: int = 8,
    seed: int = 7,
    code: str | None = None,
    get: Callable[[str], bytes] | None = None,
    cache_dir=None,
) -> dict:
    """Replace the synthetic history of every real market (or one) with a fresh one. Idempotent.

    The dollar rates come from the Central Bank's archive (`get` fetches missing days; None means the network, so
    only the management command passes None). The planted scenarios go to `plant` markets chosen by
    `history.choose_markets` over all real markets, even when only one market is seeded, so `--market` agrees
    with a full run."""
    from .scan import fx_dir

    everyone = real_markets()
    chosen_all = real_markets(code) if code else everyone
    clear_history(code)
    profiles = {mk.code: p for mk in everyone if (p := profile_of(mk)) is not None}
    kinds = core.plan(core.choose_markets(list(profiles.values()), plant))
    targets = [mk for mk in chosen_all if mk.code in profiles]
    wanted = sorted({d for mk in targets for d in core.history_days(profiles[mk.code].first_real_day, days)} | {profiles[mk.code].first_real_day for mk in targets})
    rates, ok = factors.usd_rates(wanted, cache_dir or fx_dir(False), get) if wanted else ({}, True)
    out = {"markets": 0, "lots": 0, "deals": 0, "sellers": 0, "planted": {}, "rates_ok": ok}
    for mk in targets:
        world = core.generate(profiles[mk.code], rates, days, seed, kinds.get(mk.code))
        with transaction.atomic():
            got = _store(mk, world)
        out["markets"] += 1
        for k in ("lots", "deals", "sellers"):
            out[k] += got[k]
        if world.kind:
            out["planted"][mk.code] = world.kind
    return out
