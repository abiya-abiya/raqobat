"""One pass of the live collector: fetch the public UZEX pages, archive the raw bytes, parse and store.

A failing page never removes data: the error goes to CollectorStatus and the next pass tries again.
"""

from __future__ import annotations

import gzip
import hashlib
import logging
import threading
import time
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


BACKFILL_PAUSE = 6.0  # seconds between pages: polite to a public site
BACKFILL_MAX_PAGES = 40
STALE_AFTER = 600  # a "running" row not touched for this long was left by a stopped server


def backfill_deals(
    max_pages: int = 20,
    pause: float = BACKFILL_PAUSE,
    get: Callable[[str], bytes] = fetch.polite_get,
    sleep: Callable[[float], None] = time.sleep,
    now: datetime | None = None,
) -> dict:
    """Load older deal pages (2..max_pages) into the local database, archiving each raw page like the live
    collector does. Stops at the first page without rows. Everything read stays, an error included."""
    b = m.Backfill.get()
    b.state, b.pages_total, b.pages_done, b.deals_added = "running", max(0, max_pages - 1), 0, 0
    b.started_at, b.finished_at, b.error = now or timezone.now(), None, ""
    b.save()
    out = {"pages": 0, "deals": 0, "ok": True, "error": None}
    for page in range(2, max_pages + 1):
        if page > 2:
            sleep(pause)
        url = fetch.deals_page_url(page)
        try:
            body = get(url)
            snap, fresh = _archive(url, body, now or timezone.now())
            rows = uzex.parse_deals(body.decode("utf-8", errors="replace"))
            added = ingest_deals(rows) if fresh else 0
            if fresh:
                snap.rows = len(rows)
                snap.save(update_fields=["rows"])
        except Exception as exc:  # keep what was read; the inspector sees the reason
            log.warning("radar backfill page %d failed: %s", page, exc)
            out["ok"], out["error"] = False, f"page {page}: {type(exc).__name__}: {exc}"[:300]
            break
        out["pages"] += 1
        out["deals"] += added
        b.pages_done, b.deals_added = out["pages"], out["deals"]
        b.save(update_fields=["pages_done", "deals_added", "updated_at"])
        if not rows:
            break
    b.state = "done" if out["ok"] else "error"
    b.error = out["error"] or ""
    b.finished_at = timezone.now()
    b.save()
    return out


def backfill_running() -> bool:
    b = m.Backfill.get()
    return b.state == "running" and (timezone.now() - b.updated_at).total_seconds() < STALE_AFTER


_backfill_lock = threading.Lock()


def start_backfill(pages: int) -> bool:
    """Run a backfill in a background thread, then rescan; False when one is already running."""
    with _backfill_lock:
        if backfill_running():
            return False
        m.Backfill.objects.update_or_create(pk=1, defaults={"state": "running", "pages_total": max(0, pages - 1), "pages_done": 0, "deals_added": 0, "error": "", "started_at": timezone.now(), "finished_at": None})

    def run():
        from django.db import connection

        try:
            res = backfill_deals(pages)
            if res["deals"]:
                from .scan import scan_all

                scan_all()
        except Exception as exc:  # the thread must leave a readable state behind
            log.exception("radar backfill failed")
            m.Backfill.objects.filter(pk=1).update(state="error", error=str(exc)[:300], finished_at=timezone.now())
        finally:
            connection.close()

    threading.Thread(target=run, name="radar-backfill", daemon=True).start()
    return True
