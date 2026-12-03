"""Run the radar benchmark and write docs/radar-benchmark.md and .json.

    python scripts/radar_bench.py [--seeds 1-30]
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import date
from pathlib import Path
from statistics import mean, median

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from ziyrak.market import bench, harm_bench, screens, synthetic  # noqa: E402

KIND_LABEL = {k: v["label"] for k, v in screens.KINDS.items()}
END = date(2026, 11, 30)


def _seeds(text: str) -> list[int]:
    a, _, b = text.partition("-")
    return list(range(int(a), int(b or a) + 1))


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--seeds", default="1-30")
    args = ap.parse_args()
    seeds = _seeds(args.seeds)

    runs, harm_runs = [], []
    for s in seeds:
        world = synthetic.generate(seed=s, days=120, end=END)
        runs.append({"seed": s, **bench.evaluate(world)})
        harm_runs.append(harm_bench.evaluate(world))
    harm_summary = harm_bench.summarize(harm_runs)
    kinds: dict[str, dict] = {}
    for r in runs:
        for k, v in r["by_kind"].items():
            kinds.setdefault(k, {"planted": 0, "found": 0, "law_right": 0})
            for f in ("planted", "found", "law_right"):
                kinds[k][f] += v.get(f, 0)
    delays = [r["median_delay_days"] for r in runs if r["median_delay_days"] is not None]
    summary = {
        "date": date.today().isoformat(),
        "seeds": [seeds[0], seeds[-1]],
        "world": {"days": 120, "markets": 24},
        "precision_mean": round(mean(r["precision"] for r in runs), 3),
        "recall_mean": round(mean(r["recall"] for r in runs), 3),
        "precision_min": min(r["precision"] for r in runs),
        "recall_min": min(r["recall"] for r in runs),
        "fp_innocent_total": sum(r["fp_innocent"] for r in runs),
        "median_delay_days": median(delays) if delays else None,
        "by_kind": kinds,
    }
    csv_path = ROOT / "data" / "radar_history" / "lpg_weekly.csv"
    lpg = bench.backtest_weekly(csv_path)
    out = {"summary": summary, "harm": harm_summary, "runs": runs, "propane_weekly": lpg}
    (ROOT / "docs" / "radar-benchmark.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    (ROOT / "docs" / "radar-benchmark.md").write_text(_markdown(summary, lpg, harm_summary), encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False))


def _law(kind: str) -> str:
    want = bench.EXPECTED_LAW.get(kind)
    return f"{want.split(':')[1]}-modda" if want else "yöq"


def _markdown(s: dict, lpg: dict, harm: dict) -> str:
    rows = "\n".join(
        f"| {KIND_LABEL.get(k, k)} (`{k}`) | {v['planted']} | {v['found']} | {v['found'] / v['planted']:.0%} | {_law(k)} | {v['law_right']}/{v['found']} |"
        for k, v in sorted(s["by_kind"].items())
    )
    if lpg["rows"]:
        weeks = "\n".join(
            f"| {r['week_start']} | {r['price']:,.0f} | {r['offered']:,.0f} | {'ha' if r['signal'] else ''} | [manba]({r['source_url']}) |"
            for r in lpg["rows"]
        )
        backtest = (
            f"Birinçi signal haftasi: **{lpg['first_signal_week'] or 'yöq'}**.\n\n"
            "| Hafta | Örtaça narx, söm/t | Çiqarilgan, t | Signal | Manba |\n|---|---|---|---|---|\n" + weeks
        )
    else:
        backtest = (
            "**Hali ötkazilmadi: tekşirilgan haftalik qator yöq.** `data/radar_history/lpg_weekly.csv` böş.\n\n"
            "Qidirilgan manbalar va natija:\n"
            "- UZEX \"Haftalik kotirovkalar\" sahifasida faqat oxirgi 4 haftaning PDF fayllari bor.\n"
            "- UZEX va yuz.uz haftalik dayjestlarida yil körsatilmagan. Topilgan sonlar (tonnasiga 2,4–6,7 mln söm) "
            "2025–2026-yil narxlariga (8 mln sömdan yuqori) mos kelmaydi.\n"
            "- kun.uz (2026-01-08) faqat kunlik sonlarni beradi: uç savdo kunida sotuv 2 375 tonnadan 1 832 tonnaga tuşgan.\n"
            "- Bitimlar reyestrida (`/Trade/List`) mahsulot böyiça qidirilganda server 500 xato qaytaradi.\n\n"
            "Qoida: sonni taxmin qilgandan körä haftani tuşirib qoldiramiz. Data kelgaç, `python scripts/radar_bench.py` qayta işga tuşiriladi."
        )
    harm_md = _harm_section(harm)
    return f"""# Bozor radari: benchmark

