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

## 3. Narx yetakçiligi (kim kimga ergaşadi)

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
