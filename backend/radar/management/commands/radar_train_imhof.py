"""Train the Imhof-screen classifier on synthetic worlds and write data/radar/imhof_model.json."""

import json
import time

from django.conf import settings
from django.core.management.base import BaseCommand

from radar.management.commands.radar_calibrate import parse_seeds
from ziyrak.market import imhof_train


class Command(BaseCommand):
    help = "Fit the logistic regression on the Imhof screens (synthetic worlds) and save imhof_model.json."

    def add_arguments(self, parser):
        parser.add_argument("--fit-seeds", default="1001-1012", help="worlds the weights are fitted on")
        parser.add_argument("--threshold-seeds", default="1013-1020", help="worlds the alarm threshold is chosen on")
        parser.add_argument("--days", type=int, default=120)
        parser.add_argument("--markets", type=int, default=24)

    def handle(self, *args, fit_seeds: str, threshold_seeds: str, days: int, markets: int, **opts):
        t0 = time.time()
        model = imhof_train.train(parse_seeds(fit_seeds), parse_seeds(threshold_seeds), days=days, markets=markets)
        path = settings.RADAR_DATA / "imhof_model.json"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(model, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        for f, w in sorted(zip(model["features"], model["weights"]), key=lambda t: -abs(t[1])):
            self.stdout.write(f"{f:24s} {w:+.3f}")
        t = model["training"]
        self.stdout.write(f"rows {t['rows']} (positive {t['positives']}); threshold {model['threshold']}; {time.time() - t0:.0f}s")
        self.stdout.write(f"written {path.name}")