Sana: {s['date']}. `python scripts/radar_bench.py` bilan yaratilgan, qölda tahrir qilinmaydi.

## 1. Sintetik dunyo

{s['seeds'][0]}–{s['seeds'][1]} seedlar, har birida {s['world']['days']} savdo kuni va {s['world']['markets']} ta bozor.
Har bir dunyoga javobi maʼlum stsenariylar ekilgan: propan tipidagi kelişuv (narx +27%, hajm −50%), sement narxining bir nuqtaga qotişi,
şakar bozorida ustun mavqedagi sotuvçining narx sakraşi, unning ulgurji narxi tuşganda çakana narxning tuşmasligi va armatura bozorida aloqador sotuvçilarning parallel narxi.
"Begunoh" hodisalar ham bor: dollar kursining +12% sakraşi va buğdoy narxining sekin mavsumiy ösişi.

| Körsatkiç | Qiymat |
|---|---|
| Precision (örtaça / eng past) | {s['precision_mean']:.2f} / {s['precision_min']:.2f} |
| Recall (örtaça / eng past) | {s['recall_mean']:.2f} / {s['recall_min']:.2f} |
| Begunoh hodisalardagi soxta signallar (jami) | {s['fp_innocent_total']} |
| Aniqlaş keçikişi, mediana | {s['median_delay_days']} savdo kuni |

| Signal turi | Ekilgan | Topilgan | Ulushi | Kutilgan modda | Modda töğri |
|---|---|---|---|---|---|
{rows}

Modda signal turidan emas, faktlardan tanlanadi (`ziyrak/market/lawmap.py`): ikki va undan ortiq mustaqil sotuvçi birga
harakat qilsa 19 va 29-moddalar, bitta sotuvçining uluşi 40% va undan ortiq bölsa 13 va 18-moddalar, bir şaxslar guruhi bitta
taraf hisoblanadi, çakana asimmetriyada sotuvçi nomi yöqligi uçun modda körsatilmaydi.

**Halol izoh.** Bu dunyoni biz yasaganmiz, ekranlarni ham biz yozganmiz, şuning uçun yuqori natija kutilgan edi.
Bu jadval faqat qoidalar işlayotganini va kurs sakraşi bilan mavsumiy ösişda jim turişini körsatadi. Haqiqiy bozordagi aniqlik emas.
Ikki tuzatiş qilindi va ular kodda körinadi.
1. Bozor indeksi zanjirli qilindi. Endi u katta sotuvçi bir kun savdoga çiqmaganda sakramaydi.
2. Çakana asimmetriya ekrani ulgurji narxni bir lag oldingi oyna bilan solişturadi.
Ikkala tuzatiş ham sintetik testlarda topildi. Propan datasiga qarab heç qanday sozlaş qilinmagan.

## 2. Propan: haftalik backtest

Qoida: çiqarilgan hajm oldingi 4 hafta örtaçasining 80% idan kam va narx bir haftada kamida 5% ösgan.
Bu bozor darajasidagi va haftalik tekşiruv. U kelişganlarni nomma-nom körsata olmaydi.

{backtest}

