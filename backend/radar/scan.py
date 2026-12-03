"""Run the screens over stored markets and keep the signals the inspector reviews.

A rescan never loses review work: a new draft that overlaps an existing signal of the same market,
kind and scope updates that signal's numbers and keeps its decision, note, law refs and review time.
"""

from __future__ import annotations

import logging
import threading
from collections import defaultdict
from datetime import date
from pathlib import Path

from django.conf import settings
from django.db import close_old_connections, connection, transaction

from ziyrak.market import factors, harm, risk, screens
from ziyrak.market.groups import affiliation_groups
from ziyrak.market.schema import RegistryRow
from ziyrak.market.series import DealPoint, PricePoint, RetailPoint, build_panel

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


def panel_for(market: m.Market, days: int = 90):
    dlist = _days(market, days)
    if not dlist:
        return None, [], False
    lo = dlist[0]
    lots = [
        PricePoint(d, name, p, q)
        for d, name, p, q in market.lots.filter(day__gte=lo).values_list("day", "seller__name", "unit_price", "offered")
    ]
    deals = [DealPoint(d, p, q) for d, p, q in market.deals.filter(day__gte=lo).values_list("day", "price", "qty")]
    retail = [
        RetailPoint(at.date(), region, p)
        for at, region, p in market.retail.filter(at__date__gte=lo).values_list("at", "region", "price")
    ]
    synthetic = market.lots.filter(day__gte=lo, synthetic=True).count() * 2 > max(1, len(lots))
    return build_panel(market.code, dlist, lots, deals, retail), dlist, synthetic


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


def prose(d: screens.SignalDraft) -> str:
    """The template sentence, rewritten by the LLM when one is live (the template is kept on any doubt)."""
    template = explain(d)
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
    market: m.Market, d: screens.SignalDraft, by_name: dict[str, m.Seller], synthetic: bool, extra: dict | None = None
) -> m.Signal:
    candidates = m.Signal.objects.filter(market=market, kind=d.kind, start__lte=d.end, end__gte=d.start)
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
            market=market, kind=d.kind, law_refs=d.law_refs, explanation=prose(d), **values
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
            sig.explanation = prose(d)  # rewritten only when the window moved: one LLM call per change
        sig.save()
    sig.sellers.set([by_name[n] for n in d.sellers if n in by_name])
    return sig


@transaction.atomic
def _scan(code: str, days: int, groups: dict[str, str]) -> tuple[list[m.Signal], bool]:
    market = m.Market.objects.get(code=code)
    panel, dlist, synthetic = panel_for(market, days)
    if panel is None:
        return [], True
    rates_by_day, ok = factors.usd_rates(dlist, fx_dir(synthetic), _no_fetch if synthetic else None)
    rates = [rates_by_day[d] for d in dlist]
    drafts = screens.run_all(panel, rates, market.fx_beta, groups)
    by_name = {s.name: s for s in m.Seller.objects.filter(lots__market=market).distinct()}
    # estimated harm in so'm, stored in the evidence next to the numbers it rests on
    extras = [{"harm": harm.for_signal(panel, rates, market.fx_beta, d.kind, d.span, d.sellers, market.unit).to_dict()} for d in drafts]
    return [_upsert(market, d, by_name, synthetic, e) for d, e in zip(drafts, extras)], ok


def scan_market(code: str, days: int = 90) -> list[m.Signal]:
    return _scan(code, days, _groups())[0]


def scan_all(days: int = 90) -> dict:
    groups = _groups()
    codes = list(m.Market.objects.filter(lots__isnull=False).distinct().values_list("code", flat=True))
    signals, factor_ok = 0, True
    for code in codes:
        found, ok = _scan(code, days, groups)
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
