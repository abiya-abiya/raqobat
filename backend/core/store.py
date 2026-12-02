"""Store implementation over the Django ORM.

Implements the storage interface the core pipeline uses (plan Task 3), so
the ziyrak package never imports Django.
"""

from __future__ import annotations

import hashlib
import re
from datetime import date, datetime
from typing import Literal

from django.db import IntegrityError, transaction
from django.db.models import Count
from django.utils import timezone

from ziyrak.models import Clause as ClauseModel
from ziyrak.models import Finding as FindingModel

from . import models as m

DECISIONS = {"pending", "confirmed", "rejected"}


def content_hash(text: str) -> str:
    normalized = re.sub(r"\s+", " ", text).strip()
    return hashlib.sha256(normalized.encode("utf-8")).hexdigest()


def _finding_out(f: m.Finding) -> FindingModel:
    return FindingModel(
        id=f.id,
        version_id=f.version_id,
        clause_id=f.clause_id,
        unfair=f.unfair,
        category=f.category,
        law_refs=list(f.law_refs or []),
        severity=f.severity,
        rationale=f.rationale,
        quote=f.quote,
        model=f.model,
        decision=f.decision,
        note=f.note,
    )


class DjangoStore:
    def add_document(
        self, company: str, title: str, profile: str, url: str | None, synthetic: bool = False
    ) -> int:
        doc = m.Document.objects.create(
            company=company, title=title, profile=profile, url=url or None, synthetic=synthetic
        )
        return doc.id

    def add_version(
        self, doc_id: int, text: str, fetched_at: datetime, effective_date: date | None = None
    ) -> tuple[int, bool]:
        h = content_hash(text)
        existing = m.Version.objects.filter(document_id=doc_id, content_hash=h).first()
        if existing:
            return existing.id, False
        try:
            with transaction.atomic():
                v = m.Version.objects.create(
                    document_id=doc_id,
                    text=text,
                    content_hash=h,
                    fetched_at=fetched_at,
                    effective_date=effective_date,
                )
        except IntegrityError:  # concurrent insert of the same content
            v = m.Version.objects.get(document_id=doc_id, content_hash=h)
            return v.id, False
        return v.id, True

    def versions(self, doc_id: int) -> list[dict]:
        rows = (
            m.Version.objects.filter(document_id=doc_id)
            .annotate(n_findings=Count("findings"))
            .order_by("fetched_at", "id")
        )
        return [
            {
                "id": v.id,
                "doc_id": v.document_id,
                "fetched_at": v.fetched_at,
                "effective_date": v.effective_date,
                "content_hash": v.content_hash,
                "run_status": v.run_status,
                "run_info": v.run_info,
                "n_findings": v.n_findings,
                "length": len(v.text),
            }
            for v in rows
        ]

    def version_text(self, version_id: int) -> str:
        return m.Version.objects.values_list("text", flat=True).get(id=version_id)

    def save_clauses(self, version_id: int, clauses: list[ClauseModel]) -> None:
        with transaction.atomic():
            m.Clause.objects.filter(version_id=version_id).delete()
            m.Clause.objects.bulk_create(
                [
                    m.Clause(
                        id=c.id,
                        version_id=version_id,
                        position=i,
                        number=c.number,
                        text=c.text,
                        start=c.start,
                        end=c.end,
                    )
                    for i, c in enumerate(clauses)
                ]
            )

    def clauses(self, version_id: int) -> list[ClauseModel]:
        rows = m.Clause.objects.filter(version_id=version_id).select_related("version")
        return [
            ClauseModel(
                id=c.id,
                doc_id=c.version.document_id,
                version_id=c.version_id,
                number=c.number,
                text=c.text,
                start=c.start,
                end=c.end,
            )
            for c in rows
        ]

    def save_finding(self, f: FindingModel) -> int:
        with transaction.atomic():
            row = m.Finding.objects.create(
                version_id=f.version_id,
                clause_id=f.clause_id,
                unfair=f.unfair,
                category=f.category,
                law_refs=list(f.law_refs),
                severity=f.severity,
                rationale=f.rationale,
                quote=f.quote,
                model=f.model,
                decision=f.decision,
                note=f.note,
            )
            m.Clause.objects.filter(id=f.clause_id).update(analyzed=True)
        return row.id

    def mark_analyzed(self, version_id: int, clause_ids: list[str]) -> None:
        m.Clause.objects.filter(version_id=version_id, id__in=clause_ids).update(analyzed=True)

    def findings(self, version_id: int) -> list[FindingModel]:
        return [_finding_out(f) for f in m.Finding.objects.filter(version_id=version_id)]

    def finding(self, finding_id: int) -> FindingModel:
        return _finding_out(m.Finding.objects.get(id=finding_id))

    def analyzed_clause_ids(self, version_id: int) -> set[str]:
        return set(
            m.Clause.objects.filter(version_id=version_id, analyzed=True).values_list("id", flat=True)
        )

    def review(self, finding_id: int, decision: str, note: str = "") -> None:
        if decision not in DECISIONS:
            raise ValueError(f"unknown decision: {decision}")
        m.Finding.objects.filter(id=finding_id).update(
            decision=decision, note=note, reviewed_at=timezone.now()
        )

    def list_documents(self) -> list[dict]:
        rows = m.Document.objects.annotate(n_versions=Count("versions")).order_by("company", "title")
        return [
            {
                "id": d.id,
                "company": d.company,
                "title": d.title,
                "profile": d.profile,
                "url": d.url,
                "synthetic": d.synthetic,
                "versions": d.n_versions,
                "created_at": d.created_at,
            }
            for d in rows
        ]

    def set_run_status(
        self,
        version_id: int,
        status: Literal["running", "done", "partial"],
        info: dict | None = None,
    ) -> None:
        fields: dict = {"run_status": status}
        if info is not None:
            fields["run_info"] = info
        m.Version.objects.filter(id=version_id).update(**fields)

    def run_status(self, version_id: int) -> str:
        return m.Version.objects.values_list("run_status", flat=True).get(id=version_id)
