"""Entities an inspector can put on an investigation board: markets, sellers, signals and law articles.

A board stores only `{kind}:{ref}` references; everything shown about an entity is computed here on request."""

from __future__ import annotations

import unicodedata
from dataclasses import dataclass
from datetime import date

from django.db.models import Q
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from core import library
from ziyrak.directive import law_ref_label
from ziyrak.market import screens

from . import models as m
from .history import LOT_PREFIX
from .structure import DOMINANCE_LAW, market_structure

KINDS = ("market", "seller", "signal", "law", "cartel")


@dataclass
class Found:
    kind: str
    ref: str
    obj: object
    title: str
    synthetic: bool


def _int(ref: str) -> int | None:
    return int(ref) if ref.isdigit() else None


def find(kind: str, ref: str) -> Found | None:
    """The entity behind a board reference, or None when it does not exist (any more)."""
    if kind == "market":
        mk = m.Market.objects.filter(code=ref).first()
        if mk is None:
            return None
        # "sintetik" only when the market has no real row at all: real deals without lots still make it real
        synthetic = mk.lots.filter(synthetic=True).exists() and not (
            mk.lots.filter(synthetic=False).exists() or mk.deals.filter(synthetic=False).exists()
        )
        return Found(kind, ref, mk, mk.title, synthetic)
    if kind == "seller":
        s = m.Seller.objects.filter(id=_int(ref)).first() if _int(ref) else None
        return Found(kind, ref, s, s.name, s.synthetic or s.simulated) if s else None
    if kind == "signal":
        sg = m.Signal.objects.select_related("market").filter(id=_int(ref)).first() if _int(ref) else None
        if sg is None:
            return None
        label = screens.KINDS.get(sg.kind, {}).get("label", sg.kind)
        return Found(kind, ref, sg, f"Signal: {label} · {sg.market.title}", sg.synthetic)
    if kind == "cartel":
        from .cartels import group_stats, parse_ref

        parsed = parse_ref(ref)
        mk = m.Market.objects.filter(code=parsed[0]).first() if parsed else None
        if mk is None or m.Seller.objects.filter(id__in=parsed[1]).count() != len(parsed[1]):
            return None
        stats = group_stats(mk, parsed[1])
        synthetic = mk.lots.filter(synthetic=True).exists() and not mk.lots.filter(synthetic=False).exists()
        return Found(kind, ref, (mk, stats), f"Ehtimoliy kartel · {mk.title}", synthetic)
    if kind == "law":
        library.ensure_builtin()
        a = library.article(ref)
        return Found(kind, ref, a, law_ref_label(ref), False) if a else None
    return None


def entity_title(kind: str, ref: str) -> str | None:
    f = find(kind, ref)
    return f.title if f else None


# --- presentation helpers -------------------------------------------------

LEVELS = {"low": "past", "medium": "örta", "high": "yuqori"}
DECISION_LABELS = {"pending": "Körib çiqilmoqda", "confirmed": "Tasdiqlangan", "rejected": "Rad etilgan"}
AFFILIATION_LABELS = {"director": "umumiy rahbar", "founder": "umumiy taʼsisçi", "address": "bir manzil"}


def num(x: float | None) -> str:
    if x is None:
        return "—"
    return f"{round(x):,}".replace(",", " ")


def pct(share: float) -> str:
    return f"{share * 100:.1f}".replace(".", ",") + "%"


def day(d) -> str:
    return d.strftime("%d.%m.%Y")


def span(days: list) -> str:
    if not days:
        return ""
    return day(days[0]) if len(days) == 1 else f"{day(days[0])}–{day(days[-1])}"


def lots_word(lot_id) -> str:
    """Invented history lots (HIS-...) are not UZEX lots: the source line says so."""
    return "Sintetik lotlar" if str(lot_id).startswith(LOT_PREFIX) else "UZEX lotlari"


def lots_source(lots: list[dict]) -> str:
    if not lots:
        return ""
    ids = ", ".join(f"#{x['lot_id']}" for x in lots[:3])
    more = f" va yana {len(lots) - 3}" if len(lots) > 3 else ""
    head = lots[0]
    where = f", {head['warehouse']}" if head.get("warehouse") else ""
    return f"{lots_word(head['lot_id'])} {ids}{more}, {day(head['day'])}{where}"


