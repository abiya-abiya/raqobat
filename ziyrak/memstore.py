"""In-memory store with the same interface as the Django store.

Used by the CLI, the benchmark and the core tests, where no database is
needed.
"""

from __future__ import annotations

import hashlib
import re
from datetime import date, datetime

from .models import Clause, Finding

DECISIONS = {"pending", "confirmed", "rejected"}


def content_hash(text: str) -> str:
    return hashlib.sha256(re.sub(r"\s+", " ", text).strip().encode("utf-8")).hexdigest()


class MemoryStore:
    def __init__(self) -> None:
        self._docs: dict[int, dict] = {}
        self._versions: dict[int, dict] = {}
        self._clauses: dict[int, list[Clause]] = {}
        self._analyzed: dict[int, set[str]] = {}
        self._findings: dict[int, Finding] = {}

    def add_document(
        self, company: str, title: str, profile: str, url: str | None, synthetic: bool = False
    ) -> int:
        doc_id = len(self._docs) + 1
        self._docs[doc_id] = dict(
            id=doc_id, company=company, title=title, profile=profile, url=url, synthetic=synthetic
        )
        return doc_id

    def add_version(
        self, doc_id: int, text: str, fetched_at: datetime, effective_date: date | None = None
    ) -> tuple[int, bool]:
        h = content_hash(text)
        for v in self._versions.values():
            if v["doc_id"] == doc_id and v["content_hash"] == h:
                return v["id"], False
        vid = len(self._versions) + 1
        self._versions[vid] = dict(
            id=vid,
            doc_id=doc_id,
            text=text,
            content_hash=h,
            fetched_at=fetched_at,
            effective_date=effective_date,
            run_status="none",
            run_info={},
        )
        return vid, True

    def versions(self, doc_id: int) -> list[dict]:
        rows = [v for v in self._versions.values() if v["doc_id"] == doc_id]
        return sorted(
            ({k: v[k] for k in v if k != "text"} for v in rows), key=lambda v: v["fetched_at"]
        )

    def version_text(self, version_id: int) -> str:
        return self._versions[version_id]["text"]

    def save_clauses(self, version_id: int, clauses: list[Clause]) -> None:
        self._clauses[version_id] = list(clauses)

    def clauses(self, version_id: int) -> list[Clause]:
        return list(self._clauses.get(version_id, []))

    def save_finding(self, f: Finding) -> int:
        fid = len(self._findings) + 1
        self._findings[fid] = f.model_copy(update={"id": fid})
        self._analyzed.setdefault(f.version_id, set()).add(f.clause_id)
        return fid

    def mark_analyzed(self, version_id: int, clause_ids: list[str]) -> None:
        self._analyzed.setdefault(version_id, set()).update(clause_ids)

    def findings(self, version_id: int) -> list[Finding]:
        return [f for f in self._findings.values() if f.version_id == version_id]

    def finding(self, finding_id: int) -> Finding:
        return self._findings[finding_id]

    def analyzed_clause_ids(self, version_id: int) -> set[str]:
        return set(self._analyzed.get(version_id, set()))

    def review(self, finding_id: int, decision: str, note: str = "") -> None:
        if decision not in DECISIONS:
            raise ValueError(f"unknown decision: {decision}")
        f = self._findings[finding_id]
        self._findings[finding_id] = f.model_copy(update={"decision": decision, "note": note})

    def list_documents(self) -> list[dict]:
        return [
            dict(d, versions=sum(1 for v in self._versions.values() if v["doc_id"] == d["id"]))
            for d in self._docs.values()
        ]

    def set_run_status(self, version_id: int, status: str, info: dict | None = None) -> None:
        self._versions[version_id]["run_status"] = status
        if info is not None:
            self._versions[version_id]["run_info"] = info

    def run_status(self, version_id: int) -> str:
        return self._versions[version_id]["run_status"]
