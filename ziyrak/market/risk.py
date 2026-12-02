"""Scores to severities, and many signal scores to one market risk."""

from __future__ import annotations

HIGH, MEDIUM = 0.75, 0.5


def severity(score: float) -> str:
    return "high" if score >= HIGH else "medium" if score >= MEDIUM else "low"


def market_risk(scores: list[float]) -> float:
    """Chance that at least one signal is real, if each score were an independent probability."""
    keep = 1.0
    for s in scores:
        keep *= 1 - max(0.0, min(1.0, s))
    return 1 - keep
