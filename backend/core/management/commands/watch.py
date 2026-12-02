"""Check watched documents for new versions.

    python manage.py watch                       # uses data/watchlist.yaml
    python manage.py watch --watchlist other.yaml

Each watchlist entry has `url` and optionally `doc_id`. Entries without
`doc_id` are matched to a document by URL. A new version is stored only when
the text changed (same content hash means no new version). Run it daily from
the OS scheduler (cron / Windows Task Scheduler).
"""

from __future__ import annotations

from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

import yaml
from django.conf import settings
from django.core.management.base import BaseCommand

from core import models as m
from core import services
from ziyrak.diff import diff_versions
from ziyrak.ingest.fetch import fetch_text


class Command(BaseCommand):
    help = "Fetch watched URLs and store new versions."

    def add_arguments(self, parser):
        parser.add_argument("--watchlist", default=str(settings.ROOT_DIR / "data" / "watchlist.yaml"))

    def handle(self, *args, watchlist: str, **opts):
        entries = yaml.safe_load(Path(watchlist).read_text(encoding="utf-8")) or []
        store = services.get_store()
        for entry in entries:
            url = entry["url"]
            doc = (
                m.Document.objects.filter(id=entry["doc_id"]).first()
                if entry.get("doc_id")
                else m.Document.objects.filter(url=url).first()
            )
            if doc is None:
                self.stderr.write(f"? no document for {url}; add it in the UI first")
                continue
            try:
                text = fetch_text(url)
            except Exception as e:  # one broken site must not stop the run
                self.stderr.write(f"! {doc.company}: {type(e).__name__}: {e}")
                continue
            previous = doc.versions.order_by("-fetched_at", "-id").first()
            vid, created = store.add_version(doc.id, text, datetime.now(timezone.utc))
            if not created:
                self.stdout.write(f"= {doc.company}: no change")
                continue
            summary = Counter(i["op"] for i in diff_versions(previous.text, text)) if previous else {}
            self.stdout.write(
                self.style.WARNING(
                    f"+ {doc.company}: new version {vid} "
                    f"(changed {summary.get('changed', 0)}, added {summary.get('added', 0)}, "
                    f"removed {summary.get('removed', 0)})"
                )
            )
