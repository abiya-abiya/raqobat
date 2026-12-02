from datetime import datetime, timezone

import pytest
from django.core.management import call_command

pytestmark = pytest.mark.django_db


def test_watch_adds_version_only_when_text_changes(tmp_path, monkeypatch):
    from core import models as m
    from core import services
    from core.management.commands import watch

    store = services.get_store()
    doc = store.add_document("Acme", "Oferta", "consumer_offer", "https://example.com/oferta")
    store.add_version(doc, "1. Komissiya 10 foiz.", datetime(2026, 11, 1, tzinfo=timezone.utc))
    watchlist = tmp_path / "watchlist.yaml"
    watchlist.write_text("- url: https://example.com/oferta\n", encoding="utf-8")

    texts = iter(["1. Komissiya 10 foiz.", "1. Komissiya 15 foiz."])
    monkeypatch.setattr(watch, "fetch_text", lambda url: next(texts))

    call_command("watch", "--watchlist", str(watchlist), verbosity=0)
    assert m.Version.objects.filter(document_id=doc).count() == 1
    call_command("watch", "--watchlist", str(watchlist), verbosity=0)
    assert m.Version.objects.filter(document_id=doc).count() == 2
