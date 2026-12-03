# Market Pulse — qisqaça

**Xakaton:** Raqobat qömitasining AI Competition & Consumer Protection Challenge 2026, **3-trek (AI for Market Monitoring)**: bozorlar va narxlar monitoringi, kartel kelişuvlari alomatlarini aniqlaş.

**Ğoya:** Market Pulse butun tovar birjasini (UZEX) kuzatadi va kartel kelişuvi hamda ustun mavqeni suiisteʼmol qiliş belgilarini erta topadi. Har bir belgi Raqobat töğrisidagi qonunning qaysi moddasiga tegişli ekani sababi bilan körsatiladi. Qarorni inspektor qabul qiladi.

**Nega kerak:**
- Qömita narxni sunʼiy oşiriş işlarini hozir keç, narx allaqaçon ösganda oçadi. Masalan, 2025-yil noyabr – 2026-yil yanvarda propan bozorida 31 ta importyorga jarima solingan.
- Birjada har kuni minglab lot bor, ularni qölda kuzatib bölmaydi.

**Qanday işlaydi:**
1. Yiğuvçi birjaning oçiq sahifalaridan lotlar va bitimlarni har kuni oladi, dollar kursi taʼsirini olib taşlaydi.
2. Ekranlar parallel narx ösişi, narx qotişi, hajmni uşlab qoliş, ustun mavqe narxi va çakana narx asimmetriyasini topadi.
3. Modda faktlardan tanlanadi: ikki va undan ortiq mustaqil sotuvçi birga harakat qilsa 19 va 29-moddalar, bitta sotuvçining uluşi 40% va undan ortiq bölsa 13 va 18-moddalar.
4. **Kuzatuv**: bozor kamera yozuvi kabi tez öynatiladi, aniq belgi topilsa tasma töxtaydi va alert sinovdagi aniqlik foizi bilan çiqadi. Har bir kuzatuv tarixga saqlanadi va töxtagan joyidan davom etadi.
5. **Tergov stoli**: inspektor bozor, sotuvçi va signallarni taxtaga qöyib, qizil iplar bilan boğlaydi; bozordagi taşkilotlarni bir bosişda karta qilib qöşadi (bozor bilan uluş ipi özi tortiladi); iş xulosasi DOCX formatida yuklab olinadi.

**Halol çeklov:** natijalar hozirça faqat sintetik dunyoda ölçangan (precision va recall 1.0, kutilgan modda har bir holatda töğri). Haqiqiy bozorda tekşiriş uçun Qömitadan yoki birjadan sotuvçilar böyiça tarixiy lotlar kerak.

**Texnologiyalar:** Python, Django REST Framework, PostgreSQL (SQLite zaxira sifatida), React + Vite + Tailwind, Claude yoki Gemini API (kalit bölmasa bepul qoidaga asoslangan rejim).

**Jamoa:** New-Era team.
