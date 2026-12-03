# Taklif: Market Pulse — birjada kartel kelişuvlarini erta aniqlaş

Holat: **taklif, jamoada muhokama uçun.** Sana: 2026-12-02. Muallif: Ziyrak AI jamoasi.

## 0. Bu hujjatni qanday öqiş kerak

- Bu hujjat qaror emas. Maqsad: hozirgi ğoyani (ofertalarni tekşiriş) birjada kartel kelişuvlarini aniqlaşga almaştiriş yoki almaştirmaslikni birga hal qiliş.
- Hujjatni öz AI yordamçingizga (Claude, Gemini, ChatGPT va boşqalar) töliq bering va savol bering. 13-bölimda tayyor savollar bor.
- Halollik uçun har bir muhim daʼvo belgilangan:
  - **[tekşirildi]** — 2026-12-02 kuni özimiz oçib körganmiz;
  - **[manba: yangilik]** — yangilik saytlaridan, Qömitaning rasmiy qarori matnini körmaganmiz;
  - **[taxmin]** — bizning baholaşimiz, tekşiriş kerak;
  - **[nomaʼlum]** — javobini hali bilmaymiz.

## 1. Nega ğoyani özgartiriş haqida öylayapmiz

Hozirgi Ziyrak AI platformalarning oferta va şartnomalarini qonunga soliştiradi. Bizga aytilgan fikr: bu ğoya bilan örin oliş qiyin. Halol baholasak, sabablari:

- "AI şartnomani tekşiradi" ğoyasi keng tarqalgan, yangiligi kam.
- Hal qiluvçi raqam yöq: LLM benchmark hali işga tuşirilmagan, faqat kalit söz rejimining natijasi bor (F1 0,485, `docs/benchmark.md`).
- Foydalanuvçi faqat inspektor, keng xalqqa taʼsiri körinmaydi.
- Oxirgi işlarimizning köpi vizual bezakka ketdi, mazmunga emas.

Ziyrakning kodi yöqolmaydi: uning katta qismi yangi ğoyada qayta işlatiladi (7-bölim).

## 2. Muammo: Qömita nimaga duç kelyapti

- **Propan işi** [manba: yangilik]. 2025-yil noyabr – 2026-yil yanvarda birjada propanning boşlanğiç narxi asossiz oşirilgan va hajm sunʼiy kamaytirilgan. Maxsus komissiya 31 ta kompaniyani buzuvçi deb topgan, ulardan 12 tasi kelişilgan harakatda qatnaşgan. Jarima 28,9 mlrd söm, byudjetga undiriş 34,1 mlrd söm. Qaror haqidagi xabar 2026-yil 30-martda çiqqan.
- **Narx ösişi** [manba: yangilik]. kun.uz böyiça birjada propan narxi 2024-yil 27-dekabrdan 2025-yil 30-dekabrgaça tonnasiga 6,4 mln sömdan 8,08 mln sömga çiqqan (+27,56%), sotuv hajmi esa tuşgan.
- **Boşqa işlar** [manba: yangilik]. Lukoil (texnik oltingugurt narxini manipulyatsiya qiliş), kömir va un savdosidagi buzilişlar, unni birjani çetlab sotiş.
- **Qömitaning 2026-yil iş rejasi** [manba: rasmiy PDF, töliq öqilmagan]. Unda kartel kelişuvlarini aniqlaş uçun yangi mexanizmlar joriy etiş nazarda tutilgan. Asosiy sohalar: oziq-ovqat, energetika, quriliş, transport.

**Halol izoh.** Biz avval "Qömita propan işini 4–5 oy keçikib topdi" deb öylagan edik. Bu töliq töğri emas: Qömita 2026-yil 11-yanvardayoq propan qimmatlaşgani haqida izoh bergan [manba: yangilik]. Demak, muammoni yanvarda bilişgan, qaror esa martda çiqqan. Töğriroq daʼvo şunday: **"belgilar paydo bölgan kunlardayoq avtomatik signal va tayyor dalillar töplami"**. Bu holda tergov tezroq boşlanadi va dalil yiğişga ketadigan vaqt qisqaradi. "4 oy oldin topardik" deb aytmaymiz.

