"""Price leadership: who moves first and who follows, measured against chance.

Tacit and algorithmic coordination leaves one visible trace: a seller changes its price and others copy it
within a day or two, again and again. For every seller we find price-change events on factor-adjusted
prices, then for every ordered pair A -> B count how often B moves the same way 1..LAG trading days after A.

- A move on the same day is not following: a common cost shock moves everyone at once. An event of A that B
  matches on the same day is left out of the count (it says nothing about order).
- The chance baseline shifts B's event days around the calendar (every circular shift but the near-zero ones),
  which keeps B's own rhythm and breaks its alignment with A. `expected` is the mean count over the shifts,
  `p` = (1 + shifts that did as well) / (1 + shifts), so the best possible p depends on the length of the data.
- An edge needs enough events, a high share, lift against chance, no shift matching the real count, and an order: A must precede B clearly
  more often than B precedes A (a common drift crosses thresholds in both orders).

The result is an indicator for the inspector, not proof: copying a rival's price can be lawful parallel
behaviour in an oligopoly. Every edge carries the event pairs with dates (and lot ids when known) so each claim
can be checked by hand.
"""

from __future__ import annotations

from collections import defaultdict
from collections.abc import Mapping
from dataclasses import dataclass, field
from datetime import date
from statistics import median

from .factors import adjust
from .series import Panel

MIN_MOVE = 0.03  # a smoothed price level moving by this much (relative) is an event
LAG = 3  # B follows A when it moves the same way 1..LAG trading days later
MIN_COUNT = 5  # followed events needed for an edge
MIN_SHARE = 0.6  # share of A's events (not coinciding with B's) that B followed
MIN_LIFT = 2.0  # real count over the count expected by chance
MAX_TIES = 0  # circular shifts allowed to do as well as the real data (p is then at most 1 / (shifts + 1))
MIN_ORDER = 3.0  # forward count must be at least this multiple of the reverse count
MIN_DAYS = 20
MAX_PAIRS = 40  # event pairs listed per edge


@dataclass(frozen=True)
class Event:
    seller: str
    i: int  # day index
    day: date
    direction: int  # +1 up, -1 down
    change: float  # relative move of the smoothed level


@dataclass
class Edge:
    leader: str
    follower: str
    count: int  # A's events that B followed
    opportunities: int  # A's events that B did not match on the same day
    share: float
    median_lag: float
    expected: float  # count expected by chance
    lift: float
    p: float
    reverse: int  # B's events that A followed (order check)
    pairs: list[dict] = field(default_factory=list)

    @property
    def strength(self) -> float:
        return self.share * min(1.0, self.lift / 5.0)

    def as_json(self) -> dict:
        return {
            "leader": self.leader,
            "follower": self.follower,
            "count": self.count,
            "opportunities": self.opportunities,
            "share": round(self.share, 3),
            "median_lag": self.median_lag,
            "expected": round(self.expected, 1),
            "lift": round(self.lift, 1),
            "p": round(self.p, 3),
            "reverse": self.reverse,
            "strength": round(self.strength, 3),
            "pairs": self.pairs,
            "text": explain(self),
        }


@dataclass
class Leadership:
    market: str
    days: list[date]
    events: dict[str, list[Event]]
    edges: list[Edge]

    def leaders(self) -> list[dict]:
        """Sellers followed by others, most followers first."""
        out: dict[str, dict] = {}
        for e in self.edges:
            row = out.setdefault(e.leader, {"seller": e.leader, "followers": [], "strength": 0.0})
            row["followers"].append(e.follower)
            row["strength"] += e.strength
        rows = sorted(out.values(), key=lambda r: (-len(r["followers"]), -r["strength"], r["seller"]))
        return [{**r, "strength": round(r["strength"], 3)} for r in rows]

    def as_json(self) -> dict:
        follows: dict[str, int] = defaultdict(int)
        for e in self.edges:
            follows[e.follower] += 1
        leads = {r["seller"]: len(r["followers"]) for r in self.leaders()}
        return {
            "market": self.market,
            "days": [d.isoformat() for d in self.days],
            "params": {"min_move": MIN_MOVE, "lag": LAG, "min_count": MIN_COUNT, "min_share": MIN_SHARE, "min_lift": MIN_LIFT, "max_ties": MAX_TIES},
            "sellers": [
                {"name": s, "events": len(ev), "leads": leads.get(s, 0), "follows": follows.get(s, 0)}
                for s, ev in sorted(self.events.items())
            ],
            "leaders": self.leaders(),
            "edges": [e.as_json() for e in self.edges],
            "note": NOTE,
        }


NOTE = (
    "Belgi, isbot emas: raqobatçining narxiga ergaşiş qonuniy parallel xatti-harakat bölişi mumkin. "
    "Boşqa faktlar bilan (aloqadorlik, maʼlumot almaşuvi, parallel narx) birga bölsa, 19-modda (kelişilgan harakatlar) uçun asos bölişi mumkin."
)


def explain(e: Edge) -> str:
    lo = "1" if LAG == 1 else f"1–{LAG}"
    return (
        f"{e.follower} narxni {e.leader} dan keyin {e.count} marta {lo} kun içida xuddi şu yönalişda özgartirgan "
        f"({e.opportunities} ta özgariştan); tasodifan kutilgani {e.expected:.1f} marta. "
        f"Örtaça keçikiş: {_lag(e.median_lag)} kun."
    )


