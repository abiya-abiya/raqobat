# Bozor radari: benchmark

Sana: 2026-12-03. `python scripts/radar_bench.py` bilan yaratilgan, qölda tahrir qilinmaydi.

## 1. Sintetik dunyo

1–30 seedlar, har birida 120 savdo kuni va 24 ta bozor.
Har bir dunyoga javobi maʼlum stsenariylar ekilgan: propan tipidagi kelişuv (narx +27%, hajm −50%), sement narxining bir nuqtaga qotişi,
şakar bozorida ustun mavqedagi sotuvçining narx sakraşi, unning ulgurji narxi tuşganda çakana narxning tuşmasligi va armatura bozorida aloqador sotuvçilarning parallel narxi.
"Begunoh" hodisalar ham bor: dollar kursining +12% sakraşi va buğdoy narxining sekin mavsumiy ösişi.

| Körsatkiç | Qiymat |
|---|---|
| Precision (örtaça / eng past) | 1.00 / 1.00 |
| Recall (örtaça / eng past) | 1.00 / 1.00 |
| Begunoh hodisalardagi soxta signallar (jami) | 0 |
| Aniqlaş keçikişi, mediana | 4.5 savdo kuni |

| Signal turi | Ekilgan | Topilgan | Ulushi | Kutilgan modda | Modda töğri |
|---|---|---|---|---|---|
| Ustun mavqe narxi (`dominant_spike`) | 30 | 30 | 100% | 18-modda | 30/30 |
| Parallel narx (`parallel_price`) | 60 | 60 | 100% | 19-modda | 60/60 |
| Çakana narx asimmetriyasi (`pass_through`) | 30 | 30 | 100% | yöq | 30/30 |
| Narx qotişi (`price_rigidity`) | 30 | 30 | 100% | 19-modda | 30/30 |
| Hajmni uşlab qoliş (`supply_withholding`) | 30 | 30 | 100% | 19-modda | 30/30 |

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

**Hali ötkazilmadi: tekşirilgan haftalik qator yöq.** `data/radar_history/lpg_weekly.csv` böş.

Qidirilgan manbalar va natija:
- UZEX "Haftalik kotirovkalar" sahifasida faqat oxirgi 4 haftaning PDF fayllari bor.
- UZEX va yuz.uz haftalik dayjestlarida yil körsatilmagan. Topilgan sonlar (tonnasiga 2,4–6,7 mln söm) 2025–2026-yil narxlariga (8 mln sömdan yuqori) mos kelmaydi.
- kun.uz (2026-01-08) faqat kunlik sonlarni beradi: uç savdo kunida sotuv 2 375 tonnadan 1 832 tonnaga tuşgan.
- Bitimlar reyestrida (`/Trade/List`) mahsulot böyiça qidirilganda server 500 xato qaytaradi.

Qoida: sonni taxmin qilgandan körä haftani tuşirib qoldiramiz. Data kelgaç, `python scripts/radar_bench.py` qayta işga tuşiriladi.

## 3. Taxminiy zarar (söm hisobida)

`ziyrak/market/harm.py`: "oldin va keyin" usuli. Signaldan oldingi 20 savdo kunining bozor narxi dollar kursi bilan birga
signal davriga köçiriladi (kartelsiz narx), haqiqiy narxdan farq sotilgan hajmga köpaytiriladi. Past va yuqori qiymat:
10 va 30 kunlik taqqoslash davri hamda baza davridagi kunlik narx tebranişi. Sintetik dunyoda har bir ekilgan holat uçun
haqiqiy ortiqça tölov maʼlum (`World.overcharge`): generator har bir lot narxini ekilgan kelişuvsiz holda ham yozib boradi.
Taxmin va haqiqat signalning özi qamragan davrda soliştirilgan.

150 ta ekilgan holatdan 150 tasi topilgan, 150 tasi uçun söm taxmini berilgan
(30 ta çakana asimmetriya holati hajmsiz, ularga taxmin berilmaydi).

| Körsatkiç | Qiymat |
|---|---|
| Mediana mutlaq xato (taxmin va haqiqat) | **20%** |
| Mediana xato, işora bilan (+ ortiq baholaş) | 14% |
| Haqiqat past–yuqori oralığida yotgan holatlar | **62%** |

| Signal turi | Holatlar | Mediana mutlaq xato | Mediana xato (işora bilan) | Oralıqda |
|---|---|---|---|---|
| Ustun mavqe narxi (`dominant_spike`) | 30 | 13% | 0% | 87% |
| Parallel narx (`parallel_price`) | 60 | 24% | 19% | 48% |
| Narx qotişi (`price_rigidity`) | 30 | 30% | 16% | 67% |
| Hajmni uşlab qoliş (`supply_withholding`) | 30 | 20% | 15% | 60% |

**Begunoh hodisalar.** Signal berilmagan bozorlarda kurs sakraşi va mavsumiy ösiş davrini "göyo signal bor" deb usulga berdik.
Kurs sakraşida usul kursga tuzatgani uçun mediana narx farqi nolga yaqin, yarmidan köp holatda zarar berilmaydi; ayrim
holatlarda tasodifiy yürişdan qoldiq qoladi (eng katta qiymat jadvalda). Mavsumiy ösişda esa usul uni zarardan ajrata olmaydi:
u xarajat va mavsum sababini bilmaydi va asosli ösişni ham zarar deb sanaydi. Ammo bu davrlarda radarning özi signal bermagan
(0 ta signal, ulardan zarar bilan 0 ta), şuning uçun hisobotda bunday söm körinmaydi.

| Hodisa | Holatlar | Zarar berilmagan | Mediana narx farqi | Eng katta narx farqi |
|---|---|---|---|---|
| `fx_shock` | 120 | 51% | 0.0% | 7.5% |
| `seasonal` | 30 | 3% | 3.0% | 9.6% |

**Halol izoh.** Haqiqat generatorning özidan olingan, usul esa shu generatorning qoidalariga (umumiy kurs omili, bir tekis
tasodifiy yürişlar) mos. Haqiqiy bozorda xarajat omillari köp va nomaʼlum, shuning uçun bu xato haqiqiy bozordagi xatoning
quyi bahosi. Usul odatda biroz ortiqça baholaydi (mediana xato ishorasi musbat): signal narx köterilganda ishga tuşadi,
şuning uçun tasodifiy ösiş ham taxminga qöşiladi. Oraliq statistik işonç oralığı emas. Söm taxmini isbot emas va jarima hisobi emas.