{harm_md}
"""


def _pct(x: float | None) -> str:
    return "yöq" if x is None else f"{x * 100:.0f}%".replace("-", "−")


def _harm_section(h: dict) -> str:
    kinds = "\n".join(
        f"| {KIND_LABEL.get(k, k)} (`{k}`) | {v['n']} | {_pct(v['median_abs_error'])} | {_pct(v['median_signed_error'])} | {_pct(v['inside'])} |"
        for k, v in h["by_kind"].items()
    )
    inn = "\n".join(
        f"| `{k}` | {v['n']} | {_pct(v['none_share'])} | {v['median_pct'] * 100:.1f}% | {v['max_pct'] * 100:.1f}% |"
        for k, v in h["innocent"].items()
    )
    return f"""## 3. Taxminiy zarar (söm hisobida)

`ziyrak/market/harm.py`: "oldin va keyin" usuli. Signaldan oldingi 20 savdo kunining bozor narxi dollar kursi bilan birga
signal davriga köçiriladi (kartelsiz narx), haqiqiy narxdan farq sotilgan hajmga köpaytiriladi. Past va yuqori qiymat:
10 va 30 kunlik taqqoslash davri hamda baza davridagi kunlik narx tebranişi. Sintetik dunyoda har bir ekilgan holat uçun
haqiqiy ortiqça tölov maʼlum (`World.overcharge`): generator har bir lot narxini ekilgan kelişuvsiz holda ham yozib boradi.
Taxmin va haqiqat signalning özi qamragan davrda soliştirilgan.

{h['planted']} ta ekilgan holatdan {h['found']} tasi topilgan, {h['estimated']} tasi uçun söm taxmini berilgan
({h['retail_skipped']} ta çakana asimmetriya holati hajmsiz, ularga taxmin berilmaydi).

| Körsatkiç | Qiymat |
|---|---|
| Mediana mutlaq xato (taxmin va haqiqat) | **{_pct(h['median_abs_error'])}** |
| Mediana xato, işora bilan (+ ortiq baholaş) | {_pct(h['median_signed_error'])} |
| Haqiqat past–yuqori oralığida yotgan holatlar | **{_pct(h['inside_range'])}** |

| Signal turi | Holatlar | Mediana mutlaq xato | Mediana xato (işora bilan) | Oralıqda |
|---|---|---|---|---|
{kinds}

**Begunoh hodisalar.** Signal berilmagan bozorlarda kurs sakraşi va mavsumiy ösiş davrini "göyo signal bor" deb usulga berdik.
Kurs sakraşida usul kursga tuzatgani uçun mediana narx farqi nolga yaqin, yarmidan köp holatda zarar berilmaydi; ayrim
holatlarda tasodifiy yürişdan qoldiq qoladi (eng katta qiymat jadvalda). Mavsumiy ösişda esa usul uni zarardan ajrata olmaydi:
u xarajat va mavsum sababini bilmaydi va asosli ösişni ham zarar deb sanaydi. Ammo bu davrlarda radarning özi signal bermagan
({h['innocent_fired']} ta signal, ulardan zarar bilan {h['innocent_fired_harm']} ta), şuning uçun hisobotda bunday söm körinmaydi.

| Hodisa | Holatlar | Zarar berilmagan | Mediana narx farqi | Eng katta narx farqi |
|---|---|---|---|---|
{inn}

**Halol izoh.** Haqiqat generatorning özidan olingan, usul esa shu generatorning qoidalariga (umumiy kurs omili, bir tekis
tasodifiy yürişlar) mos. Haqiqiy bozorda xarajat omillari köp va nomaʼlum, shuning uçun bu xato haqiqiy bozordagi xatoning
quyi bahosi. Usul odatda biroz ortiqça baholaydi (mediana xato ishorasi musbat): signal narx köterilganda ishga tuşadi,
şuning uçun tasodifiy ösiş ham taxminga qöşiladi. Oraliq statistik işonç oralığı emas. Söm taxmini isbot emas va jarima hisobi emas.
"""


if __name__ == "__main__":
    main()
