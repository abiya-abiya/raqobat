"""Polite HTTP for the market radar: an allow-list of public UZEX pages, a plain user agent, a short
timeout. Pages that robots.txt closes (offer cards, sums, cabinets, search) can never be requested."""

from __future__ import annotations

from urllib.parse import urlsplit

import httpx

USER_AGENT = "ZiyrakRadar/0.1"
TIMEOUT = 20.0
SPOT_URL = "https://uzex.uz/Trade/NewSpotTable?Length=500&Page=1&Offset=0"
DEALS_URL = "https://uzex.uz/Trade/List?Length=500&Page=1&Offset=0"
ALLOWED = ("https://uzex.uz/Trade/NewSpotTable", "https://uzex.uz/Trade/List")


def deals_page_url(page: int) -> str:
    """An older page of the public deal list: page 1 is the newest 500 deals, each next page goes further back."""
    return f"https://uzex.uz/Trade/List?page={page}&status=1&length=500"


def allowed(url: str) -> bool:
    parts = urlsplit(url)
    base = f"{parts.scheme}://{parts.netloc}{parts.path}"
    return base in ALLOWED


def polite_get(url: str, client: httpx.Client | None = None) -> bytes:
    """GET an allowed page; anything else raises PermissionError before any request is made."""
    if not allowed(url):
        raise PermissionError(f"not on the radar allow-list: {url}")
    own = client is None
    client = client or httpx.Client(headers={"User-Agent": USER_AGENT}, timeout=TIMEOUT, follow_redirects=True)
    try:
        resp = client.get(url)
        resp.raise_for_status()
        return resp.content
    finally:
        if own:
            client.close()
