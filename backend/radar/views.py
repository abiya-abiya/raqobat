"""REST API of the market radar, under /api/radar/. Field names are mirrored by frontend/src/radar/types.ts."""

from __future__ import annotations

import json
from collections import Counter
from dataclasses import replace
from datetime import timedelta
from pathlib import Path

from django.conf import settings
from django.db.models import Count, Exists, Max, Min, OuterRef, Q
import tempfile

from django.http import FileResponse, Http404
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from core import library, services
from core.views import _law_json, _titles
from ziyrak.market import catalog, factors, risk, screens, series, synthetic
from ziyrak.market.memo import build_memo, select_signals

from . import models as m
from . import harm_api, history, replay
from .collector import BACKFILL_MAX_PAGES, backfill_running, start_backfill
from .scan import _days, _groups, _no_fetch, fx_dir, panel_for, scan_market, start_scan
from .serializers import RadarLawRefsSerializer, RadarReviewSerializer, RadarSimulateSerializer
from .store import clear_simulated, ingest_lots

OVERVIEW_DAYS = 60
SPARK = 30
BENCHMARK = Path(settings.ROOT_DIR) / "docs" / "radar-benchmark.json"
DOCX_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"


# ------------------------------------------------------------ json helpers


def signal_json(s: m.Signal, titles: dict[str, str] | None = None) -> dict:
    titles = titles if titles is not None else _titles(r.partition(":")[0] for r in s.law_refs)
    return {
        "id": s.id,
        "market": s.market_id,
        "kind": s.kind,
        "kind_label": screens.KINDS.get(s.kind, {}).get("label", s.kind),
        "start": s.start,
        "end": s.end,
        "score": round(s.score, 3),
        "severity": s.severity,
        "sellers": [{"id": x.id, "name": x.name, "synthetic": x.synthetic} for x in s.sellers.all()],
        "evidence": s.evidence,
        "harm": (s.evidence or {}).get("harm"),
        "law_refs": s.law_refs,
        "laws": [_law_json(r, titles) for r in s.law_refs],
        "explanation": s.explanation,
        "decision": s.decision,
        "note": s.note,
        "reviewed_at": s.reviewed_at,
        "synthetic": s.synthetic,
    }


def _filled(vals: list) -> list:
    """Carry the last known value forward so a sparkline has no holes; leading gaps stay null."""
    out, last = [], None
    for v in vals:
        last = v if v is not None else last
        out.append(None if last is None else round(last, 2))
    return out


def _change(idx: list, days: list, back: int) -> float | None:
    known = [(d, v) for d, v in zip(days, idx) if v is not None]
    if not known:
        return None
    d1, v1 = known[-1]
    past = [v for d, v in known if d <= d1 - timedelta(days=back)]
    return round(v1 / past[-1] - 1, 4) if past and past[-1] else None


def market_row(market: m.Market, open_scores: list[float] | None = None) -> dict:
    panel, days, _ = panel_for(market, OVERVIEW_DAYS)  # a mixed market: its real part (changes never cross the boundary)
    idx = series.index(panel) if panel else []
    bound = history.boundary_json(market)
    spark_idx, lo = idx, (days[0] if days else None)
    if bound:  # the sparkline and the synthetic share cover the whole window, history included
        whole, whole_days, _ = panel_for(market, OVERVIEW_DAYS, "all")
        spark_idx, lo = series.index(whole), whole_days[0]
    lots = market.lots.filter(day__gte=lo) if lo else market.lots.none()
    deals = market.deals.filter(day__gte=lo) if lo else market.deals.none()
    total = lots.count() + deals.count()
    synthetic_rows = lots.filter(synthetic=True).count() + deals.filter(synthetic=True).count()
    if open_scores is None:
        open_scores = list(market.signals.filter(decision="pending").values_list("score", flat=True))
    return {
        "code": market.code,
        "title": market.title,
        "group": market.group,
        "unit": market.unit,
        "auto": market.auto,
        "synthetic_share": round(synthetic_rows / total, 3) if total else 0.0,  # lots and deals together
        "last_price": next((round(v, 2) for v in reversed(idx) if v is not None), None),
        "change_7d": _change(idx, days, 7),
        "change_30d": _change(idx, days, 30),
        "spark": _filled(spark_idx)[-SPARK:],
        "history": bound,
        "risk": round(risk.market_risk(open_scores), 3),
        "signals_open": len(open_scores),
        "retail": market.retail.exists(),
        "regulated": market.regulated,
        "regulated_note": market.regulated_note,
    }