def _lag(x: float) -> str:
    return str(int(x)) if x == int(x) else f"{x:.1f}".replace(".", ",")


def _level(vals: list[float | None], i: int) -> float | None:
    """Median of the last three known values at or before day i (the smoothing of screens._end)."""
    got = [v for v in vals[max(0, i - 2) : i + 1] if v is not None]
    return median(got) if got else None


def find_events(seller: str, vals: list[float | None], days: list[date], min_move: float = MIN_MOVE) -> list[Event]:
    """Steps of the smoothed price: the level leaves its last reference by `min_move`, then becomes the new
    reference. The median of three keeps a single odd quote from starting or ending an event. The event day
    is the first day in the last three whose own quote already sits on the new side."""
    out: list[Event] = []
    ref: float | None = None
    for i in range(len(vals)):
        cur = _level(vals, i)
        if cur is None or vals[i] is None:
            continue
        if ref is None:
            ref = cur
            continue
        move = cur / ref - 1
        if abs(move) < min_move:
            continue
        sign = 1 if move > 0 else -1
        start = i
        for j in range(max(0, i - 2), i + 1):
            v = vals[j]
            if v is not None and sign * (v / ref - 1) >= min_move / 2:
                start = j
                break
        out.append(Event(seller, start, days[start], sign, move))
        ref = cur
    return out


def _followed(a: list[Event], b_dir: Mapping[int, int], n: int, lag: int) -> list[tuple[Event, int]]:
    """A's events that B followed: (event, lag). Events B matched the same day, and those too near the end
    of the data to be observed, are not opportunities."""
    out = []
    for ev in a:
        if ev.i + lag >= n or b_dir.get(ev.i) == ev.direction:
            continue
        for k in range(1, lag + 1):
            if b_dir.get(ev.i + k) == ev.direction:
                out.append((ev, k))
                break
    return out


def _opportunities(a: list[Event], b_dir: Mapping[int, int], n: int, lag: int) -> int:
    return sum(1 for ev in a if ev.i + lag < n and b_dir.get(ev.i) != ev.direction)


def _chance(a: list[Event], b: list[Event], n: int, lag: int, obs: int) -> tuple[float, float, int]:
    """(expected count, p, shifts that did as well) over all circular shifts of B's events by lag+1 .. n-lag-1 days."""
    counts = []
    for k in range(lag + 1, n - lag):
        shifted = {(ev.i + k) % n: ev.direction for ev in b}
        counts.append(len(_followed(a, shifted, n, lag)))
    if not counts:
        return 0.0, 1.0, 1
    exp = sum(counts) / len(counts)
    ties = sum(1 for c in counts if c >= obs)
    return exp, (1 + ties) / (1 + len(counts)), ties


def analyse(
    panel: Panel,
    rates: list[float],
    beta: float,
    lots: Mapping[tuple[str, date], list[str]] | None = None,
    *,
    min_move: float = MIN_MOVE,
    lag: int = LAG,
) -> Leadership:
    """Leadership edges of one market. `lots` maps (seller, day) to the lot ids behind that day's price."""
    n = len(panel.days)
    adj = {s: adjust(panel.price[s], rates, beta) for s in panel.sellers}
    events = {s: find_events(s, adj[s], panel.days, min_move) for s in panel.sellers}
    if n < MIN_DAYS:
        return Leadership(panel.market, list(panel.days), events, [])
    direction = {s: {e.i: e.direction for e in ev} for s, ev in events.items()}
    edges: list[Edge] = []
    for a in panel.sellers:
        if len(events[a]) < MIN_COUNT:
            continue
        for b in panel.sellers:
            if a == b or len(events[b]) < MIN_COUNT:
                continue
            got = _followed(events[a], direction[b], n, lag)
            opp = _opportunities(events[a], direction[b], n, lag)
            if len(got) < MIN_COUNT or not opp or len(got) / opp < MIN_SHARE:
                continue
            back = len(_followed(events[b], direction[a], n, lag))
            if len(got) < MIN_ORDER * back:
                continue
            exp, p, ties = _chance(events[a], events[b], n, lag, len(got))
            lift = len(got) / max(exp, 0.5)
            if ties > MAX_TIES or lift < MIN_LIFT:
                continue
            edges.append(_edge(a, b, got, opp, exp, p, lift, back, events[b], panel, lots or {}))
    edges.sort(key=lambda e: (-e.strength, -e.count, e.leader, e.follower))
    return Leadership(panel.market, list(panel.days), events, edges)


def _edge(a, b, got, opp, exp, p, lift, back, b_events, panel, lots) -> Edge:
    by_day = {e.i: e for e in b_events}
    pairs = []
    for ev, k in got:
        fe = by_day[ev.i + k]
        pairs.append(
            {
                "leader_day": ev.day.isoformat(),
                "follower_day": fe.day.isoformat(),
                "lag": k,
                "direction": "up" if ev.direction > 0 else "down",
                "leader_change": round(ev.change, 4),
                "follower_change": round(fe.change, 4),
                "leader_lots": lots.get((a, ev.day), [])[:3],
                "follower_lots": lots.get((b, fe.day), [])[:3],
            }
        )
    return Edge(
        leader=a, follower=b, count=len(got), opportunities=opp, share=len(got) / opp,
        median_lag=float(median(k for _, k in got)), expected=exp, lift=lift, p=p, reverse=back, pairs=pairs[:MAX_PAIRS],
    )
