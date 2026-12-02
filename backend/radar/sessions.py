"""The replay's history: every sitting is saved as it goes and resumes on the day it stopped."""

from __future__ import annotations

from datetime import date

from django.shortcuts import get_object_or_404
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from . import models as m

HISTORY = 200  # the newest sittings listed
SPEEDS = {1, 2, 4, 8, 16}
MAX_DAYS = 400


def session_json(s: m.WatchSession) -> dict:
    return {
        "id": s.id,
        "scope": s.scope,
        "market_code": s.market_code,
        "title": s.title,
        "demo": s.demo,
        "period_days": s.period_days,
        "total_days": s.total_days,
        "first_day": s.first_day.isoformat() if s.first_day else None,
        "last_day": s.last_day.isoformat() if s.last_day else None,
        "day": s.day.isoformat() if s.day else None,
        "day_index": s.day_index,
        "furthest_index": s.furthest_index,
        "speed": s.speed,
        "alert_days": s.alert_days,
        "stopped_days": s.stopped_days,
        "note": s.note,
        "created_at": s.created_at.isoformat(),
        "updated_at": s.updated_at.isoformat(),
    }


def _days(value) -> list[str] | None:
    """A list of ISO dates, sorted and unique; None when it is not one."""
    if not isinstance(value, list) or len(value) > MAX_DAYS:
        return None
    try:
        return sorted({date.fromisoformat(str(x)).isoformat() for x in value})
    except ValueError:
        return None


def _apply(s: m.WatchSession, d: dict) -> dict | None:
    """Copy the fields of a create or a patch onto `s`; the first error found, or None."""
    if "title" in d:
        s.title = str(d["title"]).strip()[:300] or s.title
    if "note" in d:
        s.note = str(d["note"])[:4000]
    if "speed" in d:
        if d["speed"] not in SPEEDS:
            return {"speed": "nomaʼlum tezlik"}
        s.speed = d["speed"]
    for key in ("period_days", "total_days", "day_index"):
        if key in d:
            v = d[key]
            if not isinstance(v, int) or isinstance(v, bool) or not 0 <= v <= MAX_DAYS:
                return {key: "0 dan 400 gaça butun son"}
            setattr(s, key, v)
    for key in ("first_day", "last_day", "day"):
        if key in d:
            try:
                setattr(s, key, date.fromisoformat(str(d[key])) if d[key] else None)
            except ValueError:
                return {key: "sana YYYY-MM-DD körinişida"}
    for key in ("alert_days", "stopped_days"):
        if key in d:
            days = _days(d[key])
            if days is None:
                return {key: "sanalar röyxati"}
            # stops add up over a sitting: a page sends the ones it saw, never needs the older ones
            setattr(s, key, days if key == "alert_days" else sorted(set(s.stopped_days or []) | set(days)))
    if s.total_days:
        s.day_index = min(s.day_index, s.total_days - 1)
    # how far the tape has got only grows; a rewind to watch again keeps it
    s.furthest_index = max(s.furthest_index, s.day_index)
    return None


class WatchSessionsView(APIView):
    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request):
        qs = m.WatchSession.objects.all()
        if request.query_params.get("demo") in ("0", "1"):
            qs = qs.filter(demo=request.query_params["demo"] == "1")
        return Response([session_json(s) for s in qs[:HISTORY]])

    @extend_schema(request=OpenApiTypes.OBJECT, responses=OpenApiTypes.OBJECT)
    def post(self, request):
        d = request.data
        scope = d.get("scope")
        if scope not in dict(m.WATCH_SCOPES):
            return Response({"scope": "wall yoki market"}, status=status.HTTP_400_BAD_REQUEST)
        code = str(d.get("market_code") or "").strip()[:80]
        if scope == "market" and not code:
            return Response({"market_code": "bozor kodi kerak"}, status=status.HTTP_400_BAD_REQUEST)
        s = m.WatchSession(
            scope=scope,
            market_code=code if scope == "market" else "",
            title="Kuzatuv devori" if scope == "wall" else code,
            demo=bool(d.get("demo")),
            period_days=30,
        )
        err = _apply(s, d)
        if err:
            return Response(err, status=status.HTTP_400_BAD_REQUEST)
        s.save()
        return Response(session_json(s), status=status.HTTP_201_CREATED)


class WatchSessionView(APIView):
    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request, session_id: int):
        return Response(session_json(get_object_or_404(m.WatchSession, id=session_id)))

    @extend_schema(request=OpenApiTypes.OBJECT, responses=OpenApiTypes.OBJECT)
    def patch(self, request, session_id: int):
        s = get_object_or_404(m.WatchSession, id=session_id)
        # what a sitting watches is fixed; only where it is and what was noted changes
        fixed = {"scope", "market_code", "demo"} & set(request.data)
        if fixed:
            return Response({sorted(fixed)[0]: "özgartirib bölmaydi"}, status=status.HTTP_400_BAD_REQUEST)
        err = _apply(s, request.data)
        if err:
            return Response(err, status=status.HTTP_400_BAD_REQUEST)
        s.save()
        return Response(session_json(s))

    def delete(self, request, session_id: int):
        get_object_or_404(m.WatchSession, id=session_id).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
