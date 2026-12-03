"""Load a synthetic market world (clearly marked as such) and scan it."""

from __future__ import annotations

import json
from datetime import date, timedelta

from django.core.management.base import BaseCommand, CommandError

from radar.scan import fx_dir, scan_all
from radar.store import ingest_deals, ingest_lots, ingest_registry, ingest_retail
from ziyrak.market import synthetic


def seed_world(seed: int = 7, days: int = 120, end: date | None = None, markets: int = 24, leadership: bool = False) -> dict:
    world = synthetic.generate(seed=seed, days=days, end=end or date.today() - timedelta(days=1), markets=markets)
    if leadership:  # opt-in: one market gets a planted price leader and followers
        world = synthetic.plant_leadership(world, seed)
    folder = fx_dir(True)
    folder.mkdir(parents=True, exist_ok=True)
    cache = folder / "usd.json"
    rates = json.loads(cache.read_text()) if cache.exists() else {}
    rates.update({d.isoformat(): r for d, r in world.usd.items()})
    cache.write_text(json.dumps(rates, sort_keys=True))
    return {
        "lots": ingest_lots(world.lots),
        "deals": ingest_deals(world.deals),
        "retail": ingest_retail(world.retail),
        "affiliations": ingest_registry(world.registry),
    }


class Command(BaseCommand):
    help = "Seed the radar with a synthetic market world (sellers named 'Namuna ...') and scan it."

    def add_arguments(self, parser):
        parser.add_argument("--synthetic", action="store_true", help="required: the only seed source")
        parser.add_argument("--seed", type=int, default=7)
        parser.add_argument("--days", type=int, default=120)
        parser.add_argument("--markets", type=int, default=24)
        parser.add_argument("--leadership", action="store_true", help="plant a price leader and followers in one market")

    def handle(self, *args, synthetic: bool, seed: int, days: int, markets: int, leadership: bool = False, **opts):
        if not synthetic:
            raise CommandError("only --synthetic seeding exists; real data comes from radar_collect")
        self.stdout.write(f"ingested {seed_world(seed, days, markets=markets, leadership=leadership)}")
        self.stdout.write(f"scanned {scan_all()}")
