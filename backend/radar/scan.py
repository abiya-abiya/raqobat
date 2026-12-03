"""Run the screens over stored markets and keep the signals the inspector reviews.

A rescan never loses review work: a new draft that overlaps an existing signal of the same market,
kind and scope updates that signal's numbers and keeps its decision, note, law refs and review time.
"""

from __future__ import annotations

import logging
import threading
from collections import defaultdict
from dataclasses import dataclass
from datetime import date
from pathlib import Path

from django.conf import settings
from django.db import close_old_connections, connection, transaction

from ziyrak.market import factors, harm, risk, screens
from ziyrak.market.groups import affiliation_groups
from ziyrak.market.schema import RegistryRow
from ziyrak.market.series import DealPoint, PricePoint, RetailPoint, build_panel

from . import history
from . import models as m

log = logging.getLogger(__name__)
_lock = threading.Lock()
_running = False


def fx_dir(synthetic: bool) -> Path:
    """Synthetic worlds carry their own dollar; it never mixes with the Central Bank's real rates."""
    return Path(settings.RADAR_DATA) / "fx" / ("synthetic" if synthetic else "cbu")


def _no_fetch(url: str) -> bytes:
    raise OSError("synthetic rates are never fetched")


def _groups() -> dict[str, str]:
    """Seller name -> group id over the stored affiliations (union-find through shared links)."""
    links: dict[str, list[str]] = defaultdict(list)
    for a, b, pk in m.Affiliation.objects.values_list("a__name", "b__name", "pk"):
        links[a].append(f"aff{pk}")
        links[b].append(f"aff{pk}")
    return affiliation_groups(RegistryRow("", name, "", tuple(keys)) for name, keys in links.items())


def _days(market: m.Market, n: int) -> list[date]:
    lot_days = set(market.lots.values_list("day", flat=True).distinct())
    deal_days = set(market.deals.values_list("day", flat=True).distinct())
    return sorted(lot_days | deal_days)[-n:]


@dataclass
class Segment:
    """One stretch of a market on which screens may run: a whole ordinary market, or the synthetic history or the
    real part of a mixed one. Nothing is ever computed across the boundary between the two parts."""

    part: str  # "plain" | "synthetic" | "real" | "all"
    panel: object
    days: list[date]
    synthetic: bool  # the rows in it are synthetic
    mixed: bool  # the market has synthetic history before its real data


def _panel(market: m.Market, dlist: list[date], part: str) -> Segment:
    lo, hi = dlist[0], dlist[-1]
    lot_q = market.lots.filter(day__gte=lo, day__lte=hi)
    deal_q = market.deals.filter(day__gte=lo, day__lte=hi)
    if part == "real":
        lot_q, deal_q = lot_q.exclude(lot_id__startswith=history.LOT_PREFIX), deal_q.exclude(row_key__startswith=history.DEAL_PREFIX)
    lots = [PricePoint(d, name, p, q) for d, name, p, q in lot_q.values_list("day", "seller__name", "unit_price", "offered")]
    deals = [DealPoint(d, p, q) for d, p, q in deal_q.values_list("day", "price", "qty")]
    retail = [
        RetailPoint(at.date(), region, p)
        for at, region, p in market.retail.filter(at__date__gte=lo, at__date__lte=hi).values_list("at", "region", "price")
    ]
    synthetic = part == "synthetic" or lot_q.filter(synthetic=True).count() * 2 > max(1, len(lots))
    return Segment(part, build_panel(market.code, dlist, lots, deals, retail), dlist, synthetic, part in ("synthetic", "real"))


def segments(market: m.Market, days: int = 90, full_history: bool = False, only: str | None = None) -> list[Segment]:
    """The stretches to analyse separately: one for an ordinary market, the synthetic history and then the real
    part for a mixed one. `days` counts trading days back from the last; `full_history` keeps all the synthetic
    days of a mixed market whatever `days` is (a scan needs a baseline before every planted scenario).
    `only` ("synthetic", "real" or "last") builds just that stretch, to skip loading rows nobody will read."""
    dlist = _days(market, days)
    if not dlist:
        return []
    b = history.boundary(market)
    if b is None:
        return [_panel(market, dlist, "plain")]
    if full_history:
        every = _days(market, 10**6)
        dlist = [d for d in every if d < b["real_from"]] + [d for d in every if d >= b["real_from"]][-days:]
    syn = [d for d in dlist if d < b["real_from"]]
    real = [d for d in dlist if d >= b["real_from"]]
    if only == "last":
        only = "real" if real else "synthetic"
    want = lambda part, ds: bool(ds) and only in (None, part)  # noqa: E731
    return ([_panel(market, syn, "synthetic")] if want("synthetic", syn) else []) + (
        [_panel(market, real, "real")] if want("real", real) else []
    )


