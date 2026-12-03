"""Give every real market a synthetic history before its first real day, then scan.

Real rows are never touched. Running it again replaces the previous synthetic history (so a new earliest real
day, for example after radar_backfill, moves the boundary). No LLM is called.
"""

from __future__ import annotations

from django.core.management.base import BaseCommand

from radar.history import clear_history, seed_history
from radar.scan import scan_all
from ziyrak.market import history as core


class Command(BaseCommand):
    help = (
        "Seed ~120 synthetic trading days (invented 'Namuna ...' sellers) before the first real day of each real "
        "market, plant collusion scenarios in some of them, and scan. --clear removes the synthetic history only."
    )

    def add_arguments(self, parser):
        parser.add_argument("--days", type=int, default=core.HISTORY_DAYS, help="trading days of history per market")
        parser.add_argument("--plant", type=int, default=8, help="markets that get a planted scenario")
        parser.add_argument("--seed", type=int, default=7)
        parser.add_argument("--clear", action="store_true", help="remove the synthetic history (and only that), then scan")
        parser.add_argument("--market", default=None, help="one market code")

    def handle(self, *args, days: int, plant: int, seed: int, clear: bool, market: str | None, **opts):
        if clear:
            self.stdout.write(f"cleared {clear_history(market)}")
        else:
            res = seed_history(days=days, plant=plant, seed=seed, code=market)
            if not res["rates_ok"]:
                self.stderr.write("warning: no Central Bank dollar rates could be read; prices ignore the dollar")
            self.stdout.write(f"seeded {res}")
        # the template sentence only: nothing here pays for an LLM
        self.stdout.write(f"scanned {scan_all(template_only=True)}")