## 3. Yeçim: Market Pulse qanday işlaydi

1. **Kuzatadi.** Savdo vaqtida har 5 daqiqada UZEX saytining oçiq sahifalaridan bugungi lotlar va bitimlarni oladi.
2. **Saqlaydi.** Har bir olingan nusxa özgarmas arxivga yoziladi. Tarix şu kundan boşlab töplanadi.
3. **Belgilarni qidiradi** (ML va statistika, LLMʼsiz):

| Belgi | Qanday ölçanadi | Raqobat töğrisidagi qonun |
|---|---|---|
| Parallel narx | Bir bozordagi sotuvçilarning boşlanğiç narxi bir oynada, bir yönalişda özgaradi | 19, 29-moddalar |
| Narx qotişi | Sotuvçilar orasidagi narx farqi keskin kamayadi (kartelning klassik belgisi) | 29-modda |
| Hajm uşlaş | Birjaga çiqarilgan hajm kamayadi, sotilgan uluş ~100%, narx esa ösadi | 19-modda |
| Navbatma-navbat yutiş | Ğoliblar rotatsiyasi, hudud böyiça bölinib oliş | 19-modda |
| Lotni qaytarib oliş, birjani çetlab sotiş | Delisting va töğridan-töğri şartnomalar | 29-modda |
| Aloqadorlik | Umumiy taʼsisçi, direktor yoki manzil böyiça graf | 10-modda (şaxslar guruhi) |

4. **Risk bali va ogohlantiriş.** Har bozor va har sotuvçilar guruhi uçun ball hisoblanadi, sababi bilan birga. Ball yuqori bölsa, inspektorga xabar boradi (boşqaruv paneli va Telegram).
5. **Dalillar töplami.** LLM grafiklar, bitimlar va belgilarni özbekça huquqiy matnga aylantiradi, moddalarga havola beradi va DOCX xat loyihasini tayyorlaydi.
6. **Qarorni inspektor qiladi.** Signal ayblov emas, tekşirişga asos xolos.

Qonun moddalari matni loyihada bor (`data/laws/competition.jsonl`) [tekşirildi]. 29-modda birjada quyidagilarni aniq taqiqlaydi: iştirokçilar faoliyatini muvofiqlaştiriş, muvofiqlaştirilgan harakatlar natijasida narxning keskin oşişi yoki qotib qolişi, hiyla-nayrang hisoblanadigan harakatlar, hamda elektron savdoda narxni sunʼiy şakllantiradigan narx algoritmidan foydalaniş.

## 4. Maʼlumotlar: qayerdan va qançalik işonçli

### 4.1. Oçiq manbalar

| Manba | Nima beradi | Holat |
|---|---|---|
| UZEX: bugungi lotlar (`/Trade/NewSpotTable`) | Sotuvçi nomi, tovar, şartnomadagi hajm, boşlanğiç narx, şartnomalar soni, ombor, savdo vaqti | [tekşirildi] kun davomida yangilanadi |
| UZEX: bitimlar reyestri (`/Trade/List`) | Sana, narx, miqdor, şartnoma raqami, turi, holati; Excelga yuklaş | [tekşirildi] |
| UZEX: Delisting, töğridan-töğri şartnomalar, haftalik kotirovkalar, narx darajalari | Qöşimça signallar va tarixiy taqqoslaş | sahifalar bor, içi tekşirilmagan |
| UZEX `robots.txt` | Asosiy savdo sahifalariga ruxsat bor. `/Trade/OffersSum...`, `/Trade/Offer`, şaxsiy kabinet va qidiruv yopiq | [tekşirildi] |
| yuz.uz haftalik hisobotlari | Suyultirilgan gaz böyiça haftalik örtaça narx, çiqarilgan va sotilgan hajm | [tekşirildi] mavjud, yiğilmagan |
| Yuridik şaxslar reyestri | Taʼsisçi va direktor (aloqadorlik uçun) | [nomaʼlum] qanday olinişi tekşirilmagan |

