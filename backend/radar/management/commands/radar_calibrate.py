"""Measure how often replay events fall inside planted collusions and write the calibration table."""

import json

from django.core.management.base import BaseCommand, CommandError

from radar.replay import calibration_path
from ziyrak.market.replay_calib import build_table


def parse_seeds(text: str) -> list[int]:
    try:
        out: list[int] = []
        for part in text.split(","):
            a, _, b = part.partition("-")
            out += range(int(a), int(b or a) + 1)
    except ValueError as exc:
        raise CommandError(f"seeds: use 1-30 or 1,3,5 ({exc})") from exc
    return out


class Command(BaseCommand):
    help = "Replay synthetic worlds through the event rules and write replay_calibration.json."

    def add_arguments(self, parser):
        parser.add_argument("--seeds", default="1-30")
        parser.add_argument("--days", type=int, default=120)
        parser.add_argument("--markets", type=int, default=24)

    def handle(self, *args, seeds: str, days: int, markets: int, **opts):
        table = build_table(parse_seeds(seeds), days=days, markets=markets)
        path = calibration_path()
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(table, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        for kind, rows in table["kinds"].items():
            cells = ", ".join(f"{r['lo']:.1f}-{r['hi']:.1f}: {r['true']}/{r['n']}" for r in rows)
            self.stdout.write(f"{kind}: {cells}")
        self.stdout.write(f"written {path.name}")