def _market(code: str) -> m.Market:
    return get_object_or_404(m.Market, code=code)


# ------------------------------------------------------------ views


# The market rows of the overview are the slow part (a panel per market). They depend only on stored rows,
# signals and the regulated marks, so they are kept until one of those changes.
_OVERVIEW_ROWS: dict = {}


def _overview_key() -> tuple:
    lots = m.LotObs.objects.aggregate(n=Count("id"), x=Max("id"))
    deals = m.DealRow.objects.aggregate(n=Count("id"), x=Max("id"))
    sig = m.Signal.objects.aggregate(n=Count("id"), u=Max("updated_at"))
    reg = tuple(m.Market.objects.filter(regulated=True).order_by("code").values_list("code", "regulated_note"))
    return (lots["n"], lots["x"], deals["n"], deals["x"], m.RetailObs.objects.count(), sig["n"], sig["u"], reg, timezone.localdate())


def _overview_rows(open_by_market: dict[str, list[float]]) -> list[dict]:
    key = _overview_key()
    if _OVERVIEW_ROWS.get("key") == key:
        return _OVERVIEW_ROWS["rows"]
    # Exists, not a join over lots and deals: the join multiplies the two tables per market
    has_rows = Exists(m.LotObs.objects.filter(market=OuterRef("pk"))) | Exists(m.DealRow.objects.filter(market=OuterRef("pk")))
    markets = list(m.Market.objects.filter(has_rows))
    history.prime_boundaries(markets)
    rows = [market_row(mk, open_by_market.get(mk.code, [])) for mk in markets]
    rows.sort(key=lambda r: (-r["risk"], -r["signals_open"], r["title"]))
    _OVERVIEW_ROWS.update(key=key, rows=rows)
    return rows


class OverviewView(APIView):
    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request):
        status_row = m.CollectorStatus.get()
        today = timezone.localdate()
        open_by_market: dict[str, list[float]] = {}
        for code, score in m.Signal.objects.filter(decision="pending").values_list("market_id", "score"):
            open_by_market.setdefault(code, []).append(score)
        rows = _overview_rows(open_by_market)
        lots_today = m.LotObs.objects.filter(day=today, simulated=False).count()
        return Response(
            {
                "live": {
                    "last_ok_at": status_row.last_ok_at,
                    "last_error": status_row.last_error,
                    "last_error_at": status_row.last_error_at,
                    "lots_today": lots_today,
                    "demo": settings.RADAR_DEMO,
                },
                "totals": {
                    "markets": len(rows),
                    # the market as it is: invented history sellers ("Namuna") and simulated ones are not counted
                    "sellers": m.Seller.objects.filter(simulated=False).exclude(lots__lot_id__startswith=history.LOT_PREFIX).count(),
                    "lots_today": lots_today,
                    "signals_open": m.Signal.objects.filter(decision="pending").count(),
                    "reviewed": m.Signal.objects.exclude(decision="pending").count(),
                },
                "markets": rows,
                "groups": catalog.groups(),
                "history": {
                    "days": m.LotObs.objects.filter(simulated=False).values("day").distinct().count(),
                    "first_screen_days": screens.FIRST_SCREEN_DAYS,
                    "all_screens_days": screens.ALL_SCREENS_DAYS,
                },
            }
        )


def _range(qs) -> dict:
    agg = qs.aggregate(first=Min("day"), last=Max("day"), count=Count("id"))
    return {**agg, "days": qs.values("day").distinct().count()}


class BackfillView(APIView):
    """What the local database holds, and the optional load of older UZEX deal pages."""

    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request):
        b = m.Backfill.get()
        state = b.state
        if state == "running" and not backfill_running():
            state = "error"  # left by a stopped server
        return Response(
            {
                "state": state,
                "pages_total": b.pages_total,
                "pages_done": b.pages_done,
                "deals_added": b.deals_added,
                "started_at": b.started_at,
                "finished_at": b.finished_at,
                "error": b.error or ("interrupted" if state != b.state else ""),
                "max_pages": BACKFILL_MAX_PAGES,
                # what was collected: the invented history before the real data is not counted
                "data": {
                    "lots": _range(m.LotObs.objects.filter(simulated=False).exclude(lot_id__startswith=history.LOT_PREFIX)),
                    "deals": _range(m.DealRow.objects.filter(simulated=False).exclude(row_key__startswith=history.DEAL_PREFIX)),
                },
            }
        )

    @extend_schema(request=OpenApiTypes.OBJECT, responses=OpenApiTypes.OBJECT)
    def post(self, request):
        try:
            pages = int(request.data.get("pages", 20))
        except (TypeError, ValueError):
            pages = 0
        if not 2 <= pages <= BACKFILL_MAX_PAGES:
            return Response({"pages": f"2..{BACKFILL_MAX_PAGES}"}, status=400)
        if not start_backfill(pages):
            return Response({"detail": "Yuklaş allaqaçon ketmoqda"}, status=409)
        return Response({"started": True}, status=202)


