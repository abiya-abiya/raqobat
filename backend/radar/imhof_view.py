"""GET /api/radar/markets/{code}/imhof: the daily Imhof screens and the classifier's probability for one market.

Works on stored data, and with ?demo=1 on the synthetic demo archive (invented sellers, never stored).
The probability comes from a model trained on synthetic worlds only; every response says so.
"""

from __future__ import annotations

from functools import lru_cache

from django.conf import settings
from django.http import Http404
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework.response import Response
from rest_framework.views import APIView

from ziyrak.market import bench, catalog, factors, imhof, synthetic
from ziyrak.market.factors import adjust

from . import demo_replay
from .scan import _no_fetch, fx_dir, panel_for
from .views import MARKET_DAYS, _market, period_days

HISTORY = imhof.RECENT + imhof.BASELINE  # days before the shown period that the first day's features need
LIST_KEYS = ("days", "sellers", "probability", "drivers")


def model_for_request() -> dict | None:
    """The trained model in the data folder, else the one shipped with the repository."""
    return imhof.load_model(settings.RADAR_DATA / "imhof_model.json") or imhof.load_model()


def tail(res: dict, n: int) -> dict:
    """Keep the last n days of every per-day series."""
    out = {k: (v[-n:] if k in LIST_KEYS else v) for k, v in res.items()}
    out["screens"] = {s: {k: (v[-n:] if isinstance(v, list) else v) for k, v in col.items()} for s, col in res["screens"].items()}
    return out


@lru_cache(maxsize=1)
def _demo_world():
    world = synthetic.generate(seed=demo_replay.DEMO_SEED, days=demo_replay.DEMO_DAYS, end=demo_replay.DEMO_END, markets=demo_replay.DEMO_MARKETS)
    return bench.panels(world), [world.usd[d] for d in world.days]


def analyse_demo(code: str, window: int, model: dict | None) -> dict | None:
    panels, rates = _demo_world()
    panel = panels.get(code)
    if panel is None:
        return None
    beta = next((m.fx_beta for m in catalog.load() if m.code == code), 0.3)
    adj = {s: adjust(panel.price[s], rates, beta) for s in panel.sellers}
    return tail(imhof.analyse(adj, panel.sellers, panel.days, model), window)


class MarketImhofView(APIView):
    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request, code: str):
        window = period_days(request, MARKET_DAYS)
        model = model_for_request()
        if request.query_params.get("demo") == "1":
            res = analyse_demo(code, window, model)
            if res is None:
                raise Http404
            return Response({**res, "market": code, "synthetic": True})
        market = _market(code)
        panel, days, synthetic_data = panel_for(market, window + HISTORY)
        if panel is None:
            raise Http404
        rates_by_day, _ = factors.usd_rates(days, fx_dir(synthetic_data), _no_fetch if synthetic_data else None)
        rates = [rates_by_day[d] for d in days]
        adj = {s: adjust(panel.price[s], rates, market.fx_beta) for s in panel.sellers}
        res = tail(imhof.analyse(adj, panel.sellers, panel.days, model), window)
        return Response({**res, "market": code, "synthetic": synthetic_data})
