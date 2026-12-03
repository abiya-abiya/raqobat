# Ziyrak AI — raqamli platformalar şartnomalarini AI bilan tekşiriş

> **Holat (2026-12-03):** bu hujjat loyihaning birinçi ğoyasini (ofertalarni tekşiriş) tasvirlaydi. Loyiha keyin **Bozor radari**ga ötdi: birjada kartel va ustun mavqe belgilarini topiş, kuzatuv (replay), tergov stoli. Hozirgi holat `README.md` va `Ziyrak-AI-qisqa.md` da, radar taklifi `docs/radar-taklif.md` da. Oferta tahlilining API qismi saqlanib qolgan. Radar **3-trek (AI for Market Monitoring)** ga mos; quyidagi 5-trek birinçi ğoya uçun yozilgan.

> Xakaton: **AI Competition & Consumer Protection Challenge 2026** (https://hackaton.fairtech.uz/)
> Taşkilotçi: Özbekiston Raqobat qömitasi
> Trek: **5-trek — AI for Digital Markets** (raqamli platformalar va elektron tijoratni tahlil qiliş)

## 1. Bir gapda

Marketpleys, bank, telekom va boşqa platformalarning ofertalari va şartnomalarini AI öqib çiqadi, qonunga zid yoki adolatsiz bandlarni topadi, qaysi modda buzilganini körsatadi va inspektor uçun körsatma loyihasini tayyorlaydi. Qaror har doim inspektorda qoladi.

## 2. Nega aynan şu trek

- 5-trekda taşkilotçilar tayyor topşiriq (challenge) bermagan. Köp jamoa tayyor topşiriqli treklarni tanlaydi, şuning uçun bu yerda raqobat kamroq.
- Qömitaning özi şu iş bilan şuğullanadi: 2026-yil mart oyida marketpleyslar (Uzum Tezkor, BeeMarket va boşqalar) ofertalarini qölda tekşirib, **45 ta kamçilik** topgan va hammasini tuzattirgan. Biz şu qöl mehnatini avtomatlaştiramiz.
- 2024-yilda raqamli platformalarning ustun mavqe mezonlari qabul qilingan. Ustun mavqedagi platforma şartlarini özgartirişdan **15 kun oldin** eʼlon qilişi şart. Buni kuzatadigan vosita hozir yöq.
- Qömita "Fair Tech" yagona axborot tizimini qurmoqda. Bizning loyiha unga **qöşimça modul** sifatida ulanadi, ular qilayotgan işni takrorlamaydi.

## 3. Muammo

- Platformalar ofertalari uzun (20–60 bet), tez-tez özgaradi va heç kim ularni öqimaydi.
- Içida isteʼmolçi va sotuvçiga zarar bandlar böladi:
  - **Isteʼmolçi uçun:** şartni bir tomonlama özgartiriş, javobgarlikdan voz keçiş, pulni qaytarişni çeklaş, şaxsiy maʼlumotga majburiy rozilik, avtomatik obuna.
  - **Sotuvçi uçun:** eksklyuzivlik, "boşqa joyda arzonroq sotma" (narx paritet), sababsiz bloklaş, ogohlantirişsiz komissiya oşiriş, tölovni keçiktiriş, platformaning öz tovarini oldinga surişi.
- Qömita inspektorlari buni qölda qiladi: sekin, hamma platformani qamrab bölmaydi, özgarişlar ötkazib yuboriladi.

## 4. Yeçim qanday işlaydi

```
Platforma sayti / qoʻlda yuklangan fayl
        │
        ▼
1. Yigʻish      — crawler ofertani avtomatik yuklab oladi (yoki inspektor PDF/DOCX yuklaydi)
2. Versiya      — har kuni tekshiradi, oʻzgarish boʻlsa farqini (diff) koʻrsatadi, 15 kun qoidasini tekshiradi
3. Boʻlish      — matnni alohida bandlarga ajratadi
4. Qonun qidirish (RAG) — har bir bandga mos qonun moddalarini topadi
5. AI tahlil    — band adolatsizmi, qaysi toifa, qaysi modda, qanchalik jiddiy
6. Natija       — dashboard + koʻrsatma loyihasi (DOCX), inspektor tasdiqlaydi yoki rad etadi
```

Qöşimça imkoniyat: **dark pattern skaneri** — saytdagi aldamçi dizaynni topadi (yaşirin tölov, oldindan belgilangan katakça, bekor qilişni qiyinlaştiriş).

## 5. Qaysi hujjatlar bilan işlaydi

Faqat oferta emas. Har bir hujjat turi uçun alohida "profil" (bandlar toifasi + tegişli qonunlar) böladi:

| Hujjat | Qayerdan olinadi |
|---|---|
| Isteʼmolçi ofertasi, foydalanuvçi şartnomasi | Oçiq sayt, avtomatik |
| Marketpleysning sotuvçi şartnomasi va tariflari | Sotuvçi portali (ommaviy oferta) yoki Qömita sörovi |
| Maxfiylik siyosati, nasiya (BNPL) şartlari | Oçiq sayt |
| Telekom ofertalari | Operator sayti |
| Tender texnik topşiriği | Davlat xaridlari portali |
| Normativ hujjat loyihalari | regulation.gov.uz |
| Uy qurilişi, avtomobil, taʼlim şartnomalari | Fuqaro şikoyatiga ilova |
| Diler, distribyutor şartnomalari | Faqat Qömita sörovi orqali |

**Qömita bu hujjatlarni qanday oladi?** "Raqobat töğrisida"gi qonun (ÖRQ-850):
- **32-modda:** Qömita har qanday kompaniyadan hujjat va maʼlumotni bepul sörab oliş huquqiga ega.
- **42-modda:** bermagan yoki keçiktirgan kompaniyaga 50 BHM jarima.
- **14- va 18-moddalar:** ustun mavqe va ustun muzokara kuçini suiisteʼmol qiliş, kamsituvçi va majburiy şartlar taqiqlangan.

Demoda **faqat oçiq hujjatlar** işlatiladi. Yopiq hujjatlar örniga "sintetik namuna" deb belgilangan misollar körsatiladi.

## 6. Texnologiyalar

| Qism | Texnologiya |
|---|---|
| Yiğiş | Python, Playwright, trafilatura, pdfplumber, Tesseract OCR (uzb/rus) |
| Saqlaş va versiya | SQLite, difflib (keyin: PostgreSQL + pgvector) |
| Qonunlar bazasi (RAG) | lex.uz matnlari, BM25 + bge-m3 embedding (laptop GPUʼda işlaydi) |
| AI tahlil | Claude API: Haiku — hamma bandlarni tez saralaş; Sonnet — şubhali bandlar va körsatma matni |
| Backend | FastAPI (OpenAPI — Fair Techʼga ulaş uçun) |
| Frontend | Streamlit (keyin: Next.js) |
| Hujjat çiqariş | python-docx (körsatma loyihasi) |

**Narx:** demo uçun AI token xarajati taxminan **10–15 dollar** (arzon modelda saralaş, keşlaş, batch). Xavfsizlik uçun 100 dollar limit qöyiladi.

## 7. Sifatni qanday isbotlaymiz

- Yurist bilan 200–300 ta bandni qölda belgilaymiz (adolatli / adolatsiz + toifa).
- Tizim natijasini şu bilan soliştirib **aniqlik (precision) va töliqlik (recall)** raqamlarini körsatamiz. Xakaton sayti "qayta takrorlanadigan benchmark" talab qiladi.
- Asos: Yevropa Ittifoqining adolatsiz şartlar direktivasi va UNFAIR-ToS / CLAUDETTE ilmiy maʼlumotlar töplamlari.

## 8. Jamoada kim nima qiladi (taklif)

| Rol | Vazifa |
|---|---|
| Backend / data | Crawler, versiya va diff, PostgreSQL, FastAPI |
| AI / ML | Bandlarga böliş, RAG, AI tahlil, benchmark |
| Frontend | Dashboard, diff körinişi, körsatma yuklab oliş |
| Yurist / huquq | Bandlar toifasi, 200–300 band belgilaş, qonun moddalarini tekşiriş |
| Pitch | Taqdimot, demo video, hakamlar savollariga javob |

## 9. Hakamlar söraşi mumkin bölgan savollar

- **"Hujjatlarni qayerdan olasiz?"** — Asosiy qismi oçiq. Yopiqlari 32-modda böyiça sörov yoki şikoyat ilovasi orqali keladi, inspektor tizimga yuklaydi.
- **"AI xato qilsa-çi?"** — AI faqat taklif beradi, qarorni inspektor qabul qiladi. Har bir topilmada qonun moddasi va asos matni körsatiladi.
- **"Bu Qömita vakolatimi?"** — Ha: raqobat qonunining 14- va 18-moddalari, isteʼmolçilar huquqlarini himoya qiliş qonuni. Mart 2026'dagi 45 ta kamçilik — bunga amaliy misol.
- **"Fair Tech bilan qanday boğlanadi?"** — Alohida modul, OpenAPI orqali ulanadi.

## 10. Keyingi qadamlar

1. Jamoani yiğiş va xakatonga röyxatdan ötiş (5-trek).
2. Oçiq ofertalarni va lex.uz qonunlarini yiğiş.
3. Bandlar toifasini (taxonomy) yurist bilan kelişiş.
4. MVP: yiğiş → tahlil → dashboard.
5. Benchmark va pitch.