MARKET_DAYS = 120
MAX_DAYS = 730


def period_days(request, default: int, lo: int = 7, hi: int = MAX_DAYS) -> int:
    """The ?days= window, in trading days, clamped; anything unreadable is the default."""
    try:
        return max(lo, min(hi, int(request.query_params.get("days", default))))
    except (TypeError, ValueError):
        return default


class MarketRegulatedView(APIView):
    """The inspector marks a market whose price the state fixes or caps."""

    @extend_schema(request=OpenApiTypes.OBJECT, responses=OpenApiTypes.OBJECT)
    def patch(self, request, code: str):
        market = _market(code)
        flag = request.data.get("regulated")
        if not isinstance(flag, bool):
            return Response({"regulated": "true yoki false"}, status=400)
        market.regulated = flag
        market.regulated_note = str(request.data.get("note", ""))[:300] if flag else ""
        market.save(update_fields=["regulated", "regulated_note"])
        return Response({"code": market.code, "regulated": market.regulated, "note": market.regulated_note})


class MarketView(APIView):
    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request, code: str):
        market = _market(code)
        window = period_days(request, MARKET_DAYS)
        bound = history.boundary_json(market)
        # a mixed market shows both parts in one chart (the page marks the boundary); the dollar is the real one
        panel, days, synthetic_data = panel_for(market, window, "all" if bound else None)
        if panel is None:
            raise Http404
        own_dollar = synthetic_data and not bound
        rates_by_day, ok = factors.usd_rates(days, fx_dir(own_dollar), _no_fetch if own_dollar else None)
        groups = _groups()
        sellers = {s.name: s for s in m.Seller.objects.filter(lots__market=market).distinct()}
        total = sum(sum(v) for v in panel.offered.values()) or 1.0
        seller_rows, price, offered = [], {}, {}
        for name in panel.sellers:
            s = sellers.get(name)
            if s is None:
                continue
            prices = panel.price[name]
            seller_rows.append(
                {
                    "id": s.id,
                    "name": s.name,
                    "synthetic": s.synthetic,
                    "simulated": s.simulated,
                    "share": round(sum(panel.offered[name]) / total, 4),
                    "change_30d": _change(prices, days, 30),
                    "group": groups.get(name),
                }
            )
            price[s.id] = [None if v is None else round(v, 2) for v in prices]
            offered[s.id] = [round(v, 3) for v in panel.offered[name]]
        seller_rows.sort(key=lambda r: -r["share"])
        signals = list(market.signals.prefetch_related("sellers"))
        titles = _titles(r.partition(":")[0] for s in signals for r in s.law_refs)
        return Response(
            {
                "market": market_row(market),
                "days": [d.isoformat() for d in days],
                "period_days": window,
                "sellers": seller_rows,
                "price": price,
                "offered": offered,
                "sold": [round(v, 3) for v in panel.sold],
                "deal_price": [None if v is None else round(v, 2) for v in panel.deal_price],
                "index": [None if v is None else round(v, 2) for v in series.index(panel)],
                "retail": {r: [None if v is None else round(v, 2) for v in vals] for r, vals in panel.retail.items()},
                "usd": [round(rates_by_day[d], 2) for d in days],
                "factor_ok": ok,
                "harm": harm_api.market_harm(market, window, signals),
                "history": bound,
                "signals": [signal_json(s, titles) for s in signals],
            }
        )


class MarketAffiliationsView(APIView):
    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request, code: str):
        market = _market(code)
        ids = set(market.lots.values_list("seller_id", flat=True))
        rows = m.Affiliation.objects.filter(a_id__in=ids, b_id__in=ids).values("a_id", "b_id", "kind", "detail")
        return Response([{"a": r["a_id"], "b": r["b_id"], "kind": r["kind"], "detail": r["detail"]} for r in rows])


