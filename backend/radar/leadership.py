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

from ziyrak.market import factors, leaders

from . import models as m
from .scan import _no_fetch, fx_dir, panel_for

LEADER_DAYS = 120
LOTS_PER_DAY = 3
_cache: dict[tuple, tuple[tuple, "Analysis"]] = {}
_CACHE_MAX = 64


@dataclass
class Analysis:
    result: leaders.Leadership
    synthetic: bool
    ids: dict[str, int]  # seller name -> id


def _stamp(market: m.Market) -> tuple:
    agg = market.lots.aggregate(n=Count("id"), last=Max("last_seen"), total=Sum("unit_price"))
    return (agg["n"], agg["last"], agg["total"], market.fx_beta)


def analyse_market(market: m.Market, days: int = LEADER_DAYS) -> Analysis | None:
    """Leadership of one market, or None when it has no trading days. Cached until its lots change."""
    key, stamp = (market.code, days), _stamp(market)
    hit = _cache.get(key)
    if hit and hit[0] == stamp:
        return hit[1]
    panel, dlist, synthetic = panel_for(market, days)
    if panel is None:
        return None
    rates_by_day, _ = factors.usd_rates(dlist, fx_dir(synthetic), _no_fetch if synthetic else None)
    lot_ids: dict[tuple[str, object], list[str]] = defaultdict(list)
    for name, day, lot_id in market.lots.filter(day__gte=dlist[0]).order_by("day", "lot_id").values_list("seller__name", "day", "lot_id"):
        if len(lot_ids[(name, day)]) < LOTS_PER_DAY:
            lot_ids[(name, day)].append(lot_id)
    res = leaders.analyse(panel, [rates_by_day[d] for d in dlist], market.fx_beta, lot_ids)
    ids = dict(m.Seller.objects.filter(lots__market=market).distinct().values_list("name", "id"))
    out = Analysis(res, synthetic, ids)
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
    return {**data, "market": {"code": market.code, "title": market.title, "unit": market.unit}, "synthetic": a.synthetic}


class MarketLeadersView(APIView):
    """Who leads and who follows on one market: edges with counts, lags, chance baseline and event pairs."""

    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request, code: str):
        from .views import _market, period_days

        market = _market(code)
        a = analyse_market(market, period_days(request, LEADER_DAYS))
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
