"""Run every screen over the stored markets."""

from django.core.management.base import BaseCommand

from radar.scan import scan_all


class Command(BaseCommand):
    help = "Scan all markets and upsert signals (review decisions are kept)."

    def add_arguments(self, parser):
        parser.add_argument("--days", type=int, default=90)

    def handle(self, *args, days: int, **opts):
        self.stdout.write(str(scan_all(days)))