class SellerView(APIView):
    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request, seller_id: int):
        s = get_object_or_404(m.Seller, id=seller_id)
        markets = []
        for mk in m.Market.objects.filter(lots__seller=s).distinct():
            sigs = mk.signals.filter(sellers=s).prefetch_related("sellers")
            markets.append({"code": mk.code, "title": mk.title, "signals": [signal_json(x) for x in sigs]})
        affiliates = []
        for a in m.Affiliation.objects.filter(Q(a=s) | Q(b=s)).select_related("a", "b"):
            other = a.b if a.a_id == s.id else a.a
            affiliates.append({"id": other.id, "name": other.name, "kind": a.kind, "detail": a.detail})
        return Response(
            {
                "seller": {"id": s.id, "name": s.name, "tin": s.tin, "region": s.region, "synthetic": s.synthetic, "simulated": s.simulated},
                "markets": markets,
                "affiliates": affiliates,
            }
        )


class SignalReviewView(APIView):
    @extend_schema(request=RadarReviewSerializer, responses=OpenApiTypes.OBJECT)
    def post(self, request, signal_id: int):
        sig = get_object_or_404(m.Signal, id=signal_id)
        ser = RadarReviewSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        sig.decision = ser.validated_data["decision"]
        sig.note = ser.validated_data["note"]
        sig.reviewed_at = None if sig.decision == "pending" else timezone.now()
        sig.save(update_fields=["decision", "note", "reviewed_at", "updated_at"])
        return Response(signal_json(sig))


class SignalLawsView(APIView):
    """Replace the articles a signal cites (the inspector cuts or draws strings on the board)."""

    @extend_schema(request=RadarLawRefsSerializer, responses=OpenApiTypes.OBJECT)
    def post(self, request, signal_id: int):
        sig = get_object_or_404(m.Signal, id=signal_id)
        ser = RadarLawRefsSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        refs = list(dict.fromkeys(ser.validated_data["law_refs"]))
        library.ensure_builtin()
        unknown = [r for r in refs if library.article(r) is None]
        if unknown:
            return Response({"detail": f"Bunday modda yöq: {', '.join(unknown)}"}, status=status.HTTP_400_BAD_REQUEST)
        sig.law_refs = refs
        sig.save(update_fields=["law_refs", "updated_at"])
        return Response(signal_json(sig))


class ScanView(APIView):
    @extend_schema(request=None, responses=OpenApiTypes.OBJECT)
    def post(self, request):
        return Response({"started": start_scan()})


class StatsView(APIView):
    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request):
        rows = list(m.Signal.objects.values_list("kind", "market_id", "severity", "decision"))
        bench = json.loads(BENCHMARK.read_text(encoding="utf-8")).get("summary") if BENCHMARK.exists() else None
        return Response(
            {
                "by_kind": dict(Counter(r[0] for r in rows)),
                "by_market": dict(Counter(r[1] for r in rows)),
                "by_severity": dict(Counter(r[2] for r in rows)),
                "by_decision": dict(Counter(r[3] for r in rows)),
                "benchmark": bench,
            }
        )


class SimulateView(APIView):
    """Demo only (RADAR_DEMO=1): inject an invented cartel into a market, or remove every injected row."""

    def _guard(self):
        if not settings.RADAR_DEMO:
            raise Http404

    @extend_schema(request=RadarSimulateSerializer, responses=OpenApiTypes.OBJECT)
    def post(self, request):
        self._guard()
        ser = RadarSimulateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        market = _market(ser.validated_data["market"])
        lot = market.lots.filter(simulated=False).order_by("-day").first()
        if lot is None:
            return Response({"detail": "Bu bozorda lot yöq."}, status=status.HTTP_400_BAD_REQUEST)
        panel, _, _ = panel_for(market, 20)
        base = next((v for v in reversed(series.index(panel)) if v), lot.unit_price) if panel else lot.unit_price
        days = _days(market, 15)
        if len(days) < 15:
            days = synthetic.trading_days(15, timezone.localdate())
        members = ser.validated_data["members"]
        # the invented group holds most of the supply (3x the rest), so it can move the market
        recent = market.lots.filter(simulated=False, day__gte=days[0])
        daily = sum(recent.values_list("offered", flat=True)) / max(1, recent.values("day").distinct().count())
        lots = synthetic.inject_collusion(
            market.code, lot.product, base, days, members, ser.validated_data["jump"],
            contracts=max(1, round(3 * daily / members)), cut=0.75,
        )
        # prices are per market unit already: an already-normalized unit name passes through unchanged
        lots = [replace(x, unit=market.unit or x.unit) for x in lots]
        ingest_lots(lots, simulated=True)
        signals = scan_market(market.code)
        return Response(
            {"market": market.code, "sellers": sorted({l.seller for l in lots}), "signals": len(signals)},
            status=status.HTTP_201_CREATED,
        )

    @extend_schema(responses=OpenApiTypes.OBJECT)
    def delete(self, request):
        self._guard()
        return Response({"removed": clear_simulated()})


