"""Writes parsed market records into the radar tables. Every function is idempotent."""

from __future__ import annotations

import hashlib
from collections import Counter, defaultdict
from collections.abc import Callable, Iterable
from datetime import datetime, time

from django.db import transaction
from django.utils import timezone

from ziyrak.market import catalog
from ziyrak.market.schema import Deal, Lot, RegistryRow, RetailRow

from . import models as m

SYN_PREFIX = "SYN-"


def _aware(dt: datetime) -> datetime:
    return timezone.make_aware(dt) if timezone.is_naive(dt) else dt


def market_for(product: str, cache: dict | None = None) -> m.Market:
    d = catalog.classify(product)
    if cache is not None and d.code in cache:
        return cache[d.code]
    obj, _ = m.Market.objects.get_or_create(
        code=d.code,
        defaults={"title": d.title, "unit": d.unit, "group": d.group, "auto": d.auto, "fx_beta": d.fx_beta},
    )
    if cache is not None:
        cache[d.code] = obj
    return obj


def seller_for(name: str, synthetic: bool = False, simulated: bool = False, cache: dict | None = None) -> m.Seller:
    key = (name.strip()[:300], synthetic, simulated)
    if cache is not None and key in cache:
        return cache[key]
    obj, _ = m.Seller.objects.get_or_create(name=key[0], synthetic=synthetic, simulated=simulated)
    if cache is not None:
        cache[key] = obj
    return obj


def _normalized(market: m.Market, product: str, unit: str, qty: float) -> float | None:
    """Quantity in the market's unit; an automatic market adopts the first unit it sees.
    None when the unit cannot be converted to the market's (pieces in a tonnes market)."""
    if not market.unit:
        market.unit = catalog.normalize_unit(unit, qty)[0]
        market.save(update_fields=["unit"])
    return catalog.convert(unit, qty, market.unit, catalog.classify(product).kg_per_litr)


@transaction.atomic
def ingest_lots(lots: Iterable[Lot], simulated: bool = False) -> int:
    """Store lots; a lot seen again on the same day updates its row. Returns rows added."""
    lots = [lot for lot in lots if lot.product.strip()]
    markets: dict = {}
    sellers: dict = {}
    existing = {
        (o.lot_id, o.day): o
        for o in m.LotObs.objects.filter(simulated=simulated, lot_id__in={lot.lot_id for lot in lots})
    }
    fresh: dict[tuple, m.LotObs] = {}
    for lot in lots:
        market = market_for(lot.product, markets)
        per_contract = _normalized(market, lot.product, lot.unit, lot.volume)
        if per_contract is None:
            continue  # a price per piece is not a price per tonne
        per_contract = per_contract or 1.0
        seen = _aware(lot.observed_at)
        values = {
            "market": market,
            "seller": seller_for(lot.seller, lot.synthetic or simulated, simulated, sellers),
            "window": lot.trade_window,
            "product": lot.product[:400],
            "unit_price": lot.start_price / per_contract,
            "offered": per_contract * lot.contracts,
            "contracts": lot.contracts,
            "warehouse": lot.warehouse[:300],
            "last_seen": seen,
            "synthetic": lot.synthetic or simulated,
        }
        key = (lot.lot_id, lot.trade_day)
        obj = existing.get(key) or fresh.get(key)
        if obj is None:
            fresh[key] = m.LotObs(lot_id=lot.lot_id, day=lot.trade_day, simulated=simulated, first_seen=seen, **values)
            continue
        for k, v in values.items():
            setattr(obj, k, v)
        if obj.pk:
            obj.save()
    m.LotObs.objects.bulk_create(fresh.values(), batch_size=2000)
    return len(fresh)


def _deal_key(deal: Deal, occurrence: int) -> str:
    raw = f"{deal.day}|{deal.deal_no}|{deal.contract_no}|{deal.product}|{deal.qty}|{deal.total}|{occurrence}"
    return hashlib.sha1(raw.encode("utf-8")).hexdigest()