def segment_rates(seg: Segment) -> tuple[list[float], bool]:
    """USD rates for a segment's days. A fully synthetic world carries its own dollar; the synthetic history of a
    real market uses the Central Bank's rates already cached for those dates (never fetched here)."""
    own = seg.synthetic and not seg.mixed
    get = _no_fetch if own or seg.part == "synthetic" else None
    got, ok = factors.usd_rates(seg.days, fx_dir(own), get)
    return [got[d] for d in seg.days], ok


def panel_for(market: m.Market, days: int = 90, part: str | None = None):
    """(panel, days, synthetic) of a market. A mixed market gives its real part by default, never a blend;
    `part="all"` gives every row (for charts that mark the boundary), "synthetic" the history alone."""
    if part == "all":
        dlist = _days(market, days)
        if not dlist:
            return None, [], False
        seg = _panel(market, dlist, "all")
        return seg.panel, dlist, seg.synthetic
    segs = segments(market, days, only=part or "last")
    if part is None:
        seg = segs[-1] if segs else None
    else:
        seg = next((s for s in segs if s.part == part), None)
    if seg is None:
        return None, [], False
    return seg.panel, seg.days, seg.synthetic


def explain(d: screens.SignalDraft) -> str:
    """One plain sentence in the 2026 alphabet, built only from the numbers in the evidence."""
    e = d.evidence
    who = f"{len(d.sellers)} ta sotuvçi" if d.sellers else "bozor"
    period = f"{d.start:%d.%m.%Y}–{d.end:%d.%m.%Y}"
    pct = lambda x: f"{x * 100:+.1f}%".replace(".", ",")  # noqa: E731
    if d.kind == "parallel_price":
        text = (
            f"{period} oralığida {who} boşlanğiç narxni bir vaqtda oşirdi: faol sotuvçilarning "
            f"{e['share'] * 100:.0f}% i kamida 5% ga, mediana {pct(e['median_rise'])}. Dollar kursi taʼsiri çiqarib taşlangan."
        )
    elif d.kind == "price_rigidity":
        text = (
            f"{period} oralığida sotuvçilar narxi bir-biriga yaqinlaşib qotib qoldi: tarqoqlik oldingi davrning "
            f"{e['cv_ratio'] * 100:.0f}% iga tuşdi, bozor narxi esa {pct(e['index_rise'])} ösdi."
        )
    elif d.kind == "supply_withholding":
        through = "" if e.get("sell_through") is None else f", çiqarilganining {e['sell_through'] * 100:.0f}% i sotildi"
        text = (
            f"{period} oralığida birjaga çiqarilgan hajm odatdagining {e['volume_ratio'] * 100:.0f}% iga tuşdi"
            f"{through}, narx esa {pct(e['index_rise'])} ösdi: talab bor, taklif uşlab qolingan."
        )
    elif d.kind == "dominant_spike":
        text = (
            f"{period} oralığida hajmning {e['share'] * 100:.0f}% ini çiqaruvçi sotuvçi narxni {pct(e['rise'])} ga oşirdi. "
            "Bu ustun mavqe belgisi bölişi mumkin."
        )
    elif d.kind == "pass_through":
        text = (
            f"{period} oralığida ulgurji narx {pct(e['wholesale_change'])} özgardi, {e['region']} çakana narxi esa "
            f"{pct(e['retail_change'])}: arzonlaşuv xaridorga yetib bormadi."
        )
    elif d.kind == "variance_screen":
        top = ", ".join(x["label"].split(":")[0].lower() for x in e.get("drivers", [])[:2])
        text = (
            f"{period} oralığida sotuvçilar narxlarining taqsimoti bazaga nisbatan özgardi: statistik ekranlar modeli "
            f"kelişuv ehtimolini {e['probability'] * 100:.0f}% deb baholadi ({e['streak_days']} kun ketma-ket, chegara {e['threshold'] * 100:.0f}%)"
            + (f"; asosiy belgilar: {top}." if top else ".")
            + " Model sintetik dunyolarda öqitilgan: bu tekşiruv uçun belgi, xulosa emas."
        )
    else:
        text = f"{period} oralığida {screens.KINDS.get(d.kind, {}).get('label', d.kind)} belgisi."
    if e.get("groups"):
        text += " Signaldagi sotuvçilarning bir qismi bitta şaxslar guruhiga kiradi (aloqadorlik)."
    return text


