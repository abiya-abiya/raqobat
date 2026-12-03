"""Download a web page or PDF and return its text."""

from __future__ import annotations

import tempfile
from pathlib import Path

import httpx

from .files import _pdf, html_to_text

USER_AGENT = "MarketPulse/0.1"
MIN_CHARS = 500


def _render_with_playwright(url: str) -> str | None:
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        return None
    with sync_playwright() as p:
        browser = p.chromium.launch()
        try:
            page = browser.new_page(user_agent=USER_AGENT)
            page.goto(url, wait_until="networkidle", timeout=60_000)
            return page.content()
        finally:
            browser.close()


def fetch_raw(url: str) -> tuple[bytes, str]:
    """Return (body, content type)."""
    with httpx.Client(
        headers={"User-Agent": USER_AGENT}, follow_redirects=True, timeout=30.0
    ) as client:
        resp = client.get(url)
        resp.raise_for_status()
        return resp.content, resp.headers.get("content-type", "")


def fetch_text(url: str) -> str:
    body, ctype = fetch_raw(url)
    if "pdf" in ctype or url.lower().endswith(".pdf"):
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "doc.pdf"
            p.write_bytes(body)
            return _pdf(p)
    html = body.decode("utf-8", errors="replace")
    text = html_to_text(html)
    if len(text) < MIN_CHARS:
        rendered = _render_with_playwright(url)
        if rendered:
            text = html_to_text(rendered) or text
    return text
