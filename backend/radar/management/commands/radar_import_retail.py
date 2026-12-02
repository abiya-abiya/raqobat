"""Import retail receipt lines from a CSV: at,mxik,seller_tin,seller_name,region,price,qty."""

from __future__ import annotations

import csv
from datetime import datetime

from django.core.management.base import BaseCommand, CommandError

from radar.store import ingest_retail
from ziyrak.market.schema import RetailRow

COLUMNS = ["at", "mxik", "seller_tin", "seller_name", "region", "price", "qty"]


def read_rows(path: str, synthetic: bool = True) -> list[RetailRow]:
    with open(path, encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        missing = [c for c in COLUMNS if c not in (reader.fieldnames or [])]
        if missing:
            raise CommandError(f"missing columns: {', '.join(missing)}")
        return [
            RetailRow(
                at=datetime.fromisoformat(r["at"].strip()),
                mxik=r["mxik"].strip(),
                seller_tin=r["seller_tin"].strip(),
                seller_name=r["seller_name"].strip(),
                region=r["region"].strip(),
                price=float(r["price"]),
                qty=float(r["qty"] or 1),
                synthetic=synthetic,
            )
            for r in reader
        ]


class Command(BaseCommand):
    help = "Import retail prices. MXIK codes 'SYN-<market>' map straight to a market."

    def add_arguments(self, parser):
        parser.add_argument("csv")
        parser.add_argument("--real", action="store_true", help="rows are real fiscal data (default: synthetic)")

    def handle(self, *args, csv: str, real: bool, **opts):
        self.stdout.write(f"retail rows +{ingest_retail(read_rows(csv, synthetic=not real))}")