def ref(kind: str, ref_: str, title: str, subtitle: str = "") -> dict:
    return {"kind": kind, "ref": str(ref_), "title": title, "subtitle": subtitle}


def node_id(kind: str, ref_) -> str:
    return f"{kind}:{ref_}"


# --- relations: what a card can be expanded into -----------------------------
# Each returns [(entity ref, edge label)] in relevance order.


def _signal_sub(s: m.Signal) -> str:
    return span([s.start, s.end] if s.start != s.end else [s.start])


def _signal_title(s: m.Signal) -> str:
    return screens.KINDS.get(s.kind, {}).get("label", s.kind)


def _market_sellers(f: Found):
    st = market_structure(f.obj)
    return [(ref("seller", s["id"], s["name"], f"uluş {pct(s['share'])}"), f"uluş {pct(s['share'])}") for s in st["sellers"]]


def _market_signals(f: Found):
    return [(ref("signal", s.id, _signal_title(s), _signal_sub(s)), _signal_title(s)) for s in f.obj.signals.order_by("-score")]


def seller_markets(seller: m.Seller) -> list[tuple[m.Market, dict, dict]]:
    """Markets the seller offers in, with that market's structure and the seller's row, largest share first.

    An invented seller of a market's history is not in that market's "now" structure once real lots exist; its row
    then comes from the history (st["history"] is True), so the card still shows where it sold."""
    out = []
    for mk in m.Market.objects.filter(lots__seller=seller).distinct():
        st = market_structure(mk)
        row = next((s for s in st["sellers"] if s["id"] == seller.id), None)
        if row is None and seller.synthetic and not st["history"]:
            st = market_structure(mk, part="history")
            row = next((s for s in st["sellers"] if s["id"] == seller.id), None)
        if row:
            out.append((mk, st, row))
    out.sort(key=lambda t: -t[2]["share"])
    return out


def _seller_markets(f: Found):
    return [(ref("market", mk.code, mk.title, mk.unit), f"uluş {pct(row['share'])}") for mk, _, row in seller_markets(f.obj)]


def _seller_signals(f: Found):
    return [
        (ref("signal", s.id, f"{_signal_title(s)} · {s.market.title}", _signal_sub(s)), "signalda")
        for s in f.obj.signals.select_related("market").order_by("-score")
    ]


def _seller_affiliates(f: Found):
    s = f.obj
    out = []
    for a in m.Affiliation.objects.filter(Q(a=s) | Q(b=s)).select_related("a", "b"):
        other = a.b if a.a_id == s.id else a.a
        out.append((ref("seller", other.id, other.name, a.detail), AFFILIATION_LABELS.get(a.kind, a.kind)))
    return out


def _signal_sellers(f: Found):
    return [(ref("seller", x.id, x.name, x.region), "signalda") for x in f.obj.sellers.all()]


def _signal_laws(f: Found):
    library.ensure_builtin()
    out = []
    for r in f.obj.law_refs:
        a = library.article(r)
        out.append((ref("law", r, law_ref_label(r), a.title if a else ""), "modda"))
    return out


def _signal_market(f: Found):
    mk = f.obj.market
    return [(ref("market", mk.code, mk.title, mk.unit), "bozor")]


def _cartel_item(g: dict) -> dict:
    return ref(
        "cartel",
        g["ref"],
        f"Ehtimoliy kartel · {len(g['members'])} sotuvçi",
        f"{g['market']['title']} · uluş {pct(g['share'])} · {g['days']} kun",
    )


def _market_cartels(f: Found):
    from .cartels import market_cartels

    return [(_cartel_item(g), "kartel") for g in market_cartels(f.obj)]


def seller_cartels(seller: m.Seller) -> list[dict]:
    from .cartels import market_cartels

    out = []
    for mk in m.Market.objects.filter(lots__seller=seller).distinct():
        out.extend(g for g in market_cartels(mk) if any(x["id"] == seller.id for x in g["members"]))
    return out


def _seller_cartels(f: Found):
    return [(_cartel_item(g), "kartel aʼzosi") for g in seller_cartels(f.obj)]


def _cartel_members(f: Found):
    _, g = f.obj
    return [(ref("seller", x["id"], x["name"], f"uluş {pct(x['share'])}"), "bir narx") for x in g["members"]]


