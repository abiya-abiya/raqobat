"""One pass of the live collector: fetch the public UZEX pages, archive the raw bytes, parse and store.

A failing page never removes data: the error goes to CollectorStatus and the next pass tries again.
"""

from __future__ import annotations

import gzip
import hashlib
import logging
from collections.abc import Callable
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from ziyrak.market import fetch, uzex

from . import models as m
from .store import ingest_deals, ingest_lots

log = logging.getLogger(__name__)
TASHKENT = ZoneInfo("Asia/Tashkent")
OPEN_HOUR, CLOSE_HOUR = 9, 18


def in_trading_hours(dt: datetime) -> bool:
    local = dt.astimezone(TASHKENT) if dt.tzinfo else dt.replace(tzinfo=TASHKENT)
    return local.weekday() < 5 and OPEN_HOUR <= local.hour < CLOSE_HOUR


def _archive(url: str, body: bytes, now: datetime) -> tuple[m.Snapshot, bool]:
    sha = hashlib.sha256(body).hexdigest()
    existing = m.Snapshot.objects.filter(sha256=sha).first()
    if existing:
        return existing, False
    folder = Path(settings.RADAR_DATA) / "raw" / now.astimezone(TASHKENT).strftime("%Y-%m-%d")
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / f"{sha[:16]}.html.gz"
    path.write_bytes(gzip.compress(body))
    return m.Snapshot.objects.create(url=url, fetched_at=now, sha256=sha, path=str(path)), True


@transaction.atomic
def replay_archive() -> dict:
    """Rebuild the real lots and deals from the archived raw pages, oldest first: after a parser or
    unit fix the stored rows follow the new code without asking UZEX again. Synthetic and simulated
    rows, retail, affiliations and review decisions on surviving signals are not touched."""
    m.LotObs.objects.filter(synthetic=False, simulated=False).delete()
    m.DealRow.objects.filter(synthetic=False, simulated=False).delete()
    out = {"snapshots": 0, "lots": 0, "deals": 0}
    for snap in m.Snapshot.objects.order_by("fetched_at"):
        path = Path(snap.path)
        if not path.exists():
            continue
        html = gzip.decompress(path.read_bytes()).decode("utf-8", errors="replace")
        if snap.url.startswith("https://uzex.uz/Trade/NewSpotTable"):
            rows = uzex.parse_spot_table(html, snap.fetched_at.astimezone(TASHKENT).replace(tzinfo=None))
            out["lots"] += ingest_lots(rows)
        else:
            rows = uzex.parse_deals(html)
            out["deals"] += ingest_deals(rows)
        out["snapshots"] += 1
    m.Seller.objects.filter(synthetic=False, simulated=False, lots__isnull=True, retail__isnull=True).delete()
    return out


def collect_once(get: Callable[[str], bytes] = fetch.polite_get, now: datetime | None = None) -> dict:
    now = now or timezone.now()
    out = {"lots": 0, "deals": 0, "ok": True, "error": None}
    errors = []
    reached = 0  # pages read and parsed; one dead page must not mark the whole run as down
    for url, kind in ((fetch.SPOT_URL, "lots"), (fetch.DEALS_URL, "deals")):
        try:
            body = get(url)
            snap, fresh = _archive(url, body, now)
            if not fresh:
                reached += 1
                continue
            html = body.decode("utf-8", errors="replace")
            if kind == "lots":
                rows = uzex.parse_spot_table(html, now.astimezone(TASHKENT).replace(tzinfo=None))
                out["lots"] = ingest_lots(rows)
            else:
                rows = uzex.parse_deals(html)
                out["deals"] = ingest_deals(rows)
            snap.rows = len(rows)
            snap.save(update_fields=["rows"])
            reached += 1
        except Exception as exc:  # one bad page must not stop the other or the loop
            log.warning("radar collect %s failed: %s", kind, exc)
            errors.append(f"{kind}: {type(exc).__name__}: {exc}"[:300])
    status = m.CollectorStatus.get()
    today = now.astimezone(TASHKENT).date()
    status.lots_today = m.LotObs.objects.filter(day=today, simulated=False).count()
    latest = m.DealRow.objects.filter(simulated=False).order_by("-day").values_list("day", flat=True).first()
    status.deals_today = m.DealRow.objects.filter(day=latest, simulated=False).count() if latest else 0
    if errors:
        out["ok"], out["error"] = False, "; ".join(errors)
        status.last_error, status.last_error_at = out["error"], now
    if reached:
        status.last_ok_at = now
    status.save()
    return out