### 4.2. Narxlar haqiqiymi?

- Narxlar davlat tomonidan belgilanmaydi. **Boşlanğiç narxni va hajmni sotuvçi özi tanlaydi** va broker orqali kiritadi. Yakuniy narx savdoda xaridorlar raqobatida şakllanadi.
- Lot rasmiy oferta hisoblanadi: bitim kliring orqali ötadi, bajarmaslik arbitraj va jarimaga olib keladi. Şuning uçun manba işonçli.
- Kompaniyalarning ataylab qilgan "soxta" harakatlari (şerigiga qimmat sotiş, ataylab sotilmaydigan narx qöyiş, lotni qaytarib oliş) xalaqit emas, aynan biz izlaydigan signal.
- Bu **ulgurji** narxlar, dökondagi narx emas.
- Ayrim tovarlarda boşlanğiç narxga rasmiy çeklov bölişi mumkin [nomaʼlum].

### 4.3. Halol çeklovlar

- **Tarix çuqurligi** [nomaʼlum]. Bitimlar reyestri qançalik orqaga ketişini bilmaymiz: sahifalaş forma orqali işlaydi, oddiy havola bilan oçilmadi.
- **Bitimni sotuvçiga boğlaş** [nomaʼlum]. Reyestrda sotuvçi nomi körinmadi, şartnoma raqami orqali boğlanişi tekşirilmagan.
- **Propan backtesti zaif.** 2025-yil noyabr – 2026-yil yanvar uçun hozirça faqat haftalik, umumlaşgan maʼlumot bor (yuz.uz, kun.uz). Bundan "bozorda narx ösdi, hajm tuşdi" signalini körsatsa böladi, lekin **qaysi 12 sotuvçi kelişgani**ni körsatib bölmaydi. Buning uçun mentorlar yoki UZEXdan sotuvçilar kesimidagi data kerak.
- **Sayt şartlari** [nomaʼlum]. `robots.txt` ruxsat beradi, lekin saytdan foydalaniş şartlarini öqimaganmiz.
- **Sayt özgarişi.** Sahifa tuzilişi özgarsa, yiğuvçi buziladi. Xom nusxalarni saqlaş va test kerak.
- **Kodirovka** [tekşirildi]. Rus tilidagi sahifada matn buzilmagan: UZEX kirill harflarini HTML-entity (`&#1089;` kabi) qilib beradi. Yiğuvçi ularni oddiy harfga qaytaradi, şuning uçun muammo yöq.

### 4.4. Sintetik data

Aniqlikni ölçaş uçun "javobi maʼlum" data kerak, şuning uçun sintetik generator baribir kerak. Real bozor parametrlaridan foydalanamiz (sotuvçilar soni, narx darajasi, hajm) va içiga kelişilgan guruhni joylaymiz. Sintetik data hamma joyda **"sintetik"** deb aniq belgilanadi va real kompaniya nomlari bilan aralaştirilmaydi.

## 5. Real vaqt arxitekturasi

```
UZEX sahifalari --(savdo vaqtida har 5 daqiqada)--> yiğuvçi
   --> xom nusxa (özgarmas arxiv) --> tozalaş (tovar guruhi, sotuvçi)
   --> belgilar (har soatda + kun yakunida) --> risk bali
   --> signal: boşqaruv paneli + Telegram --> dalillar töplami (DOCX)
```

- "Real vaqt" bu yerda öşa savdo kunining özi degani. Kartel belgilari soatlarda emas, kunlarda şakllanadi.
- Sörovlar sekin böladi: har 5 daqiqada bir neçta sahifa. Yopiq sahifalarga tegmaymiz.
- **Muhim:** tarix biz yiğişni boşlagan kundan töplanadi. Qaror qabul qilinsa, yiğuvçini birinçi navbatda işga tuşiriş kerak.

## 6. AI qismi va LLM