def _cartel_market(f: Found):
    mk, _ = f.obj
    return [(ref("market", mk.code, mk.title, mk.unit), "bozor")]


def _cartel_laws(f: Found):
    from .cartels import CARTEL_LAW

    library.ensure_builtin()
    a = library.article(CARTEL_LAW)
    return [(ref("law", CARTEL_LAW, law_ref_label(CARTEL_LAW), a.title if a else ""), "modda")]


def _seller_follow(f: Found, leads: bool):
    """Directed strings follower -> leader labelled "ergaşadi": `leads` lists those who follow this seller."""
    from .leadership import edge_label, seller_edges

    me = f.obj.name
    out = []
    for mk, e in seller_edges(f.obj):
        if leads and e["leader"] == me and e["follower_id"]:
            out.append((ref("seller", e["follower_id"], e["follower"], mk.title), edge_label(e), "in"))
        elif not leads and e["follower"] == me and e["leader_id"]:
            out.append((ref("seller", e["leader_id"], e["leader"], mk.title), edge_label(e), "out"))
    return out


def _seller_followers(f: Found):
    return _seller_follow(f, True)


def _seller_follows(f: Found):
    return _seller_follow(f, False)


def _market_leaders(f: Found):
    from .leadership import analyse_market, leadership_json

    a = analyse_market(f.obj)
    if a is None:
        return []
    data = leadership_json(f.obj, a)
    return [
        (ref("seller", r["id"], r["seller"], f"{len(r['followers'])} ta ergaşuvçi"), f"yetakçi · {len(r['followers'])} ergaşuvçi")
        for r in data["leaders"]
        if r["id"]
    ]


RELATIONS = {
    "market": {
        "leaders": ("Narx yetakçilari", _market_leaders),
        "sellers": ("Bozordagi sotuvçilar", _market_sellers),
        "cartels": ("Ehtimoliy kartellar", _market_cartels),
        "signals": ("Bozor signallari", _market_signals),
    },
    "seller": {
        "markets": ("Sotuvçining bozorlari", _seller_markets),
        "cartels": ("Ehtimoliy kartellar", _seller_cartels),
        "signals": ("Sotuvçi signallari", _seller_signals),
        "affiliates": ("Aloqador şaxslar", _seller_affiliates),
        "followers": ("Ergaşuvçilar", _seller_followers),
        "follows": ("Kimga ergaşadi", _seller_follows),
    },
    "cartel": {
        "members": ("Kartel aʼzolari", _cartel_members),
        "market": ("Kartel bozori", _cartel_market),
        "laws": ("Qonun moddasi", _cartel_laws),
    },
    "signal": {
        "sellers": ("Signaldagi sotuvçilar", _signal_sellers),
        "laws": ("Qonun moddalari", _signal_laws),
        "market": ("Signal bozori", _signal_market),
    },
    "law": {},
}


def _expand_menu(f: Found) -> list[dict]:
    return [{"rel": rel, "label": label, "count": len(fn(f))} for rel, (label, fn) in RELATIONS[f.kind].items()]


# --- facts -------------------------------------------------------------------


def fact(label: str, value: str, source: str | None = None, tone: str = "plain") -> dict:
    return {"label": label, "value": value, "tone": tone, "source": source or None}


def dominance_flag(market_title: str, name: str, share: float, from_history: bool = False) -> dict:
    where = " (sintetik tarix)" if from_history else ""
    return {"label": f"Ustun mavqe belgisi: {name}, {market_title} bozorida uluş {pct(share)}{where}", "law_ref": DOMINANCE_LAW}


