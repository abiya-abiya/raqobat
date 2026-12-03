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

from ziyrak.market import bench, catalog, imhof, synthetic
from ziyrak.market.factors import adjust

from . import demo_replay, history
from .scan import segment_rates, segments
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


def merge(results: list[dict]) -> dict:
    """Join per-segment analyses end to end (every per-day series is concatenated; nothing is recomputed)."""
    if len(results) == 1:
        return results[0]
    out = dict(results[0])
    for k in LIST_KEYS:
        out[k] = [x for r in results for x in r[k]]
    out["screens"] = {
        s: {k: ([x for r in results for x in r["screens"][s][k]] if isinstance(v, list) else v) for k, v in col.items()}
        for s, col in results[0]["screens"].items()
    }
    out["alarms"] = [a for r in results for a in r["alarms"]]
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
        segs = segments(market, window + HISTORY)
        if not segs:
            raise Http404
        # each segment is analysed alone, with its own baseline: nothing spans the synthetic / real boundary
        results, left = [], window
        for seg in reversed(segs):
            rates, _ = segment_rates(seg)
            adj = {s: adjust(seg.panel.price[s], rates, market.fx_beta) for s in seg.panel.sellers}
            keep = min(left, len(seg.days))
            results.append((seg, tail(imhof.analyse(adj, seg.panel.sellers, seg.panel.days, model), keep)))
            left -= keep
            if left <= 0:
                break
        results.reverse()
        res = merge([r for _, r in results])
        mixed = len(segs) > 1 or segs[0].mixed
        parts, at = [], 0
        for seg, r in results:
            parts.append({"part": seg.part, "from": at, "to": at + len(r["days"]) - 1})
            at += len(r["days"])
        return Response(
            {**res, "market": code, "synthetic": segs[0].synthetic and not mixed, "history": history.boundary_json(market), "parts": parts}
        )
