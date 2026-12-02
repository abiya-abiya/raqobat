"""Core data models shared by the pipeline, storage and API."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

CONSUMER_CATEGORIES = (
    "C1_unilateral_change",
    "C2_liability_exclusion",
    "C3_refund_limit",
    "C4_one_sided_dispute",
    "C5_forced_data_consent",
    "C6_auto_renewal",
)
SELLER_CATEGORIES = (
    "S1_exclusivity",
    "S2_price_parity",
    "S3_arbitrary_delisting",
    "S4_unannounced_fee_change",
    "S5_payment_delay",
    "S6_self_preferencing",
)
# Outside the 12 fixed codes: a clause that contradicts a provided article but fits no category.
OTHER_CATEGORIES = ("X_other_violation",)
TAXONOMY = CONSUMER_CATEGORIES + SELLER_CATEGORIES + OTHER_CATEGORIES
LAWS = ("competition", "consumer", "ecommerce", "advertising", "personal_data")

Severity = Literal["low", "medium", "high"]
Decision = Literal["pending", "confirmed", "rejected"]


class Clause(BaseModel):
    id: str
    doc_id: int
    version_id: int
    number: str | None = None
    text: str
    start: int
    end: int


class LawArticle(BaseModel):
    id: str
    law: str
    article: str
    title: str
    text: str
    source: str
    act: str = ""


class Finding(BaseModel):
    id: int | None = None
    version_id: int
    clause_id: str
    unfair: bool
    category: str | None = None
    law_refs: list[str] = Field(default_factory=list)
    severity: Severity | None = None
    rationale: str = ""
    quote: str = ""
    model: str = ""
    decision: Decision = "pending"
    note: str = ""


class Profile(BaseModel):
    name: str
    title: str
    categories: list[str]
    laws: list[str]
    hints: str
    # category -> phrases for the keyword baseline and the demo fake LLM
    keywords: dict[str, list[str]] = Field(default_factory=dict)
    # category -> law ids always offered to the LLM for that category
    anchors: dict[str, list[str]] = Field(default_factory=dict)
