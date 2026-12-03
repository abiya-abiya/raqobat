"""A demo archive for the replay: a synthetic market world recorded over a past period, built in memory.

Nothing is written to the database, so real markets never mix with invented sellers ("Namuna ..."). The frames
and events come from the same code as the live replay, and the period lies in the past, as if the recording had
been made then. Every response is marked synthetic.
"""

from __future__ import annotations

from datetime import date
from functools import lru_cache

from ziyrak.market import catalog, replay_calib, synthetic

from . import harm_api, replay

DEMO_SEED = 11
DEMO_END = date(2025, 11, 28)
DEMO_DAYS = 120
DEMO_MARKETS = 16


@lru_cache(maxsize=1)
def archive() -> dict:
    """{code: {"title", "unit", "frames", "sellers"}} with integer seller ids, for the whole recorded period."""
    world = synthetic.generate(seed=DEMO_SEED, days=DEMO_DAYS, end=DEMO_END, markets=DEMO_MARKETS)
    defs = {d.code: d for d in catalog.load()}
    names = sorted({lot.seller for lot in world.lots})
    ids = {name: i + 1 for i, name in enumerate(names)}
    out = {}
    for code, frames in replay_calib.world_frames(world).items():
        for f in frames:
            for s in f["sellers"]:
                s["id"] = ids[s["id"]]
        seen = sorted({s["id"] for f in frames for s in f["sellers"]})
        d = defs.get(code)
        out[code] = {
            "title": d.title if d else code,
            "unit": d.unit if d else "",
            "frames": frames,
            "sellers": [{"id": i, "name": names[i - 1], "synthetic": True, "simulated": False} for i in seen],
        }
    return {"days": world.days, "markets": out, "usd": world.usd, "beta": {c: d.fx_beta for c, d in defs.items()}}


def _rates(days: list) -> list[float]:
    usd = archive()["usd"]
    return [usd[d] for d in days]


def _beta(code: str) -> float:
    return archive()["beta"].get(code, 0.3)


def window(n: int) -> list:
    return archive()["days"][-n:]


def market(code: str, n: int) -> dict | None:
    rec = archive()["markets"].get(code)
    if rec is None:
        return None
    days = window(n)
    keep = set(days)
    frames = [f for f in rec["frames"] if f["day"] in keep]
    table = replay.load_calibration()
    seen = {s["id"] for f in frames for s in f["sellers"]}
    raw = replay.day_events(frames)
    return {
        "market": {"code": code, "title": rec["title"], "unit": rec["unit"], "regulated": False},
        "period_days": n,
        "days": [d.isoformat() for d in days],
        "synthetic": True,
        "sellers": [s for s in rec["sellers"] if s["id"] in seen],
        "frames": [{**f, "day": f["day"].isoformat()} for f in frames],
        "events": [replay.event_json(e, table) for e in raw],
        "harm": harm_api.track(code, frames, raw, table, _rates(days), _beta(code), rec["unit"]),
        "signals": [],
    }


def wall(n: int) -> dict:
    days = window(n)
    keep = set(days)
    table = replay.load_calibration()
    tiles, feed, tracks = [], [], []
    for code, rec in archive()["markets"].items():
        frames = [f for f in rec["frames"] if f["day"] in keep]
        events = replay.day_events(frames)
        heat: dict = {}
        for e in events:
            heat[e["day"]] = max(heat.get(e["day"], 0.0), replay.tile_heat(e, table))
        first = next((f["index"] for f in frames if f["index"]), None)
        alerts = [e for e in events if replay.is_alert(table, e["kind"], e["strength"])]
        tracks.append(harm_api.track(code, frames, events, table, _rates(days), _beta(code), rec["unit"]))
        tiles.append(
            {
                "code": code,
                "title": rec["title"],
                "risk": round(max((e["strength"] for e in alerts), default=0.0), 3),
                "synthetic": True,
                "harm": tracks[-1]["cumulative"],
                "change": [None if f["index"] is None or first is None else round(f["index"] / first - 1, 4) for f in frames],
                "heat": [round(heat.get(f["day"], 0.0), 3) for f in frames],
                "_alerts": len(alerts),
            }
        )
        feed += [{**replay.event_json(e, table), "market": {"code": code, "title": rec["title"]}} for e in alerts]
    tiles.sort(key=lambda t: (-t["_alerts"], -t["risk"], t["title"]))
    for t in tiles:
        del t["_alerts"]
    feed.sort(key=lambda e: (e["day"], e["strength"]), reverse=True)
    return {
        "period_days": n,
        "days": [d.isoformat() for d in days],
        "markets": tiles,
        "events": feed[:200],
        "harm": harm_api.wall_total(tracks, len(days)),
        "demo": {"synthetic": True, "period": [days[0].isoformat(), days[-1].isoformat()]},
    }
