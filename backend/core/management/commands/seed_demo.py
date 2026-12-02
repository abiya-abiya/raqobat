"""Load the demo corpus (data/docs/index.yaml) into the database.

    python manage.py seed_demo             # sources, collections, documents and versions
    python manage.py seed_demo --analyze   # also analyze every version
    python manage.py seed_demo --reset     # delete all documents first

Analysis uses the configured LLM: the free keyword mode when no API key is
set or ZIYRAK_FAKE_LLM=1, otherwise Claude (which costs money).
"""

from __future__ import annotations

from datetime import date, datetime, time
from zoneinfo import ZoneInfo

import yaml
from django.conf import settings
from django.core.management.base import BaseCommand

from core import library
from core import models as m
from core import services

TZ = ZoneInfo("Asia/Tashkent")

# Demo collections: name -> (description, built-in law codes)
COLLECTIONS = {
    "Marketpleys va raqobat": (
        "Marketpleys ofertalari va sotuvçi şartnomalari: raqobat, elektron tijorat va isteʼmolçi huquqlari.",
        ["competition", "ecommerce", "consumer"],
    ),
    "Şaxsiy maʼlumotlar": (
        "Maxfiylik siyosatlari va rozilik şakllari.",
        ["personal_data", "consumer"],
    ),
    "Telekom va obunalar": (
        "Aloqa operatorlari, obuna va sodiqlik dasturlari.",
        ["consumer", "advertising", "personal_data"],
    ),
}


def ensure_collections() -> dict[str, m.Collection]:
    library.import_builtin_sources()
    out = {library.DEFAULT_COLLECTION: library.default_collection()}
    for name, (description, codes) in COLLECTIONS.items():
        col, created = m.Collection.objects.get_or_create(name=name, defaults={"description": description})
        if created:
            col.sources.set(m.LegalSource.objects.filter(code__in=codes))
        out[name] = col
    return out


class Command(BaseCommand):
    help = "Load data/docs/index.yaml into the database."

    def add_arguments(self, parser):
        parser.add_argument("--analyze", action="store_true", help="run the analysis on every version")
        parser.add_argument("--reset", action="store_true", help="delete all documents first")

    def handle(self, *args, analyze=False, reset=False, **opts):
        docs_dir = settings.ROOT_DIR / "data" / "docs"
        index = yaml.safe_load((docs_dir / "index.yaml").read_text(encoding="utf-8"))
        if reset:
            m.Document.objects.all().delete()
        collections = ensure_collections()
        store = services.get_store()
        loaded = []
        for entry in index["documents"]:
            col = collections.get(entry.get("collection") or library.DEFAULT_COLLECTION, collections[library.DEFAULT_COLLECTION])
            doc = m.Document.objects.filter(company=entry["company"], title=entry["title"]).first()
            doc_id = doc.id if doc else store.add_document(
                entry["company"], entry["title"], entry["profile"], entry.get("url"), bool(entry.get("synthetic"))
            )
            m.Document.objects.filter(id=doc_id, collection=None).update(collection=col)
            for ver in entry["versions"]:
                text = (docs_dir / entry["slug"] / ver["file"]).read_text(encoding="utf-8")
                fetched = datetime.combine(date.fromisoformat(str(ver["date"])), time(9, 0), tzinfo=TZ)
                eff = ver.get("effective_date")
                vid, created = store.add_version(doc_id, text, fetched, date.fromisoformat(str(eff)) if eff else None)
                loaded.append((vid, entry["profile"], col.id))
                if created:
                    self.stdout.write(f"  + {entry['company']} {ver['date']}")
        self.stdout.write(self.style.SUCCESS(f"{len(index['documents'])} documents, {len(loaded)} versions"))
        if analyze:
            for vid, profile, col_id in loaded:
                services.run_analysis(vid, profile, col_id)
                v = m.Version.objects.get(id=vid)
                self.stdout.write(f"  analyzed version {vid}: {v.run_status}, {v.findings.filter(unfair=True).count()} unfair")
