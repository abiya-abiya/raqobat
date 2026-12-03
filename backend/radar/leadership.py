"""Price leadership of a stored market: the endpoint, and the helpers the investigation board uses.

The analysis is `ziyrak.market.leaders`. Here it is run on a market's stored panel, with the lot ids behind
every price so each event pair can be checked in the exchange's own records. It is an indicator, not a finding."""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass

from django.db.models import Count, Max, Sum
from django.http import Http404
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework.response import Response
from rest_framework.views import APIView

from ziyrak.market import leaders

from . import history
from . import models as m
from .scan import segment_rates, segments

LEADER_DAYS = 120
LOTS_PER_DAY = 3
_cache: dict[tuple, tuple[tuple, "Analysis"]] = {}
_CACHE_MAX = 64


@dataclass
class Analysis:
    result: leaders.Leadership
    synthetic: bool
    ids: dict[str, int]  # seller name -> id
    part: str = "plain"  # "plain", or for a mixed market the "real" part or the "synthetic" history


def _stamp(market: m.Market) -> tuple:
    agg = market.lots.aggregate(n=Count("id"), last=Max("last_seen"), total=Sum("unit_price"))
    return (agg["n"], agg["last"], agg["total"], market.fx_beta)


def _run(market: m.Market, seg) -> Analysis:
    rates, _ = segment_rates(seg)
    lot_ids: dict[tuple[str, object], list[str]] = defaultdict(list)
    lots = market.lots.filter(day__gte=seg.days[0], day__lte=seg.days[-1])
    if seg.part == "real":
        lots = lots.exclude(lot_id__startswith=history.LOT_PREFIX)
    for name, day, lot_id in lots.order_by("day", "lot_id").values_list("seller__name", "day", "lot_id"):
        if len(lot_ids[(name, day)]) < LOTS_PER_DAY:
            lot_ids[(name, day)].append(lot_id)
    res = leaders.analyse(seg.panel, rates, market.fx_beta, lot_ids)
    ids = dict(m.Seller.objects.filter(lots__market=market).distinct().values_list("name", "id"))
    return Analysis(res, seg.synthetic, ids, seg.part)


def analyse_market(market: m.Market, days: int = LEADER_DAYS, part: str | None = None) -> Analysis | None:
    """Leadership of one market, or None when it has no trading days. Cached until its lots change.

    A mixed market is analysed on each part alone (an edge never spans the boundary, never joins a real and an
    invented seller). Without `part` the real part is used, and the synthetic history only when the real part
    has no edge; the result says which (`part`, `synthetic`)."""
    key, stamp = (market.code, days, part), _stamp(market)
    hit = _cache.get(key)
    if hit and hit[0] == stamp:
        return hit[1]
    segs = segments(market, days)
    if part:
        segs = [s for s in segs if s.part == part]
    if not segs:
        return None
    out = None
    for seg in reversed(segs):  # the real part first
        out = _run(market, seg)
        if out.result.edges:
            break
    if len(_cache) >= _CACHE_MAX:
        _cache.pop(next(iter(_cache)))
    _cache[key] = (stamp, out)
    return out


def leadership_json(market: m.Market, a: Analysis) -> dict:
    data = a.result.as_json()
    for e in data["edges"]:
        e["leader_id"] = a.ids.get(e["leader"])
        e["follower_id"] = a.ids.get(e["follower"])
    for s in data["sellers"]:
        s["id"] = a.ids.get(s["name"])
    for s in data["leaders"]:
        s["id"] = a.ids.get(s["seller"])
    return {**data, "market": {"code": market.code, "title": market.title, "unit": market.unit}, "synthetic": a.synthetic, "part": a.part, "history": history.boundary_json(market)}


class MarketLeadersView(APIView):
    """Who leads and who follows on one market: edges with counts, lags, chance baseline and event pairs."""

    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request, code: str):
        from .views import _market, period_days

        market = _market(code)
        part = request.query_params.get("part")
        a = analyse_market(market, period_days(request, LEADER_DAYS), part if part in ("real", "synthetic") else None)
        if a is None:
            raise Http404
        return Response(leadership_json(market, a))


# --- for the board ---------------------------------------------------------------------------------


def lag_text(lag: float) -> str:
    return "~" + (str(int(lag)) if lag == int(lag) else f"{lag:.1f}".replace(".", ",")) + " kun"


def edge_label(e: dict) -> str:
    return f"ergaşadi · {lag_text(e['median_lag'])} · {e['count']} marta"


def seller_edges(seller: m.Seller) -> list[tuple[m.Market, dict]]:
    """Every leadership edge touching the seller, in all its markets, as (market, edge json)."""
    out = []
    for mk in m.Market.objects.filter(lots__seller=seller).distinct():
        a = analyse_market(mk)
        if a is None:
            continue
        for e in leadership_json(mk, a)["edges"]:
            if seller.name in (e["leader"], e["follower"]):
                out.append((mk, e))
    out.sort(key=lambda t: (-t[1]["strength"], t[0].code))
    return out
