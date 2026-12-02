"""Document profiles: which categories and laws apply to a document type."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

import yaml

from ..models import Profile

PROFILE_DIR = Path(__file__).resolve().parent

# Uzbek labels (2026 alphabet) for the UI and the directive.
CATEGORY_LABELS = {
    "C1_unilateral_change": "Şartlarni bir tomonlama özgartiriş",
    "C2_liability_exclusion": "Javobgarlikdan asossiz voz keçiş",
    "C3_refund_limit": "Pulni qaytarişni çeklaş",
    "C4_one_sided_dispute": "Nizoni bir tomonlama hal qiliş",
    "C5_forced_data_consent": "Şaxsiy maʼlumotga majburiy rozilik",
    "C6_auto_renewal": "Avtomatik uzaytiriş va yeçib oliş",
    "S1_exclusivity": "Eksklyuzivlik talabi",
    "S2_price_parity": "Narx pariteti",
    "S3_arbitrary_delisting": "Sababsiz bloklaş yoki öçiriş",
    "S4_unannounced_fee_change": "Ogohlantirişsiz komissiya özgarişi",
    "S5_payment_delay": "Tölovni keçiktiriş yoki uşlab qoliş",
    "S6_self_preferencing": "Öz tovarini ustun qöyiş",
    "X_other_violation": "Boşqa qoidabuziliş",
}

LAW_LABELS = {
    "competition": "Raqobat töğrisida",
    "consumer": "Isteʼmolçilarning huquqlarini himoya qiliş töğrisida",
    "ecommerce": "Elektron tijorat töğrisida",
    "advertising": "Reklama töğrisida",
    "personal_data": "Şaxsga doir maʼlumotlar töğrisida",
}


def list_profiles() -> list[str]:
    return sorted(p.stem for p in PROFILE_DIR.glob("*.yaml"))


@lru_cache(maxsize=None)
def load_profile(name: str) -> Profile:
    path = PROFILE_DIR / f"{name}.yaml"
    if not path.is_file():
        raise KeyError(name)
    data = yaml.safe_load(path.read_text(encoding="utf-8"))
    return Profile(**data)
