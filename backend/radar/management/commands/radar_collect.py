"""Collect UZEX lots and deals once, or keep collecting during trading hours (--loop)."""

from __future__ import annotations

import time

from django.core.management.base import BaseCommand
from django.utils import timezone

from radar.collector import collect_once, in_trading_hours

MIN_INTERVAL = 300
MAX_BACKOFF = 1800


class Command(BaseCommand):
    help = "Fetch the public UZEX lot and deal tables into the radar (polite: 5 minutes or more apart)."

    def add_arguments(self, parser):
        parser.add_argument("--loop", action="store_true", help="keep running; collect only in trading hours")
        parser.add_argument("--interval", type=int, default=MIN_INTERVAL, help="seconds between passes (>= 300)")
        parser.add_argument("--scan", action="store_true", help="rescan the markets after each pass with new rows")
        parser.add_argument("--replay", action="store_true", help="rebuild real rows from the archived raw pages, then exit")

    def handle(self, *args, loop: bool, interval: int, scan: bool, replay: bool, **opts):
        if replay:
            from radar.collector import replay_archive

            self.stdout.write(str(replay_archive()))
            if scan:
                from radar.scan import scan_all

                self.stdout.write(str(scan_all()))
            return
        interval = max(MIN_INTERVAL, interval)
        if not loop:
            self._pass(scan)
            return
        wait = interval
        while True:
            if in_trading_hours(timezone.now()):
                ok = self._pass(scan)
                wait = interval if ok else min(MAX_BACKOFF, wait * 2)
            else:
                wait = interval
            time.sleep(wait)

    def _pass(self, scan: bool) -> bool:
        res = collect_once()
        self.stdout.write(f"{timezone.localtime():%H:%M} lots +{res['lots']}, deals +{res['deals']}, ok={res['ok']}")
        if res["error"]:
            self.stderr.write(res["error"])
        if scan and (res["lots"] or res["deals"]):
            from radar.scan import scan_all

            self.stdout.write(str(scan_all()))
        return res["ok"]