- **Yadro LLMʼsiz işlaydi.** Belgilarni ML va statistika topadi: korrelyatsiya, anomaliya qidiriş, keskin buriliş nuqtalarini topiş, graf tahlili. Bu qism bepul, tez va natijasi har safar bir xil, şuning uçun inspektor tekşira oladi.
- **LLM kerak böladigan joylar:**
  - dalillar töplami va xat loyihasi (özbekça, moddalarga havola bilan);
  - tovar nomlarini birlaştiriş ("Сжиженный газ пропан-бутан", "СУГ ПБТ", "propan" bitta tovar);
  - inspektorga oddiy tilda izoh beriş.
- **Bepul Gemini API kaliti yetadi** [taxmin]. LLM işi kam, javoblar yozib olinadi, takroriy çaqiruv bölmaydi. Uç narsani biliş kerak:
  - bepul tarifda sörovlar soni çeklangan;
  - Google bepul tarifdagi sörovlarni öz mahsulotlarini yaxşilaş uçun işlatişi mumkin [tekşiriş kerak, şartlar özgarib turadi]. Birja datasi oçiq, şuning uçun demo uçun muammo emas. Real joriy etişda pullik yoki Qömita serveridagi model işlatiladi;
  - LLM qatlami (`ziyrak/llm.py`) bitta interfeysli, Geminiʼni qöşiş kiçik özgariş.
- API kaliti faqat `.env` faylida turadi. Çatga, kodga va hujjatlarga yozilmaydi.
- LLM yozgan huquqiy matnni yurist albatta tekşiradi.

## 7. Hozirgi koddan nima qoladi

Django backend, qonunlar korpusi va moddalar qidiruvi, LLM qatlami (yozib oliş va qayta öynatiş bilan), DOCX generator, graf interfeysi (qizil iplar kompaniyalar aloqasini körsatadi), fon vazifalari, 2026 alifbosi konvertori.

Taxminan 40–50% tayyor [taxmin]. Yangi qismlar: yiğuvçi, data modeli (lot, bitim, sotuvçi, bozor), belgilar va risk bali, sintetik generator, 3–4 ta yangi sahifa, xat şabloni.

Hozirgi oferta tekşiriş moduli taqdimotda "2-modul: platforma şartlari" sifatida qisqa qolişi mumkin. Buni jamoa hal qiladi.

## 8. Demo rejasi

1. **Jonli rejim.** Bugungi real birja oqimi: sotuvçilar, narxlar, risk ballari.
2. **Propan backtesti.** Haftalik data böyiça "narx ösdi va hajm tuşdi" signali qaysi haftada yonişini körsatamiz. Sotuvçilar kesimidagi data olinsa, kelişgan guruhni ham körsatamiz.
3. **Kartel simulyatsiyasi.** Oqimga sintetik kelişilgan sotuvçilar qöşiladi va signal sahnada jonli yonadi. Ekranda **"simulyatsiya"** deb aniq yoziladi.

## 9. Halol xavflar va zaif joylar

1. **Parallel narx har doim ham kartel emas.** Import narxi, valyuta kursi yoki yoqilği qimmatlaşsa, hamma sotuvçi qonuniy ravişda birga narx kötaradi. Notöğri signal köp bölişi mumkin. Yeçim: umumiy omillarni hisobga oliş (kurs, import narxi, mavsum) va qarorni inspektorga qoldiriş. Hakamlar buni albatta söraydi.
2. **Data kirişi uzilişi mumkin**: sayt özgarsa yoki bizni bloklasa.
3. **Propan backtesti umumlaşgan data bilan zaif** (4.3-bölim).
4. **Raqobatçilar bor.** UZEX AI hackathonida (2026-yil noyabr) "Справедливая цена" va "Прозрачные торги" yönalişlari bölgan, yaʼni öxşaş ğoyalar bilan işlaganlar bor. Bizning farqimiz: raqobat qonuni moddalariga boğlaş, Qömita inspektorining iş jarayoni va dalillar töplami.
5. **Qömitada allaqaçon şunga öxşaş vosita bölişi mumkin** [nomaʼlum]. Mentorlardan söraş kerak.
6. **Huquqiy va etik xavf.** Real kompaniyani taqdimotda "kartel" deb ataş mumkin emas. Faqat allaqaçon eʼlon qilingan qarorlar misol qilinadi, yangi şubhalar anonimlaştiriladi. YaTT (yakka tartibdagi tadbirkor) nomi şaxsiy maʼlumot hisoblanadi, demoda yaşiriladi.
7. **Ilgari yozilgan kod qoidasi** [nomaʼlum]. Xakatondan oldin yozilgan kodni işlatiş mumkinmi, degan savolga taşkilotçilar hali javob bermagan (`docs/rules.md`).
8. **Vaqt va hajm.** Ğoyani xakaton örtasida almaştiriş iş hajmini oşiradi, hozirgi modulni sayqallaş esa töxtaydi.

