import pytest
from pydantic import ValidationError

from ziyrak.models import Finding


def test_finding_rejects_unknown_severity():
    with pytest.raises(ValidationError):
        Finding(
            id=None,
            version_id=1,
            clause_id="1:0",
            unfair=True,
            category="C1_unilateral_change",
            law_refs=[],
            severity="extreme",
            rationale="",
            quote="",
            model="fake",
        )
