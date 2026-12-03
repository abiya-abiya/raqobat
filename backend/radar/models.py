"""Storage for the market radar: markets, sellers, exchange lots and deals, retail prices,
affiliations between sellers, raw snapshots and the signals the inspector reviews.

`synthetic` marks generated demo data; `simulated` marks rows injected by the live simulation, which
can be removed without touching anything else.
"""

from __future__ import annotations

from django.db import models

DECISIONS = [("pending", "pending"), ("confirmed", "confirmed"), ("rejected", "rejected")]
SEVERITIES = [("low", "low"), ("medium", "medium"), ("high", "high")]
AFFILIATION_KINDS = [("director", "director"), ("founder", "founder"), ("address", "address")]


class Market(models.Model):
    code = models.CharField(primary_key=True, max_length=120)
    title = models.CharField(max_length=300)
    unit = models.CharField(max_length=40, blank=True)
    group = models.CharField(max_length=40, default="other")
    auto = models.BooleanField(default=False)
    fx_beta = models.FloatField(default=0.3)
    # set by the inspector: the price is fixed or capped by the state, so one price is no sign of collusion
    regulated = models.BooleanField(default=False)
    regulated_note = models.CharField(max_length=300, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["title"]

    def __str__(self) -> str:
        return self.title


class Seller(models.Model):
    name = models.CharField(max_length=300)
    tin = models.CharField(max_length=20, null=True, blank=True)
    region = models.CharField(max_length=120, blank=True)
    synthetic = models.BooleanField(default=False)
    simulated = models.BooleanField(default=False)

    class Meta:
        ordering = ["name"]
        constraints = [models.UniqueConstraint(fields=["name", "synthetic", "simulated"], name="unique_seller")]

    def __str__(self) -> str:
        return self.name


class LotObs(models.Model):
    """A lot as seen on a trading day; repeated snapshots of the same lot update one row."""

    market = models.ForeignKey(Market, on_delete=models.CASCADE, related_name="lots")
    seller = models.ForeignKey(Seller, on_delete=models.CASCADE, related_name="lots")
    lot_id = models.CharField(max_length=40)
    day = models.DateField(db_index=True)
    window = models.CharField(max_length=20, blank=True)
    product = models.CharField(max_length=400)
    unit_price = models.FloatField()  # UZS per market unit
    offered = models.FloatField()  # market units offered that day
    contracts = models.PositiveIntegerField(default=0)
    warehouse = models.CharField(max_length=300, blank=True)
    first_seen = models.DateTimeField()
    last_seen = models.DateTimeField()
    synthetic = models.BooleanField(default=False)
    simulated = models.BooleanField(default=False)

    class Meta:
        ordering = ["day", "lot_id"]
        constraints = [models.UniqueConstraint(fields=["lot_id", "day", "simulated"], name="unique_lot_day")]
        indexes = [models.Index(fields=["market", "day"], name="lot_market_day")]


class DealRow(models.Model):
    market = models.ForeignKey(Market, on_delete=models.CASCADE, related_name="deals")
    row_key = models.CharField(max_length=40, unique=True)
    deal_no = models.CharField(max_length=40, blank=True)
    contract_no = models.CharField(max_length=40, blank=True)
    product = models.CharField(max_length=400)
    day = models.DateField(db_index=True)
    price = models.FloatField()  # UZS per market unit
    qty = models.FloatField()  # market units
    total = models.FloatField()
    kind = models.CharField(max_length=40, blank=True)
    status = models.CharField(max_length=60, blank=True)
    synthetic = models.BooleanField(default=False)
    simulated = models.BooleanField(default=False)

    class Meta:
        ordering = ["day", "id"]
        indexes = [models.Index(fields=["market", "day"], name="deal_market_day")]


class RetailObs(models.Model):
    market = models.ForeignKey(Market, on_delete=models.CASCADE, related_name="retail")
    seller = models.ForeignKey(Seller, on_delete=models.CASCADE, related_name="retail")
    region = models.CharField(max_length=120)
    at = models.DateTimeField(db_index=True)
    price = models.FloatField()
    qty = models.FloatField(default=1)
    synthetic = models.BooleanField(default=True)
    simulated = models.BooleanField(default=False)

    class Meta:
        ordering = ["at"]


class Affiliation(models.Model):
    """Two sellers that may form one group of persons (competition law, art. 10)."""

    a = models.ForeignKey(Seller, on_delete=models.CASCADE, related_name="+")
    b = models.ForeignKey(Seller, on_delete=models.CASCADE, related_name="+")
    kind = models.CharField(max_length=20, choices=AFFILIATION_KINDS)
    detail = models.CharField(max_length=200, blank=True)
    synthetic = models.BooleanField(default=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["a", "b", "kind"], name="unique_affiliation")]