def _market_facts(f: Found) -> tuple[str, list, list]:
    mk: m.Market = f.obj
    st = market_structure(mk)
    unit = mk.unit or "birlik"
    source = "Sintetik tarix (UZEXda bu bozor lotlari yöq)" if st.get("history") else "UZEX lotlari"
    window = f"{source}, {span(st['days'])}" if st["days"] else None
    if window is None and mk.deals.exists():  # a new market UZEX lists deals for but no lots: say why it is 0
        window = "UZEXda bu bozor lotlari yöq, faqat bitimlar"
    facts = [fact("Sotuvçilar", str(len(st["sellers"])), window)]
    if st["index"] is not None:
        facts.append(fact("Bozor indeksi", f"{num(st['index'])} söm / {unit}", f"Hajm böyiça örtaça narx, {day(st['days'][-1])}"))
    if st["sellers"]:
        facts.append(
            fact(
                "Konsentratsiya (HHI)",
                f"{num(st['hhi'])} · {LEVELS[st['level']]}",
                f"Taklif uluşlari, {len(st['days'])} savdo kuni",
                "red" if st["level"] == "high" else "plain",
            )
        )
        top = st["sellers"][0]
        facts.append(fact("Eng yirik sotuvçi", f"{top['name']}, {pct(top['share'])}", lots_source(top["lots"])))
    from .leadership import analyse_market

    lead = analyse_market(mk)
    top = lead.result.leaders()[:1] if lead else []
    if top:
        e = next(x for x in lead.result.edges if x.leader == top[0]["seller"])
        facts.append(
            fact(
                "Narx yetakçisi",
                f"{top[0]['seller']}: {len(top[0]['followers'])} ta sotuvçi narx özgarişiga ergaşadi (belgi, isbot emas)",
                _pair_source(e.as_json()),
            )
        )
    facts.append(fact("Oçiq signallar", str(mk.signals.filter(decision="pending").count())))
    flags = [dominance_flag(mk.title, s["name"], s["share"], st["history"]) for s in st["sellers"] if s["id"] in st["dominant"]]
    return f"Bozor · {unit}", facts, flags


def _seller_facts(f: Found) -> tuple[str, list, list]:
    s: m.Seller = f.obj
    rows = seller_markets(s)
    facts, flags = [], []
    for mk, st, row in rows[:8]:
        value = pct(row["share"])
        if row["price"] is not None:
            value += f" · {num(row['price'])} söm"
            if row["vs_index"] is not None and abs(row["vs_index"]) >= 0.005:
                sign = "+" if row["vs_index"] > 0 else "−"
                value += f" ({sign}{abs(round(row['vs_index'] * 100))}% indeksdan)"
        tone = "red" if row["id"] in st["dominant"] else "plain"
        facts.append(fact(f"Uluş: {mk.title}", value, lots_source(row["lots"]), tone))
        if row["id"] in st["dominant"]:
            flags.append(dominance_flag(mk.title, s.name, row["share"], st["history"]))
    for g in seller_cartels(s)[:4]:
        others = len(g["members"]) - 1
        facts.append(
            fact(
                f"Ehtimoliy kartel: {g['market']['title']}",
                f"yana {others} sotuvçi bilan bir narx, {g['days']} kun",
                _cartel_source(g),
                "red",
            )
        )
    facts += _seller_lead_facts(s)
    facts.append(fact("Bozorlar soni", str(len(rows))))
    facts.append(fact("Oçiq signallar", str(s.signals.filter(decision="pending").count())))
    if s.tin:
        facts.append(fact("STIR", s.tin))
    sub = "Sotuvçi" + (f" · {s.region}" if s.region else "")
    return sub, facts, flags


def _pair_source(e: dict) -> str | None:
    """Where to check an edge: the first event pair with its dates and lot ids."""
    if not e["pairs"]:
        return None
    p = e["pairs"][0]

    def part(name: str, key: str) -> str:
        ids = " ".join(f"#{x}" for x in p[f"{key}_lots"])
        return f"{name} {day(date.fromisoformat(p[f'{key}_day']))}" + (f" ({lots_word(p[f'{key}_lots'][0])} {ids})" if ids else "")

    return f"Narx özgarişi: {part(e['leader'], 'leader')}, {part(e['follower'], 'follower')}"


def _seller_lead_facts(s: m.Seller) -> list[dict]:
    """Price leadership is an indicator (belgi), never a flag with an article of its own."""
    from .leadership import seller_edges

    per_market: dict[str, list] = {}
    for mk, e in seller_edges(s):
        per_market.setdefault(mk.title, []).append(e)
    out = []
    for title, edges in list(per_market.items())[:3]:
        leads = [e for e in edges if e["leader"] == s.name]
        follows = [e for e in edges if e["follower"] == s.name]
        parts = []
        if leads:
            parts.append(f"{len(leads)} ta sotuvçiga yetakçilik qiladi")
        if follows:
            parts.append(f"{len(follows)} ta sotuvçiga ergaşadi")
        out.append(fact(f"Narx yetakçiligi: {title}", ", ".join(parts) + " (belgi, isbot emas)", _pair_source((leads or follows)[0])))
    return out