def prose(d: screens.SignalDraft, template_only: bool = False) -> str:
    """The template sentence, rewritten by the LLM when one is live (the template is kept on any doubt).
    `template_only`: invented history never goes to the LLM."""
    template = explain(d)
    if template_only:
        return template
    from core import library, services
    from ziyrak.llm import FakeLLM, KeywordLLM

    llm = services.get_llm()
    if isinstance(llm, (KeywordLLM, FakeLLM)):
        return template
    library.ensure_builtin()
    laws = [a for r in d.law_refs if (a := library.article(r)) is not None]
    label = screens.KINDS.get(d.kind, {}).get("label", d.kind)
    try:
        return llm.explain_signal(d.evidence, label, laws, template)
    except Exception:  # prose is a nicety; never let it break a scan
        log.exception("signal prose failed")
        return template


def _same(signal: m.Signal, d: screens.SignalDraft) -> bool:
    return (signal.evidence or {}).get("region", "") == d.evidence.get("region", "")


def _upsert(
    market: m.Market, d: screens.SignalDraft, by_name: dict[str, m.Seller], synthetic: bool, extra: dict | None = None,
    template_only: bool = False,
) -> m.Signal:
    # same side only: a real-part draft never merges into a history signal (nor the reverse)
    candidates = m.Signal.objects.filter(market=market, kind=d.kind, synthetic=synthetic, start__lte=d.end, end__gte=d.start)
    sig = next((s for s in candidates if _same(s, d)), None)
    values = {
        "start": min(d.start, sig.start) if sig else d.start,
        "end": max(d.end, sig.end) if sig else d.end,
        "score": d.score,
        "severity": risk.severity(d.score),
        "evidence": {**d.evidence, **(extra or {})},  # extra: numbers kept out of the LLM prompt (harm)
        "synthetic": synthetic,
    }
    if sig is None:
        sig = m.Signal.objects.create(
            market=market, kind=d.kind, law_refs=d.law_refs, explanation=prose(d, template_only), **values
        )
    else:
        moved = sig.end != values["end"] or sig.start != values["start"]
        # the articles follow the facts while nobody has touched them: an inspector's own choice stays
        auto = (sig.evidence or {}).get("law_auto", screens.KINDS.get(sig.kind, {}).get("law_refs", []))
        if sig.law_refs == auto:
            sig.law_refs = d.law_refs
        for k, v in values.items():
            setattr(sig, k, v)
        if sig.decision == "pending" and (moved or not sig.explanation):
            sig.explanation = prose(d, template_only)  # rewritten only when the window moved: one LLM call per change
        sig.save()
    sig.sellers.set([by_name[n] for n in d.sellers if n in by_name])
    return sig


@transaction.atomic
def _scan(code: str, days: int, groups: dict[str, str], template_only: bool = False) -> tuple[list[m.Signal], bool]:
    """Screens run on each segment on its own: for a mixed market the synthetic history and the real part never
    share a window or a baseline. Signals of the history are marked synthetic and keep the template sentence."""
    market = m.Market.objects.get(code=code)
    segs = segments(market, days, full_history=True)
    if not segs:
        return [], True
    by_name = {s.name: s for s in m.Seller.objects.filter(lots__market=market).distinct()}
    out, factor_ok = [], True
    for seg in segs:
        rates, ok = segment_rates(seg)
        factor_ok = factor_ok and ok
        drafts = screens.run_all(seg.panel, rates, market.fx_beta, groups)
        # estimated harm in so'm, stored in the evidence next to the numbers it rests on
        extras = [{"harm": harm.for_signal(seg.panel, rates, market.fx_beta, d.kind, d.span, d.sellers, market.unit).to_dict()} for d in drafts]
        only = template_only or seg.part == "synthetic"
        out += [_upsert(market, d, by_name, seg.synthetic, e, only) for d, e in zip(drafts, extras)]
    return out, factor_ok


def scan_market(code: str, days: int = 90) -> list[m.Signal]:
    return _scan(code, days, _groups())[0]


def scan_all(days: int = 90, template_only: bool = False) -> dict:
    groups = _groups()
    codes = list(m.Market.objects.filter(lots__isnull=False).distinct().values_list("code", flat=True))
    signals, factor_ok = 0, True
    for code in codes:
        found, ok = _scan(code, days, groups, template_only)
        signals += len(found)
        factor_ok = factor_ok and ok
    return {"markets": len(codes), "signals": signals, "factor_ok": factor_ok}


def is_running() -> bool:
    return _running


def start_scan(days: int = 90) -> bool:
    """Scan every market in a background thread. False if a scan is already running."""
    global _running
    with _lock:
        if _running:
            return False
        _running = True

    def work():
        global _running
        try:
            close_old_connections()
            log.info("radar scan: %s", scan_all(days))
        except Exception:  # keep the server alive
            log.exception("radar scan crashed")
        finally:
            connection.close()
            with _lock:
                _running = False

    threading.Thread(target=work, name="radar-scan", daemon=True).start()
    return True
