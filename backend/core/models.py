"""Persistence for documents, versions, clauses and findings."""

from __future__ import annotations

from django.db import models

from ziyrak.models import TAXONOMY

SEVERITY_CHOICES = [("low", "low"), ("medium", "medium"), ("high", "high")]
DECISION_CHOICES = [("pending", "pending"), ("confirmed", "confirmed"), ("rejected", "rejected")]
RUN_STATUS_CHOICES = [("none", "none"), ("running", "running"), ("done", "done"), ("partial", "partial")]
CATEGORY_CHOICES = [(c, c) for c in TAXONOMY]


class Document(models.Model):
    company = models.CharField(max_length=200)
    title = models.CharField(max_length=300)
    profile = models.CharField(max_length=50)
    url = models.URLField(max_length=1000, null=True, blank=True)
    synthetic = models.BooleanField(default=False)
    collection = models.ForeignKey(
        "Collection", on_delete=models.SET_NULL, null=True, blank=True, related_name="documents"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["company", "title"]

    def __str__(self) -> str:
        return f"{self.company}: {self.title}"


class Version(models.Model):
    document = models.ForeignKey(Document, on_delete=models.CASCADE, related_name="versions")
    text = models.TextField()
    content_hash = models.CharField(max_length=64)
    fetched_at = models.DateTimeField()
    effective_date = models.DateField(null=True, blank=True)
    run_status = models.CharField(max_length=10, choices=RUN_STATUS_CHOICES, default="none")
    run_info = models.JSONField(default=dict, blank=True)

    class Meta:
        ordering = ["fetched_at", "id"]
        constraints = [
            models.UniqueConstraint(fields=["document", "content_hash"], name="unique_version_content")
        ]

    def __str__(self) -> str:
        return f"{self.document} @ {self.fetched_at:%Y-%m-%d}"


class Clause(models.Model):
    id = models.CharField(primary_key=True, max_length=40)
    version = models.ForeignKey(Version, on_delete=models.CASCADE, related_name="clauses")
    position = models.PositiveIntegerField()
    number = models.CharField(max_length=40, null=True, blank=True)
    text = models.TextField()
    start = models.PositiveIntegerField()
    end = models.PositiveIntegerField()
    analyzed = models.BooleanField(default=False)

    class Meta:
        ordering = ["version", "position"]

    def __str__(self) -> str:
        return f"{self.number or self.position}: {self.text[:60]}"


class Finding(models.Model):
    version = models.ForeignKey(Version, on_delete=models.CASCADE, related_name="findings")
    clause = models.ForeignKey(Clause, on_delete=models.CASCADE, related_name="findings")
    unfair = models.BooleanField()
    category = models.CharField(max_length=40, choices=CATEGORY_CHOICES, null=True, blank=True)
    law_refs = models.JSONField(default=list, blank=True)
    severity = models.CharField(max_length=10, choices=SEVERITY_CHOICES, null=True, blank=True)
    rationale = models.TextField(blank=True)
    quote = models.TextField(blank=True)
    model = models.CharField(max_length=80, blank=True)
    decision = models.CharField(max_length=10, choices=DECISION_CHOICES, default="pending")
    note = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    reviewed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["version", "clause__position", "id"]

    def __str__(self) -> str:
        return f"{self.category or '-'} ({self.severity or '-'})"


class LegalSource(models.Model):
    """A law, regulation or internal rule set, split into articles."""

    KIND_CHOICES = [("builtin", "builtin"), ("lexuz", "lexuz"), ("url", "url"), ("file", "file"), ("text", "text")]

    code = models.SlugField(max_length=40, unique=True)
    title = models.CharField(max_length=300)
    act = models.CharField(max_length=400, blank=True)
    url = models.URLField(max_length=1000, null=True, blank=True)
    kind = models.CharField(max_length=10, choices=KIND_CHOICES, default="text")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["kind", "title"]

    def __str__(self) -> str:
        return self.title


class SourceArticle(models.Model):
    source = models.ForeignKey(LegalSource, on_delete=models.CASCADE, related_name="articles")
    article = models.CharField(max_length=40)
    title = models.CharField(max_length=500, blank=True)
    text = models.TextField(blank=True)
    position = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["source", "position"]
        constraints = [models.UniqueConstraint(fields=["source", "article"], name="unique_source_article")]

    def __str__(self) -> str:
        return f"{self.source.code}:{self.article}"


class Collection(models.Model):
    """A saved set of legal sources; a document is checked only against its collection."""

    name = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    color = models.CharField(max_length=20, default="cobalt")
    sources = models.ManyToManyField(LegalSource, related_name="collections", blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]

    def __str__(self) -> str:
        return self.name