class Signal(models.Model):
    market = models.ForeignKey(Market, on_delete=models.CASCADE, related_name="signals")
    kind = models.CharField(max_length=40)
    start = models.DateField()
    end = models.DateField()
    score = models.FloatField()
    severity = models.CharField(max_length=10, choices=SEVERITIES)
    sellers = models.ManyToManyField(Seller, related_name="signals", blank=True)
    evidence = models.JSONField(default=dict, blank=True)
    law_refs = models.JSONField(default=list, blank=True)
    explanation = models.TextField(blank=True)
    decision = models.CharField(max_length=10, choices=DECISIONS, default="pending")
    note = models.TextField(blank=True)
    reviewed_at = models.DateTimeField(null=True, blank=True)
    synthetic = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-score", "-end"]


class Snapshot(models.Model):
    url = models.URLField(max_length=500)
    fetched_at = models.DateTimeField()
    sha256 = models.CharField(max_length=64, unique=True)
    path = models.CharField(max_length=500)
    rows = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["-fetched_at"]


BACKFILL_STATES = [("idle", "idle"), ("running", "running"), ("done", "done"), ("error", "error")]


class Backfill(models.Model):
    """One row: the optional load of older UZEX deal pages into the local database."""

    state = models.CharField(max_length=10, choices=BACKFILL_STATES, default="idle")
    pages_total = models.PositiveIntegerField(default=0)
    pages_done = models.PositiveIntegerField(default=0)
    deals_added = models.PositiveIntegerField(default=0)
    started_at = models.DateTimeField(null=True, blank=True)
    finished_at = models.DateTimeField(null=True, blank=True)
    error = models.TextField(blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    @classmethod
    def get(cls) -> "Backfill":
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj


class CollectorStatus(models.Model):
    """One row: what the live collector last did."""

    last_ok_at = models.DateTimeField(null=True, blank=True)
    last_error = models.TextField(blank=True)
    last_error_at = models.DateTimeField(null=True, blank=True)
    lots_today = models.PositiveIntegerField(default=0)
    deals_today = models.PositiveIntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)

    @classmethod
    def get(cls) -> "CollectorStatus":
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj


CASE_STATUSES = [("open", "Oçiq"), ("review", "Tekşiruvda"), ("closed", "Yopilgan")]


def empty_board() -> dict:
    return {"nodes": [], "strings": [], "notes": []}


class Case(models.Model):
    """An inspector's investigation: a saved board of entities, red strings and notes.

    The board holds references only; facts about each entity are computed when it is opened,
    so a case follows new market data. `version` guards autosave against overwriting a newer board."""

    title = models.CharField(max_length=300)
    status = models.CharField(max_length=10, choices=CASE_STATUSES, default="open")
    board = models.JSONField(default=empty_board)
    version = models.PositiveIntegerField(default=1)
    synthetic = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at", "-id"]


WATCH_SCOPES = [("wall", "Devor"), ("market", "Bozor")]


class WatchSession(models.Model):
    """One sitting in front of the replay: what was watched, over which period, where the tape stopped.

    Saved as the inspector goes, so the history lists every sitting and any of them resumes on the day it
    stopped. A demo sitting watches the synthetic archive, which is never in the database."""

    scope = models.CharField(max_length=10, choices=WATCH_SCOPES)
    market_code = models.CharField(max_length=80, blank=True)
    title = models.CharField(max_length=300)
    demo = models.BooleanField(default=False)
    period_days = models.PositiveSmallIntegerField()
    total_days = models.PositiveSmallIntegerField(default=0)
    first_day = models.DateField(null=True, blank=True)
    last_day = models.DateField(null=True, blank=True)
    day = models.DateField(null=True, blank=True)
    day_index = models.PositiveSmallIntegerField(default=0)
    furthest_index = models.PositiveSmallIntegerField(default=0)
    speed = models.PositiveSmallIntegerField(default=1)
    alert_days = models.JSONField(default=list, blank=True)
    stopped_days = models.JSONField(default=list, blank=True)
    note = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at", "-id"]