def _signal_facts(f: Found) -> tuple[str, list, list]:
    s: m.Signal = f.obj
    facts = [
        fact("Tur", _signal_title(s)),
        fact("Davr", _signal_sub(s), "Signal oynasi"),
        fact("Ball", f"{s.score:.2f}".replace(".", ","), None, "red" if s.severity == "high" else "plain"),
        fact("Qaror", DECISION_LABELS.get(s.decision, s.decision)),
    ]
    if s.explanation:
        facts.append(fact("Izoh", s.explanation, "Radar tahlili"))
    flags = [{"label": law_ref_label(r), "law_ref": r} for r in s.law_refs]
    return f"Signal · {s.market.title}", facts, flags


def _cartel_source(g: dict) -> str | None:
    lots = g["lots"]
    if not lots:
        return None
    ids = ", ".join(f"#{x['lot_id']}" for x in lots[:4])
    more = f" va yana {len(lots) - 4}" if len(lots) > 4 else ""
    return f"{lots_word(lots[0]['lot_id'])} {ids}{more}, {day(lots[0]['day'])}"


def _cartel_facts(f: Found) -> tuple[str, list, list]:
    mk, g = f.obj
    unit = mk.unit or "birlik"
    n = len(g["members"])
    facts = [
        fact("Aʼzolar", f"{n} sotuvçi", None),
        fact("Umumiy uluş", pct(g["share"]), f"Taklif uluşlari, {g['window_days']} savdo kuni"),
    ]
    if g["price"] is not None:
        facts.append(
            fact(
                "Narx",
                f"{num(g['price'])} söm / {unit}, farq {pct(g['spread'])}",
                _cartel_source(g),
                "red" if g["days"] else "plain",
            )
        )
    facts.append(fact("Bir narxda", f"{g['days']} kun, {g['window_days']} savdo kunidan", "Narxlar ±0,5% ichida, kamida 3 sotuvçi"))
    if g["window_days"] > 1:
        facts.append(
            fact(
                "Narxni birga özgartirdi",
                f"{g['moved_together']} marta" if g["moved_together"] else "kuzatilmadi",
                "Aʼzolarning kamida uçdan ikkisi bir kunda bir tomonga 0,5% dan köp",
                "red" if g["moved_together"] else "plain",
            )
        )
    if g["regulated"]:
        facts.append(fact("Tartibga solingan narx", g["regulated_note"] or "Inspektor belgilagan", "Inspektor belgisi"))
    if g["all_sellers"]:
        facts.append(fact("Eʼtibor", "Bozordagi barça sotuvçilar bir narxda: narx davlat tomonidan tartibga solingan bölişi mumkin"))
    facts.append(
        fact("Ehtiyot", "Bir xil narx kelişuvsiz ham bölişi mumkin: birja boşlanğiç narxi, tartibga solingan narx yoki umumiy xarajat.")
    )
    flags = []
    if g["days"] and not g["regulated"]:
        label = "Kelişuv yoki muvofiqlaştirilgan harakat belgisi: bir bozorda bir narx"
        if g["moved_together"]:
            label += f", narx {g['moved_together']} marta birga özgargan"
        flags.append({"label": label, "law_ref": g["law_ref"]})
    return f"{n} sotuvçi · uluş {pct(g['share'])}", facts, flags


def _law_facts(f: Found) -> tuple[str, list, list]:
    a = f.obj
    text = a.text if len(a.text) <= 280 else a.text[:279].rstrip() + "…"
    return "Qonun moddasi", [fact("Modda", a.title, a.act or None), fact("Matn", text, a.source or None)], []


FACTS = {"market": _market_facts, "seller": _seller_facts, "signal": _signal_facts, "law": _law_facts, "cartel": _cartel_facts}
LINKS = {
    "market": lambda f: f"/radar/bozor/{f.ref}",
    "seller": lambda f: f"/radar/sotuvchi/{f.ref}",
    "signal": lambda f: f"/radar/bozor/{f.obj.market_id}",
    "law": lambda f: None,
    "cartel": lambda f: f"/radar/bozor/{f.obj[0].code}",
}


