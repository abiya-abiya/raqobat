import pytest
from django.core.management import call_command

pytestmark = pytest.mark.django_db


def test_seed_demo_loads_index_and_analyzes():
    from core import models as m

    call_command("seed_demo", "--analyze", verbosity=0)
    assert m.Document.objects.count() == 7
    seller = m.Document.objects.get(synthetic=True)
    versions = list(seller.versions.order_by("fetched_at"))
    assert len(versions) == 2
    assert str(versions[1].effective_date) == "2026-11-30"
    # keyword mode flags the synthetic exclusivity clause
    cats = set(m.Finding.objects.filter(version=versions[-1], unfair=True).values_list("category", flat=True))
    assert "S1_exclusivity" in cats

    call_command("seed_demo", verbosity=0)  # idempotent
    assert m.Document.objects.count() == 7


def test_seed_demo_creates_collections():
    from core import models as m

    call_command("seed_demo", verbosity=0)
    names = set(m.Collection.objects.values_list("name", flat=True))
    assert {"Asosiy töplam", "Marketpleys va raqobat", "Şaxsiy maʼlumotlar", "Telekom va obunalar"} <= names
    seller = m.Document.objects.get(synthetic=True)
    assert seller.collection.name == "Marketpleys va raqobat"
    assert set(seller.collection.sources.values_list("code", flat=True)) == {"competition", "ecommerce", "consumer"}
    assert m.Document.objects.filter(collection=None).count() == 0