@transaction.atomic
def ingest_deals(deals: Iterable[Deal], simulated: bool = False) -> int:
    """Store deals. Identical rows on one page are distinct deals, so their order on the page is in the key."""
    markets: dict = {}
    seen: Counter = Counter()
    rows: dict[str, tuple[Deal, str]] = {}
    for deal in deals:
        if not deal.product.strip():
            continue
        ident = (deal.day, deal.deal_no, deal.contract_no, deal.product, deal.qty, deal.total)
        seen[ident] += 1
        key = _deal_key(deal, seen[ident])
        rows["sim-" + key[:36] if simulated else key] = (deal, key)
    known = set(m.DealRow.objects.filter(row_key__in=list(rows)).values_list("row_key", flat=True))
    batch = []
    for row_key, (deal, _) in rows.items():
        if row_key in known:
            continue
        market = market_for(deal.product, markets)
        qty = _normalized(market, deal.product, deal.unit, deal.qty)
        if qty is None:
            continue
        batch.append(
            m.DealRow(
                market=market,
                row_key=row_key,
                deal_no=deal.deal_no[:40],
                contract_no=deal.contract_no[:40],
                product=deal.product[:400],
                day=deal.day,
                price=deal.total / qty if qty else deal.total,
                qty=qty,
                total=deal.total,
                kind=deal.kind[:40],
                status=deal.status[:60],
                synthetic=deal.synthetic or simulated,
                simulated=simulated,
            )
        )
    m.DealRow.objects.bulk_create(batch, batch_size=2000)
    return len(batch)


def _retail_market(row: RetailRow, market_of: Callable[[str], str | None] | None) -> m.Market | None:
    code = row.mxik[len(SYN_PREFIX):] if row.mxik.startswith(SYN_PREFIX) else (market_of(row.mxik) if market_of else None)
    if not code:
        return None
    market = m.Market.objects.filter(code=code).first()
    if market:
        return market
    known = {d.code: d for d in catalog.load()}
    if code not in known:
        return None
    d = known[code]
    return m.Market.objects.create(code=d.code, title=d.title, unit=d.unit, group=d.group, auto=False, fx_beta=d.fx_beta)


@transaction.atomic
def ingest_retail(
    rows: Iterable[RetailRow], simulated: bool = False, market_of: Callable[[str], str | None] | None = None
) -> int:
    """Store retail receipt lines. `market_of` maps an MXIK code to a market code for real feeds."""
    batch = []
    markets: dict = {}
    sellers: dict = {}
    for row in rows:
        mkey = row.mxik
        if mkey not in markets:
            markets[mkey] = _retail_market(row, market_of)
        market = markets[mkey]
        if market is None:
            continue
        seller = seller_for(row.seller_name, row.synthetic or simulated, simulated, sellers)
        if row.seller_tin and not seller.tin:
            seller.tin = row.seller_tin
            seller.region = seller.region or row.region
            seller.save(update_fields=["tin", "region"])
        batch.append(
            m.RetailObs(
                market=market,
                seller=seller,
                region=row.region,
                at=_aware(row.at),
                price=row.price,
                qty=row.qty,
                synthetic=row.synthetic or simulated,
                simulated=simulated,
            )
        )
    m.RetailObs.objects.bulk_create(batch, batch_size=2000)
    return len(batch)


@transaction.atomic
def ingest_registry(rows: Iterable[RegistryRow]) -> int:
    """Link sellers that share a director, a founder or an address. Returns affiliations added."""
    rows = list(rows)
    by_name = {s.name: s for s in m.Seller.objects.filter(name__in=[r.name for r in rows], simulated=False)}
    keys: dict[tuple[str, str], list[m.Seller]] = defaultdict(list)
    for r in rows:
        seller = by_name.get(r.name)
        if seller is None:
            continue
        if r.tin and seller.tin != r.tin:
            seller.tin = r.tin
            seller.save(update_fields=["tin"])
        if r.director_id:
            keys[("director", r.director_id)].append(seller)
        for f in r.founder_ids:
            keys[("founder", f)].append(seller)
        if r.address_id:
            keys[("address", r.address_id)].append(seller)
    added = 0
    for (kind, ident), sellers in keys.items():
        uniq = sorted({s.id: s for s in sellers}.values(), key=lambda s: s.id)
        for i, a in enumerate(uniq):
            for b in uniq[i + 1 :]:
                _, created = m.Affiliation.objects.get_or_create(
                    a=a, b=b, kind=kind, defaults={"detail": ident[:200], "synthetic": a.synthetic or b.synthetic}
                )
                added += created
    return added


@transaction.atomic
def clear_simulated() -> int:
    """Remove everything the live simulation injected; real and seeded rows stay."""
    n = 0
    n += m.Signal.objects.filter(sellers__simulated=True).distinct().delete()[0]
    n += m.LotObs.objects.filter(simulated=True).delete()[0]
    n += m.DealRow.objects.filter(simulated=True).delete()[0]
    n += m.RetailObs.objects.filter(simulated=True).delete()[0]
    n += m.Seller.objects.filter(simulated=True).delete()[0]
    return n


def day_start(d) -> datetime:
    return timezone.make_aware(datetime.combine(d, time(0, 0)))