class MarketSummaryView(APIView):
    """The report's summary paragraph: confirmed signals, or every pending one as a draft."""

    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request, code: str):
        market = _market(code)
        signals = [signal_json(s) for s in market.signals.prefetch_related("sellers")]
        chosen, draft = select_signals(signals)
        return Response(
            {
                "summary": services.get_llm().report_summary(market.title, chosen), "draft": draft,
                "signals": [s["id"] for s in chosen], "harm": harm_api.market_harm(market),
            }
        )


class MemoView(APIView):
    """The market's evidence memo as DOCX: confirmed signals, or every pending one as a draft."""

    @extend_schema(responses={(200, DOCX_TYPE): OpenApiTypes.BINARY})
    def get(self, request, code: str):
        market = _market(code)
        panel, days, synthetic_data = panel_for(market, 120)
        if panel is None:
            raise Http404
        _, ok = factors.usd_rates(days, fx_dir(synthetic_data), _no_fetch if synthetic_data else None)
        signals = [signal_json(s) for s in market.signals.prefetch_related("sellers")]
        sellers = [
            {"id": s.id, "name": s.name, "synthetic": s.synthetic}
            for s in m.Seller.objects.filter(lots__market=market).distinct()
        ]
        ids = {s["id"] for s in sellers}
        affiliations = [
            {"a": a, "b": b, "kind": k}
            for a, b, k in m.Affiliation.objects.filter(a_id__in=ids, b_id__in=ids).values_list("a_id", "b_id", "kind")
        ]
        chosen, _ = select_signals(signals)
        summary = services.get_llm().report_summary(market.title, chosen)
        out = Path(tempfile.mkdtemp(prefix="memo-")) / "memo.docx"
        build_memo(
            {**market_row(market), "harm": harm_api.market_harm(market)}, signals, sellers, affiliations, summary, out,
            period=(days[0].isoformat(), days[-1].isoformat()), factor_ok=ok,
        )
        name = f"dalillar-{market.code.replace(':', '-')}.docx"
        return FileResponse(open(out, "rb"), as_attachment=True, filename=name, content_type=DOCX_TYPE)


# ------------------------------------------------------------ replay

REPLAY_DAYS = 30
WALL_EVENTS = 200
MARKED = Q(synthetic=True) | Q(simulated=True)


def _replay_signals(market: m.Market, lo, hi) -> list[dict]:
    return [
        {
            "id": s.id, "kind": s.kind, "kind_label": screens.KINDS.get(s.kind, {}).get("label", s.kind),
            "start": s.start, "end": s.end, "score": round(s.score, 3),
        }
        for s in market.signals.filter(end__gte=lo, start__lte=hi)
    ]


def _id_groups(sellers=None) -> dict[int, str]:
    """Seller id to its group of persons (art. 10), for the sellers given or every stored seller in a group."""
    by_name = _groups()
    qs = sellers if sellers is not None else m.Seller.objects.filter(name__in=list(by_name))
    return {s.id: by_name[s.name] for s in qs if s.name in by_name}