def entity_json(f: Found) -> dict:
    subtitle, facts, flags = FACTS[f.kind](f)
    return {
        "kind": f.kind,
        "ref": f.ref,
        "title": f.title,
        "subtitle": subtitle,
        "synthetic": f.synthetic,
        "facts": facts,
        "flags": flags,
        "expand": _expand_menu(f),
        "link": LINKS[f.kind](f),
    }


class EntityView(APIView):
    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request, kind: str, ref: str):
        f = find(kind, ref)
        if f is None:
            return Response({"detail": "topilmadi"}, status=status.HTTP_404_NOT_FOUND)
        return Response(entity_json(f))


EXPAND_CAP = 25
SEARCH_CAP = 8
SEARCH_LAWS = ("competition",)


def _edge(src: str, row: tuple) -> dict:
    """A string from the source card to the item. A row may add a direction: "out" = an arrow from the source
    to the item, "in" = an arrow from the item to the source; without one the string has no arrowhead."""
    item, label = row[0], row[1]
    other = node_id(item["kind"], item["ref"])
    way = row[2] if len(row) > 2 else None
    if way is None:
        return {"a": src, "b": other, "label": label}
    a, b = (src, other) if way == "out" else (other, src)
    return {"a": a, "b": b, "label": label, "directed": True}


class ExpandView(APIView):
    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request, kind: str, ref: str, rel: str):
        f = find(kind, ref)
        if f is None:
            return Response({"detail": "topilmadi"}, status=status.HTTP_404_NOT_FOUND)
        if rel not in RELATIONS[kind]:
            return Response({"detail": "nomaʼlum boğlaniş"}, status=status.HTTP_400_BAD_REQUEST)
        found = RELATIONS[kind][rel][1](f)
        src = node_id(kind, ref)
        items = [row[0] for row in found[:EXPAND_CAP]]
        edges = [_edge(src, row) for row in found[:EXPAND_CAP]]
        return Response({"items": items, "edges": edges, "total": len(found)})


_APOSTROPHES = str.maketrans("", "", "'`‘’ʻʼ")


def fold(text: str) -> str:
    """A search key that reads the new alphabet (Ş Ç Ğ Ö), the old one (sh ch g' o') and plain letters alike."""
    t = (text or "").casefold().translate(_APOSTROPHES).replace("sh", "s").replace("ch", "c")
    return "".join(c for c in unicodedata.normalize("NFD", t) if not unicodedata.combining(c))


def _match(q: str, *texts: str) -> bool:
    return any(q in fold(t) for t in texts)


class SearchView(APIView):
    """Python-side matching: SQLite's LIKE folds case only for ASCII, and names here are Cyrillic or Uzbek Latin."""

    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request):
        raw = request.query_params.get("q", "").strip()
        q = fold(raw)
        out = {"markets": [], "sellers": [], "laws": []}
        if len(q) < 2:
            return Response(out)
        for mk in m.Market.objects.all():
            if _match(q, mk.title, mk.code):
                out["markets"].append(ref("market", mk.code, mk.title, mk.unit))
                if len(out["markets"]) >= SEARCH_CAP:
                    break
        for s in m.Seller.objects.all().order_by("name"):
            if _match(q, s.name, s.tin or ""):
                out["sellers"].append(ref("seller", s.id, s.name, s.region))
                if len(out["sellers"]) >= SEARCH_CAP:
                    break
        library.ensure_builtin()
        from core import models as cm

        rows = cm.SourceArticle.objects.filter(source__code__in=SEARCH_LAWS).select_related("source")
        exact = [r for r in rows if r.article == raw]
        rest = [r for r in rows if r.article != raw and _match(q, r.title)]
        for r in (exact + rest)[:SEARCH_CAP]:
            law_id = f"{r.source.code}:{r.article}"
            out["laws"].append(ref("law", law_id, law_ref_label(law_id), r.title))
        return Response(out)


class CartelsView(APIView):
    """Possible cartels: all markets, or one with ?market=code; ?days= is the window in trading days."""

    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request):
        from .cartels import all_cartels, market_cartels
        from .structure import WINDOW_DAYS
        from .views import period_days

        days = period_days(request, WINDOW_DAYS, hi=365)
        code = request.query_params.get("market")
        if code:
            mk = m.Market.objects.filter(code=code).first()
            items = market_cartels(mk, days) if mk else []
        else:
            items = all_cartels(days)
        return Response({"items": items, "days": days})
