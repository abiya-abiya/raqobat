"""Common cost factors. A price that rises only because the sum fell against the dollar is not a
signal, so screens look at prices divided by the USD rate raised to the market's fx_beta.

Rates come from the Central Bank of Uzbekistan's public JSON archive and are cached on disk.
"""

from __future__ import annotations

import json
from collections.abc import Callable
from datetime import date
from pathlib import Path

import httpx

CBU_URL = "https://cbu.uz/uz/arkhiv-kursov-valyut/json/USD/{day}/"
FALLBACK_RATE = 12_000.0


def _cbu_get(url: str) -> bytes:
    with httpx.Client(headers={"User-Agent": "ZiyrakRadar/0.1"}, timeout=20.0) as client:
        resp = client.get(url)
        resp.raise_for_status()
        return resp.content


def usd_rates(days: list[date], cache_dir: Path, get: Callable[[str], bytes] | None = None) -> tuple[dict[date, float], bool]:
    """USD/UZS for every day. Missing days carry the last known rate forward (and back, at the start).
    `ok` is False only when no rate at all could be read: then every day gets one flat rate."""
    get = get or _cbu_get
    cache_dir.mkdir(parents=True, exist_ok=True)
    cache_file = cache_dir / "usd.json"
    cache: dict[str, float] = json.loads(cache_file.read_text()) if cache_file.exists() else {}
    fetched = False
    for d in days:
        key = d.isoformat()
        if key in cache:
            continue
        try:
            rows = json.loads(get(CBU_URL.format(day=key)))
            cache[key] = float(rows[0]["Rate"])
            fetched = True
        except Exception:
            continue
    if fetched:
        cache_file.write_text(json.dumps(cache, sort_keys=True))
    known = [cache[d.isoformat()] for d in days if d.isoformat() in cache]
    if not known:
        return {d: FALLBACK_RATE for d in days}, False
    out: dict[date, float] = {}
    last = known[0]
    for d in days:
        last = cache.get(d.isoformat(), last)
        out[d] = last
    return out, True


def adjust(prices: list[float | None], rates: list[float], beta: float) -> list[float | None]:
    """Prices in "constant dollar" terms relative to the first day: p / (rate_t / rate_0) ** beta."""
    if not rates:
        return list(prices)
    base = rates[0]
    return [None if p is None else p / ((r / base) ** beta) for p, r in zip(prices, rates)]
