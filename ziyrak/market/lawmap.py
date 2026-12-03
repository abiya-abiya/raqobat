"""Which article of the Law «On Competition» (O'RQ-850) a market pattern points to, decided from the facts.

A pattern alone does not name an article. The same supply cut is an agreement (art. 19) when two or more
independent sellers make it, an abuse of dominance (art. 18) when one seller with a 40% share makes it, and
nothing at all when one small seller does. So the article is chosen from:

- parties: independent economic units among the named sellers. Sellers in one group of persons (art. 10)
  count as one unit, since a group cannot agree with itself;
- share: the largest share of market volume a party holds (a group's members summed), against the 40%
  threshold of art. 13;
- the venue: every pattern here comes from exchange trades, so a coordinated one also falls under art. 29.

Each pick carries a reason in plain words; an empty pick carries a note saying why no article fits.
Either way it is a basis for an inspection, not a finding.
"""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass, field

DOMINANCE_SHARE = 0.40  # art. 13: a share of 40% or more is a dominant position

COORDINATED = {"parallel_price", "price_rigidity", "variance_screen", "moved_together", "cluster"}
VOLUME = {"supply_withholding", "withhold_rise"}
DOMINANT_PRICE = {"dominant_spike", "leader_jump"}

ART11 = "competition:11"
ART13 = "competition:13"
ART18 = "competition:18"
ART19 = "competition:19"
ART29 = "competition:29"


@dataclass(frozen=True)
class LawPick:
    refs: list[str] = field(default_factory=list)
    why: dict[str, str] = field(default_factory=dict)
    note: str = ""

    def evidence(self) -> dict:
        """What goes into a signal's evidence: the reasons, and the refs as the machine picked them."""
        return {"law_why": self.why, "law_auto": self.refs, **({"law_note": self.note} if self.note else {})}


def parties_and_share(sellers, volume: dict, groups: dict | None = None) -> tuple[int, float]:
    """Independent parties among `sellers` and the largest party's share of all `volume` (groups summed)."""
    groups = groups or {}
    total = sum(v for v in volume.values() if v and v > 0)
    unit = lambda s: groups.get(s, ("seller", s))  # noqa: E731 - a seller outside any group is its own unit
    per_unit: dict = defaultdict(float)
    for s, v in volume.items():
        if v and v > 0:
            per_unit[unit(s)] += v
    mine = {unit(s) for s in sellers}
    share = max((per_unit[u] for u in mine), default=0.0) / total if total else 0.0
    return len(mine), share


def _pct(x: float) -> str:
    return f"{x * 100:.0f}%"


def pick(kind: str, parties: int, share: float) -> LawPick:
    if kind in COORDINATED:
        if parties >= 2:
            return LawPick(
                [ART19, ART29],
                {
                    ART19: f"{parties} ta mustaqil sotuvçi narxni birga özgartirgan yoki saqlab turgan: "
                    "narxni sunʼiy belgilaşga qaratilgan muvofiqlaştirilgan harakat belgisi",
                    ART29: "harakat birja savdolarida: ishtirokçilar faoliyatini muvofiqlaştiriş taqiqlanadi",
                },
            )
        return LawPick(note="Sotuvçilar bitta şaxslar guruhiga kiradi: guruh özi bilan kelişa olmaydi, 19-modda qöllanmaydi")
    if kind in VOLUME:
        if parties >= 2:
            return LawPick(
                [ART19, ART29],
                {
                    ART19: f"{parties} ta mustaqil sotuvçi taklif hajmini birga qisqartirgan, narx ösgan: "
                    "taklif hajmini sunʼiy özgartiriş belgisi",
                    ART29: "hajm birja savdolarida qisqargan: savdo jarayoniga taʼsir körsatiş belgisi",
                },
            )
        if parties == 1 and share >= DOMINANCE_SHARE:
            return LawPick(
                [ART13, ART18],
                {
                    ART13: f"sotuvçining bozordagi uluşi {_pct(share)}: 40% va undan ortiq uluş ustun mavqe",
                    ART18: "ustun mavqedagi sotuvçi hajmni qisqartirgan, narx ösgan: taqçillik yaratiş belgisi",
                },
            )
        if parties == 0:
            return LawPick(note="Hajmni kim qisqartirgani aniqlanmadi: modda bağlab bölmaydi")
        return LawPick(note=f"Hajmni bitta sotuvçi qisqartirgan, uluşi {_pct(share)}: ustun mavqe yöq, kelişuv uçun kamida ikki taraf kerak")
    if kind in DOMINANT_PRICE:
        if share >= DOMINANCE_SHARE:
            return LawPick(
                [ART13, ART18, ART11],
                {
                    ART13: f"sotuvçining bozordagi uluşi {_pct(share)}: 40% va undan ortiq uluş ustun mavqe",
                    ART18: "ustun mavqedagi sotuvçi narxni keskin oşirgan: monopol yuqori narx belgilaş taqiqlanadi",
                    ART11: "monopol yuqori narx tannarx bilan solişirib aniqlanadi: tannarx maʼlumoti söraladi",
                },
            )
        return LawPick(note=f"Sotuvçining uluşi {_pct(share)}, 40% dan kam: ustun mavqe yöq, 18-modda qöllanmaydi")
    if kind == "pass_through":
        return LawPick(note="Çakana sotuvçilar nomi maʼlum emas: bu bozor körsatkiçi, modda faqat tekşiruvda aniqlanadi")
    return LawPick(note="Bu belgi uçun modda qoidasi yöq")
