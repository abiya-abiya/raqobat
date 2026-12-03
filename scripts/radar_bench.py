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

from ziyrak.market import bench, screens, synthetic  # noqa: E402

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

    runs = []
    for s in seeds:
        r = bench.evaluate(synthetic.generate(seed=s, days=120, end=END))
        runs.append({"seed": s, **r})
    kinds: dict[str, dict] = {}
    for r in runs:
        for k, v in r["by_kind"].items():
            kinds.setdefault(k, {"planted": 0, "found": 0, "law_right": 0})
            for f in ("planted", "found", "law_right"):
                kinds[k][f] += v.get(f, 0)
    var: dict = {}
    for r in runs:
        for k, v in r["variance"].items():
            if isinstance(v, list):
                var.setdefault(k, []).extend(v)
            else:
                var[k] = var.get(k, 0) + v
    var["precision_all_mean"] = round(mean(r["precision_all"] for r in runs), 3)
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
        "variance": var,
    }
    csv_path = ROOT / "data" / "radar_history" / "lpg_weekly.csv"
    lpg = bench.backtest_weekly(csv_path)
    out = {"summary": summary, "runs": runs, "propane_weekly": lpg}
    (ROOT / "docs" / "radar-benchmark.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    (ROOT / "docs" / "radar-benchmark.md").write_text(_markdown(summary, lpg), encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False))


def _law(kind: str) -> str:
    want = bench.EXPECTED_LAW.get(kind)
    return f"{want.split(':')[1]}-modda" if want else "yöq"


def _imhof(s: dict) -> str:
    v = s["variance"]
    model = json.loads((ROOT / "data" / "radar" / "imhof_model.json").read_text(encoding="utf-8"))
    t = model["training"]
    med = lambda xs: median(xs) if xs else "yöq"  # noqa: E731
    pct = lambda a, b: f"{a / b:.0%}" if b else "yöq"  # noqa: E731
    w = model["windows"]
    codes = sorted(k.split(":")[1] for k in v if k.startswith("planted:"))
    per_market = ", ".join(f"{c} {v['caught:' + c]}/{v['planted:' + c]}" for c in codes)
    weights = ", ".join(f"`{f}` {x:+.2f}" for f, x in sorted(zip(model["features"], model["weights"]), key=lambda p: -abs(p[1])))
    return f"""## 3. Statistik ekranlar (Imhof) va kiçik model

Usul: Imhof (SES Working Paper 484, 2017) va Huber & Imhof (2019, Int. J. Industrial Organization). Har bir bozor va savdo kuni
sotuvçilarning kursga tuzatilgan narxlari böyiça variatsiya koeffitsiyenti (CV), tarqoqlik, eksess (kurtosis), assimetriya va
nisbiy masofa hisoblanadi (`ziyrak/market/imhof.py`). Ularning oxirgi {w['recent']} kunlik medianasi oldingi {w['baseline']} kunlik bazadan
qanday özgargani logistik regressiyaga beriladi (vaznlar: {weights}).
Model faqat sintetik dunyolarda öqitilgan: vaznlar {t['fit_seeds'][0]}–{t['fit_seeds'][1]} seedlarda, chegara
(ehtimol ≥ {model['threshold']} ketma-ket {model['streak_days']} kun) {t['threshold_seeds'][0]}–{t['threshold_seeds'][1]} seedlarda tanlangan.
Baholaş seedlari ({s['seeds'][0]}–{s['seeds'][1]}) ular bilan kesişmaydi.

Yangi signal turi `variance_screen` ("Statistik ekran (Imhof)"). 1-bölimdagi jadval faqat qoida ekranlari uçun va özgarmagan; quyida yangi turning özi.

| Körsatkiç | Qiymat |
|---|---|
| Ekilgan kelişuv bozorlari (parallel narx, narx qotişi, hajm qisqartiriş) | {v['planted']} |
| Imhof signali topdi ({bench.DETECT_WITHIN} savdo kuni içida) | {v['caught']} ({pct(v['caught'], v['planted'])}) |
| Bozorlar böyiça (topdi/ekilgan) | {per_market} |
| Qoida ekranlari topdi | {v['rules_caught']} ({pct(v['rules_caught'], v['planted'])}) |
| Faqat Imhof topdi (qoidalar topmagan) | {v['only_variance']} |
| Faqat qoidalar topdi | {v['only_rules']} |
| Imhof qoidadan oldin / keyin topdi | {v['earlier']} / {v['later']} |
| Aniqlaş keçikişi, mediana: Imhof / qoidalar | {med(v['delays'])} / {med(v['rule_delays'])} savdo kuni |
| Imhof signallari jami | {v['signals']} |
| Ulardan ekilgan kelişuv bozorida (töğri) | {v['true']} |
| Begunoh hodisalarda soxta signal | {v['innocent']} |
| Boşqa ekilgan hodisa (ustun mavqe, çakana narx) bozorida | {v['off_target']} |
| Hec narsa ekilmagan bozorda soxta signal | {v['other']} |
| Barça ekranlar birga, precision (örtaça) | {v['precision_all_mean']:.3f} |

**Halol xulosa.** Model qoida ekranlarini almaştirmaydi. U ekilgan kelişuvlarning bir qismini topadi, hammasini emas,
va deyarli har safar qoidalardan keyin: özgariş belgisi {w['recent']} kunlik oynada yiğiladi va signal ehtimolning {model['streak_days']} kun ketma-ket yuqori bölişini talab qiladi.
Qoidalar topmagan birorta kelişuvni u topmadi. Soxta signallar: begunoh hodisalarda {v['innocent']} ta (kurs sakraşi, mavsumiy ösiş),
hec narsa ekilmagan bozorlarda {v['other']} ta. Chegara öqitiş dunyolarida "soxta signal yöq" şartida tanlangan, şuning uçun u qattiq: precision yuqori, recall past.
Narxning bir nuqtaga qotişi (sement) eng yaxşi körinadi; propan va armatura tipidagi parallel narx ösişini model kam topadi,
çunki unda sotuvçilar narxining tarqoqligi kam özgaradi. Dunyo bizniki bölgani uçun haqiqiy bozorda aniqlik bu sonlardan past bölişi mumkin.
Uning qiymati boşqada: usul xalqaro tan olingan, har bir kun uçun qaysi belgi ehtimolni oşirgani körsatiladi va qoidalarga bağliq bölmagan ikkinçi fikr beradi.
"""


def _markdown(s: dict, lpg: dict) -> str:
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

{_imhof(s)}"""


if __name__ == "__main__":
    main()
