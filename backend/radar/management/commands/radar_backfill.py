"""Optional: load older UZEX deal pages into the local database (polite: a pause between pages)."""

from __future__ import annotations

from django.core.management.base import BaseCommand

from radar.collector import BACKFILL_MAX_PAGES, backfill_deals


class Command(BaseCommand):
    help = "Load older pages of the public UZEX deal list into the local database, then rescan."

    def add_arguments(self, parser):
        parser.add_argument("--pages", type=int, default=20, help=f"read pages 2..N (N <= {BACKFILL_MAX_PAGES})")
        parser.add_argument("--no-scan", action="store_true", help="do not rescan the markets afterwards")

    def handle(self, *args, pages: int, no_scan: bool, **opts):
        pages = max(2, min(BACKFILL_MAX_PAGES, pages))
        res = backfill_deals(pages)
        self.stdout.write(f"pages {res['pages']}, deals +{res['deals']}, ok={res['ok']}")
        if res["error"]:
            self.stderr.write(res["error"])
        if res["deals"] and not no_scan:
            from radar.scan import scan_all

            self.stdout.write(str(scan_all()))
