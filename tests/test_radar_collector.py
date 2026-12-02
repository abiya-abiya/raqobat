from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import httpx
import pytest

from ziyrak.market import fetch

pytestmark = pytest.mark.django_db
FIX = Path(__file__).parent / "fixtures"
TZ = ZoneInfo("Asia/Tashkent")
NOW = datetime(2026, 12, 2, 10, 0, tzinfo=TZ)


@pytest.fixture(autouse=True)
def _radar_dir(tmp_path, settings):
    settings.RADAR_DATA = tmp_path


def _pages(spot="uzex_spot.html", deals="uzex_deals.html"):
    data = {fetch.SPOT_URL: (FIX / spot).read_bytes(), fetch.DEALS_URL: (FIX / deals).read_bytes()}
    return lambda url: data[url]


def test_polite_get_refuses_disallowed():
    for url in ("https://uzex.uz/Trade/OffersSumNew", "https://uzex.uz/Trade/Offer/163", "https://example.com/Trade/List"):
        with pytest.raises(PermissionError):
            fetch.polite_get(url)


def test_allow_list_accepts_query_strings():
    assert fetch.allowed(fetch.SPOT_URL) and fetch.allowed(fetch.DEALS_URL)


def test_collect_once_ingests_and_archives(tmp_path):
    from radar import models as m
    from radar.collector import collect_once

    res = collect_once(_pages(), NOW)
    assert res == {"lots": 6, "deals": 6, "ok": True, "error": None}
    assert m.Snapshot.objects.count() == 2
    assert all(Path(s.path).exists() and s.path.endswith(".html.gz") for s in m.Snapshot.objects.all())
    status = m.CollectorStatus.get()
    assert status.last_ok_at == NOW and status.lots_today == 6


def test_collect_once_dedupes_same_snapshot():
    from radar import models as m
    from radar.collector import collect_once

    collect_once(_pages(), NOW)
    res = collect_once(_pages(), NOW)
    assert res["lots"] == 0 and res["deals"] == 0 and res["ok"]
    assert m.Snapshot.objects.count() == 2


def test_collect_once_records_error_and_keeps_data():
    from radar import models as m
    from radar.collector import collect_once

    collect_once(_pages(), NOW)

    def broken(url):
        raise httpx.ConnectError("down")

    res = collect_once(broken, NOW)
    assert res["ok"] is False and "ConnectError" in res["error"]
    assert m.LotObs.objects.count() == 6
    status = m.CollectorStatus.get()
    assert status.last_error_at == NOW and status.last_ok_at == NOW


def test_one_failing_page_still_counts_as_a_live_collection():
    from datetime import timedelta

    from radar import models as m
    from radar.collector import collect_once

    pages = _pages()
    later = NOW + timedelta(minutes=10)

    def deals_down(url):
        if "List" in url:
            raise httpx.HTTPStatusError("500", request=httpx.Request("GET", url), response=httpx.Response(500))
        return pages(url)

    res = collect_once(deals_down, later)
    assert res["ok"] is False and res["lots"] > 0 and "deals" in res["error"]
    status = m.CollectorStatus.get()
    assert status.last_ok_at == later and status.last_error_at == later


def test_replay_archive_rebuilds_real_rows_from_raw_pages():
    from radar import models as m
    from radar.collector import collect_once, replay_archive

    collect_once(_pages(), NOW)
    m.LotObs.objects.update(unit_price=1.0)  # rows stored by an older parser
    res = replay_archive()
    assert res == {"snapshots": 2, "lots": 6, "deals": 6}
    assert m.LotObs.objects.count() == 6 and not m.LotObs.objects.filter(unit_price=1.0).exists()
    assert m.Snapshot.objects.count() == 2


def test_collect_once_reports_layout_change():
    from radar.collector import collect_once

    res = collect_once(_pages(spot="uzex_empty.html"), NOW)
    assert res["ok"] is False and "LayoutChanged" in res["error"]
    assert res["deals"] == 6


def test_in_trading_hours():
    from radar.collector import in_trading_hours

    assert in_trading_hours(datetime(2026, 12, 1, 10, 0, tzinfo=TZ))  # Tuesday
    assert not in_trading_hours(datetime(2026, 12, 5, 10, 0, tzinfo=TZ))  # Saturday
    assert not in_trading_hours(datetime(2026, 12, 1, 20, 0, tzinfo=TZ))
    assert in_trading_hours(datetime(2026, 12, 1, 5, 0, tzinfo=ZoneInfo("UTC")))  # 10:00 in Tashkent


def _empty_deals() -> bytes:
    import re

    html = (FIX / "uzex_deals.html").read_text(encoding="utf-8")
    return re.sub(r"<tr[^>]*>(?:(?!</tr>).)*?<td.*?</tr>", "", html, flags=re.S).encode()


def test_backfill_reads_older_deal_pages_until_an_empty_one():
    from radar import models as m
    from radar.collector import backfill_deals

    asked, slept = [], []
    pages = {fetch.deals_page_url(2): (FIX / "uzex_deals.html").read_bytes(), fetch.deals_page_url(3): _empty_deals()}

    def get(url):
        asked.append(url)
        return pages[url]

    res = backfill_deals(max_pages=10, pause=6.0, get=get, sleep=slept.append, now=NOW)
    assert asked == [fetch.deals_page_url(2), fetch.deals_page_url(3)]
    assert slept == [6.0]  # a pause between pages, none after the last
    assert res["deals"] == 6 and res["pages"] == 2 and res["ok"]
    b = m.Backfill.get()
    assert b.state == "done" and b.deals_added == 6 and b.pages_done == 2 and b.finished_at is not None
    assert m.Snapshot.objects.filter(url=fetch.deals_page_url(2)).exists()


def test_backfill_stops_on_error_and_keeps_what_it_read():
    from radar import models as m
    from radar.collector import backfill_deals

    def get(url):
        if url == fetch.deals_page_url(3):
            raise httpx.HTTPStatusError("500", request=httpx.Request("GET", url), response=httpx.Response(500))
        return (FIX / "uzex_deals.html").read_bytes()

    res = backfill_deals(max_pages=5, pause=0, get=get, sleep=lambda s: None, now=NOW)
    assert not res["ok"] and res["deals"] == 6
    b = m.Backfill.get()
    assert b.state == "error" and "500" in b.error and m.DealRow.objects.count() == 6


def test_deal_pages_are_on_the_allow_list():
    assert fetch.allowed(fetch.deals_page_url(7))


def test_backfill_api_reports_local_data_and_refuses_a_second_run(monkeypatch):
    from rest_framework.test import APIClient

    from radar import models as m
    from radar.collector import collect_once

    collect_once(_pages(), NOW)
    api = APIClient()
    r = api.get("/api/radar/backfill").json()
    assert r["state"] == "idle" and r["data"]["deals"]["count"] == 6 and r["data"]["lots"]["days"] >= 1
    started = []
    monkeypatch.setattr("radar.views.start_backfill", lambda pages: started.append(pages) or True)
    assert api.post("/api/radar/backfill", {"pages": 5}, format="json").status_code == 202 and started == [5]
    monkeypatch.setattr("radar.views.start_backfill", lambda pages: False)
    assert api.post("/api/radar/backfill", {"pages": 5}, format="json").status_code == 409
    assert api.post("/api/radar/backfill", {"pages": 0}, format="json").status_code == 400
