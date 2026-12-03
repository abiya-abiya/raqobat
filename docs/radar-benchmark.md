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


## 4. Statistik ekranlar (Imhof) va kiçik model

Usul: Imhof (SES Working Paper 484, 2017) va Huber & Imhof (2019, Int. J. Industrial Organization). Har bir bozor va savdo kuni
sotuvçilarning kursga tuzatilgan narxlari böyiça variatsiya koeffitsiyenti (CV), tarqoqlik, eksess (kurtosis), assimetriya va
nisbiy masofa hisoblanadi (`ziyrak/market/imhof.py`). Ularning oxirgi 10 kunlik medianasi oldingi 30 kunlik bazadan
qanday özgargani logistik regressiyaga beriladi (vaznlar: `skewness_change` -0.40, `spread_change` -0.39, `kurtosis_change` +0.27, `rel_distance_change` -0.11, `cv_change` +0.02).
Model faqat sintetik dunyolarda öqitilgan: vaznlar 1001–1012 seedlarda, chegara
(ehtimol ≥ 0.9 ketma-ket 5 kun) 1013–1020 seedlarda tanlangan.
Baholaş seedlari (1–30) ular bilan kesişmaydi.

Yangi signal turi `variance_screen` ("Statistik ekran (Imhof)"). 1-bölimdagi jadval faqat qoida ekranlari uçun va özgarmagan; quyida yangi turning özi.

| Körsatkiç | Qiymat |
|---|---|
| Ekilgan kelişuv bozorlari (parallel narx, narx qotişi, hajm qisqartiriş) | 90 |
| Imhof signali topdi (20 savdo kuni içida) | 35 (39%) |
| Bozorlar böyiça (topdi/ekilgan) | cement_42 25/30, lpg 5/30, rebar 5/30 |
| Qoida ekranlari topdi | 90 (100%) |
| Faqat Imhof topdi (qoidalar topmagan) | 0 |
| Faqat qoidalar topdi | 55 |
| Imhof qoidadan oldin / keyin topdi | 0 / 35 |
| Aniqlaş keçikişi, mediana: Imhof / qoidalar | 9 / 3.0 savdo kuni |
| Imhof signallari jami | 37 |
| Ulardan ekilgan kelişuv bozorida (töğri) | 37 |
| Begunoh hodisalarda soxta signal | 0 |
| Boşqa ekilgan hodisa (ustun mavqe, çakana narx) bozorida | 0 |
| Hec narsa ekilmagan bozorda soxta signal | 0 |
| Barça ekranlar birga, precision (örtaça) | 1.000 |

**Halol xulosa.** Model qoida ekranlarini almaştirmaydi. U ekilgan kelişuvlarning bir qismini topadi, hammasini emas,
va deyarli har safar qoidalardan keyin: özgariş belgisi 10 kunlik oynada yiğiladi va signal ehtimolning 5 kun ketma-ket yuqori bölişini talab qiladi.
Qoidalar topmagan birorta kelişuvni u topmadi. Soxta signallar: begunoh hodisalarda 0 ta (kurs sakraşi, mavsumiy ösiş),
hec narsa ekilmagan bozorlarda 0 ta. Chegara öqitiş dunyolarida "soxta signal yöq" şartida tanlangan, şuning uçun u qattiq: precision yuqori, recall past.
Narxning bir nuqtaga qotişi (sement) eng yaxşi körinadi; propan va armatura tipidagi parallel narx ösişini model kam topadi,
çunki unda sotuvçilar narxining tarqoqligi kam özgaradi. Dunyo bizniki bölgani uçun haqiqiy bozorda aniqlik bu sonlardan past bölişi mumkin.
Uning qiymati boşqada: usul xalqaro tan olingan, har bir kun uçun qaysi belgi ehtimolni oşirgani körsatiladi va qoidalarga bağliq bölmagan ikkinçi fikr beradi.

## 5. Narx yetakçiligi (kim kimga ergaşadi)

Har bir dunyoga (yuqoridagi seedlar) bitta bozorda yetakçi ekilgan: bir sotuvçi narxni 4–8% li qadamlar bilan özgartiradi,
uç boşqa sotuvçi har qadamni 1–2 kundan keyin takrorlaydi. Ekilgan dunyo asosiy dunyodan alohida yasaladi
(`synthetic.plant_leadership`), şuning uçun 1-bölimdagi sonlar özgarmaydi. Dollar kursi sakraşi, mavsumiy ösiş va
kartel stsenariylari yetakçilik ekilmagan bozorlarda qoladi: ularda topilgan har bir qirra soxta hisoblanadi.

| Körsatkiç | Natija |
|---|---|
| Yetakçi topildi (bozorning birinçi yetakçisi ekilgan sotuvçi) | 30 / 30 dunyoda |
| Ergaşuvçilar topildi | 81 / 90 |
| Örtaça keçikiş (topilgan qirralar medianasi) | 2.0 kun |
| Ekilgan bozorda ortiqça qirralar | 5 |
| Soxta qirralar: kurs sakraşi yoki mavsumiy ösişli bozorlarda (propan kabi kartelli bozor ham şu yerda sanaladi) | 9 |
| Soxta qirralar: kartel stsenariyli, kurs sakraşisiz bozorlarda | 0 |
| Soxta qirralar: boşqa bozorlarda | 1 |

Tekşirilgan bozorlar: ekilmagan 690 ta (30 dunyoda). Qoida: sotuvçining silliqlangan narxi 3% va undan
köp özgarsa hodisa; B ning hodisasi A nikidan 1–3 savdo kuni keyin xuddi şu tomonga bölsa ergaşiş (bir kunda bölsa hisoblanmaydi);
kamida 5 marta, 60% va undan köpida, tasodifdan kamida 2 baravar köp (B hodisalarini taqvim böyiça aylantirib sanalgan),
va A→B tartibi B→A dan kamida 3 baravar köp bölişi kerak.

**Halol izoh.** Bu belgi isbot emas: oligopoliyada raqobatçining narxiga ergaşiş qonuniy bölişi mumkin. Soxta qirralarning köpi
umumiy ösiş qadamlari (kartelning parallel ösişi, mavsumiy ösiş) bir necha kun farq bilan kelgan bozorlarda paydo bölgan:
bu holda qoida umumiy sababni ergaşiş deb adaştirişi mumkin.
Ekilgan dunyoda yetakçi barqaror, ammo bu dunyoni biz yasaganmiz: haqiqiy bozorda sotuv kunlari kam va narx qadamlari noaniq bölişi mumkin.