class MarketReplayView(APIView):
    """Day frames of one market, the events found on them and the radar's own signals as markers."""

    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request, code: str):
        market = _market(code)
        n = period_days(request, REPLAY_DAYS, 7, 120)
        days = _days(market, n)
        frames = replay.market_frames(market, days)
        table = replay.load_calibration()
        seen = {s["id"] for f in frames for s in f["sellers"]}
        sellers = m.Seller.objects.filter(id__in=seen).order_by("name")
        groups = _id_groups(sellers)
        bound = history.boundary(market)
        cut = replay.cut_for(days, bound)  # events and harm are found on each side of it separately
        raw = replay.day_events(frames, market.regulated, cut)
        events = [replay.event_json(e, table, groups) for e in raw]
        # for a mixed market "synthetic" asks about its real part: the history is told apart by the boundary
        first = bound["real_from"] if bound else (days[0] if days else None)
        marked = bool(days) and (
            market.lots.filter(MARKED, day__gte=first, day__lte=days[-1]).exclude(lot_id__startswith=history.LOT_PREFIX).exists()
            or market.deals.filter(MARKED, day__gte=first, day__lte=days[-1]).exclude(row_key__startswith=history.DEAL_PREFIX).exists()
        )
        own_dollar = marked and not bound
        return Response(
            {
                "market": {"code": market.code, "title": market.title, "unit": market.unit, "regulated": market.regulated},
                "period_days": n,
                "days": [d.isoformat() for d in days],
                "synthetic": marked,
                "history": history.boundary_json(market),
                "sellers": [{"id": s.id, "name": s.name, "synthetic": s.synthetic, "simulated": s.simulated} for s in sellers],
                "frames": [{**f, "day": f["day"].isoformat()} for f in frames],
                "events": events,
                "harm": harm_api.track(market.code, frames, raw, table, harm_api.rates_for(days, own_dollar), market.fx_beta, market.unit, cut) if days else None,
                "signals": _replay_signals(market, days[0], days[-1]) if days else [],
            }
        )


class ReplayWallView(APIView):
    """Every market with lots in the window on one shared day axis, ordered by risk, and the alert feed."""

    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request):
        n = period_days(request, REPLAY_DAYS, 7, 120)
        days = sorted(set(m.LotObs.objects.values_list("day", flat=True)) | set(m.DealRow.objects.values_list("day", flat=True)))[-n:]
        table = replay.load_calibration()
        open_scores: dict[str, list[float]] = {}
        for code, score in m.Signal.objects.filter(decision="pending").values_list("market_id", "score"):
            open_scores.setdefault(code, []).append(score)
        tiles, feed, tracks, rates = [], [], [], {}
        groups = _id_groups()
        markets = m.Market.objects.filter(lots__day__gte=days[0], lots__day__lte=days[-1]).distinct() if days else []
        for mk in markets:
            frames = replay.market_frames(mk, days)
            bound = history.boundary(mk)
            cut = replay.cut_for(days, bound)
            events = replay.day_events(frames, mk.regulated, cut)
            first = next((f["index"] for f in frames if f["index"]), None)
            heat: dict = {}
            for e in events:
                heat[e["day"]] = max(heat.get(e["day"], 0.0), replay.tile_heat(e, table))
            marked = mk.lots.filter(MARKED, day__gte=bound["real_from"] if bound else days[0], day__lte=days[-1]).exclude(
                lot_id__startswith=history.LOT_PREFIX
            ).exists()
            own = marked and not bound  # a mixed market uses the real dollar for all its days
            rates.setdefault(own, harm_api.rates_for(days, own))
            tracks.append(harm_api.track(mk.code, frames, events, table, rates[own], mk.fx_beta, mk.unit, cut))
            tiles.append(
                {
                    "code": mk.code,
                    "title": mk.title,
                    "risk": round(risk.market_risk(open_scores.get(mk.code, [])), 3),
                    "synthetic": marked,
                    "history": history.boundary_json(mk),
                    "harm": tracks[-1]["cumulative"],
                    "change": [None if f["index"] is None or first is None else round(f["index"] / first - 1, 4) for f in frames],
                    "heat": [round(heat.get(f["day"], 0.0), 3) for f in frames],
                }
            )
            for e in events:
                if replay.is_alert(table, e["kind"], e["strength"]):
                    feed.append({**replay.event_json(e, table, groups), "market": {"code": mk.code, "title": mk.title}})
        tiles.sort(key=lambda t: (-t["risk"], t["title"]))
        feed.sort(key=lambda e: (e["day"], e["strength"]), reverse=True)
        return Response(
            {
                "period_days": n, "days": [d.isoformat() for d in days], "markets": tiles, "events": feed[:WALL_EVENTS],
                "harm": harm_api.wall_total(tracks, len(days)),
            }
        )


class DemoReplayWallView(APIView):
    """The replay wall over a synthetic archive recorded in a past period (in memory, never stored)."""

    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request):
        from . import demo_replay

        return Response(demo_replay.wall(period_days(request, REPLAY_DAYS, 7, 120)))


class DemoMarketReplayView(APIView):
    """One market of the synthetic demo archive."""

    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request, code: str):
        from . import demo_replay

        data = demo_replay.market(code, period_days(request, REPLAY_DAYS, 7, 120))
        if data is None:
            raise Http404
        return Response(data)