## 10. Taşkiliy masalalar

### 10.1. Jamoa hal qilişi kerak bölgan savollar

- Ğoyani almaştiramizmi? Yoki Radar asosiy bölib, oferta moduli ikkinçi böladimi?
- Qaysi bozordan boşlaymiz: suyultirilgan gaz (propan), sement, un yoki kömirmi? Tavsiya: propan, çunki tayyor real iş bor.
- Qaysi LLM: bepul Gemini yoki Claude?
- Mentorlar bilan kim gaplaşadi?
- Yiğuvçini qaçon işga tuşiramiz? Tavsiya: qaror qabul qilingan kuni.

### 10.2. Rollar

| Rol | Vazifa |
|---|---|
| Data | UZEX yiğuvçisi, yuz.uz arxivi, sintetik generator, data sifati |
| AI / analitika | Belgilar, risk bali, umumiy omillarni hisobga oliş, benchmark |
| Backend | Data modeli, API, fon vazifalari, Telegram ogohlantiriş |
| Frontend | Radar sahifasi, bozor sahifasi (narx va hajm grafigi signal belgilari bilan), kompaniyalar grafi, iş vaqt çiziği |
| Yurist | Belgilarni 10, 19, 29-moddalarga boğlaş, xat matnini tekşiriş, "signal ayblov emas" tilini nazorat qiliş |
| Taqdimot | Propan hikoyasi, demo ssenariysi, hakam savollariga javoblar |

## 11. Mentorlarga savollar

1. Qömitada birja savdolarini kuzatadigan içki vosita bormi? Bölsa, unda nima yetişmaydi?
2. Sotuvçilar kesimidagi anonimlaştirilgan bitimlar datasini oliş mumkinmi? Masalan, 2025–2026-yillardagi suyultirilgan gaz böyiça.
3. Qaysi bozorlar eng oğriqli: energetika, quriliş materiallari yoki oziq-ovqatmi?
4. Xakatondan oldin yozilgan kodni işlatiş mumkinmi?

Xabar loyihasi:

> Assalomu alaykum! Biz birja savdolarida raqobatga qarşi muvofiqlaştirilgan harakatlarni erta aniqlaydigan AI vosita ustida işlayapmiz (Raqobat töğrisidagi qonun, 19 va 29-moddalar). Savolimiz: UZEX savdolari böyiça anonimlaştirilgan bitimlar datasini (tovar, sana, sotuvçi ID, boşlanğiç narx, hajm, sotilgan narx) olişning imkoni bormi? Masalan, 2025–2026-yillar uçun suyultirilgan gaz böyiça.
> Hurmat bilan, Ziyrak AI jamoasi

## 12. Iş rejasi (taxminiy tartib)

0. Jamoa qarori va mentorlarga savollar.
1. Yiğuvçi: bugungi lotlar va bitimlar, xom arxiv, SQLite. Darhol işga tuşadi.
2. yuz.uz haftalik propan datasi (2025-oktabr – 2026-mart).
3. Sintetik generator va belgilar, risk bali, benchmark (precision, recall, signal qança kun içida çiqadi).
4. Propan backtesti.
5. Interfeys: Radar, bozor sahifasi, graf, vaqt çiziği.
6. Dalillar töplami (LLM va DOCX), keyin taqdimot va demo ssenariysi.

## 13. AI yordamçingizga beriladigan savollar

Hujjatni töliq bering va quyidagilarni sörang:

- "Bu taklifning eng zaif uçta joyini ayt. Hakam qanday savol beradi va unga qanday javob beramiz?"
- "Parallel narx özgarişini qonuniy sabablardan (kurs, import narxi, mavsum) qanday ajratamiz? Oddiy va tuşuntirib böladigan usul taklif qil."
- "Kartel belgilarini aniqlaşning (cartel screening, bid-rigging screens) xalqaro tajribasini qisqaça tuşuntir: OECD va boşqa raqobat organlari nima işlatadi?"
- "Haftalik umumlaşgan data bilan propan backtestini qanday halol körsatamiz?"
- "UZEX sahifasidan maʼlumot yiğadigan, saytga yuk tuşirmaydigan va `robots.txt` ga amal qiladigan skript tuzilmasini taklif qil."
- "Sintetik kartel datasini qanday yaratamiz, şunda u real bozorga öxşasin va natija aldamçi bölmasin?"
- "Bepul Gemini API bilan işlaganda limit va maxfiylik böyiça nimalarga eʼtibor beriş kerak?"
- "3 daqiqalik taqdimot rejasini tuz: muammo, yeçim, jonli demo, raqamlar, joriy etiş."

## Manbalar

- [kun.uz: Raqobat qömitasi propan narxini sunʼiy oşirgan 31 ta kompaniyani jarimaga tortdi](https://www.kun.uz/news/2026/03/30/raqobat-qomitasi-propan-narxini-suniy-oshirgan-31-ta-kompaniyani-jarimaga-tortdi)
- [anhor.uz: propan bozorida kelişuv uçun 12 kompaniya jarimaga tortildi](https://anhor.uz/news/propana/)
- [podrobno.uz: propan böyiça iş](https://podrobno.uz/cat/obchestvo/gazovyy-sgovor-desyatki-kompaniy-nakazali-za-manipulyatsii-s-tsenami-na-propan/)
- [kun.uz: propan narxi ösdi, birjadagi hajm tuşdi (2026-01-08)](https://kun.uz/en/news/2026/01/08/propane-prices-surge-in-uzbekistan-as-exchange-sales-volumes-shrink)
- [kun.uz: Qömita propan qimmatlaşgani yuzasidan izoh berdi (2026-01-11)](https://kun.uz/kr/news/2026/01/11/raqobat-qomitasi-propan-qimmatlashgani-yuzasidan-izoh-berdi)
- [kun.uz: Uzbekkömirga nisbatan iş qözğatildi](https://kun.uz/ru/news/2026/06/02/v-otnoshenii-ao-uzbekugol-vozbujdeno-delo-o-narusheniyax-pri-sbyte-uglya-280c09)
- [spot.uz: birjani çetlab sotiş](https://www.spot.uz/ru/2026/09/25/exchange-dodging/)
- [Raqobat qömitasining 2026-yil I yarim yillik iş rejasi](https://raqobat.gov.uz/wp-content/uploads/2025/12/qo%E2%80%98mita_ish_rejasi_2026_jil_1_yarim_jillik.pdf)
- [yuz.uz: UZEX haftalik hisoboti (suyultirilgan gaz)](https://yuz.uz/ru/news/na-uzbekskoy-respublikanskoy-tovarno-srevoy-birje-snizilis-tsen-na-sjijenny-gaz-katodnuyu-med-i-zerno)
- [spot.uz: UZEX AI hackathon](https://www.spot.uz/ru/2026/10/30/uzex-ai/)
- [lex.uz: Raqobat töğrisidagi qonun (ÖRQ-850)](https://lex.uz/ru/acts/6518383)
- [UZEX: bugungi lotlar](https://uzex.uz/Trade/NewSpotTable) va [bitimlar reyestri](https://uzex.uz/Trade/List)
