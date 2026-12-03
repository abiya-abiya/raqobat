// Market Pulse pitch deck: 9 editable slides (pptxgenjs).
// Text, numbers, cards, icons and the chart are native PowerPoint objects;
// only the night backgrounds and the product screenshots are pictures.
const pptxgen = require("pptxgenjs");
const React = require("react");
const ReactDOMServer = require("react-dom/server");
const sharp = require("sharp");
const lu = require("react-icons/lu");
const { applyTheme } = require("./apply_theme.js");
const SPEECH = require("./speech-text.js");
// Speaker notes: the pitch speech for the slide (speech-text.js), then facts and sources for questions.
const notesFor = (n, ...extra) =>
  [SPEECH[n - 1].paras.map((p) => p.replace(/\*\*/g, "")).join("\n"), ...extra].join("\n\n");

const OUT = process.argv[2] || "Market-Pulse-pitch.pptx";

// Brand: frontend/src/index.css (night, cobalt, turquoise, saffron).
const HEX = {
  night: "0A1430", night2: "10204B", white: "FFFFFF", porcelain: "EEF1F5",
  cobalt: "1F3F8F", cobaltHi: "2A52B0", cobaltLt: "9DB8FF",
  turq: "0B7F7A", glow: "22B8AD", turqLt: "86E8DD",
  saffron: "FFD86B", saffronDeep: "F2B631",
  ember: "FF6F61", emberDeep: "B8302B",
  muted: "B3C0DD", faint: "7F8DB3",
};
const THEME = {
  name: "Market Pulse",
  headFontFace: "Bahnschrift SemiBold",
  bodyFontFace: "Segoe UI",
  colors: {
    dk1: HEX.night, lt1: HEX.white, dk2: HEX.night2, lt2: HEX.porcelain,
    accent1: HEX.glow, accent2: HEX.saffron, accent3: HEX.cobaltHi,
    accent4: HEX.ember, accent5: HEX.turq, accent6: HEX.cobalt,
    hlink: HEX.turqLt, folHlink: HEX.cobaltLt,
  },
};

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.333 x 7.5 in
pres.title = "Market Pulse";
pres.subject = "Birjadagi kartel belgilarini erta aniqlaydigan SI radar";
pres.author = "New-Era jamoasi";
pres.company = "New-Era jamoasi";
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
const HEAD = THEME.headFontFace;
const NUM = "Bahnschrift SemiBold";

// ---------- helpers ----------
async function icon(name, color, size = 256, stroke = 1.8) {
  const svg = ReactDOMServer.renderToStaticMarkup(
    React.createElement(lu[name], { color: "#" + color, size: String(size), strokeWidth: stroke })
  );
  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  return "image/png;base64," + png.toString("base64");
}
const glowShadow = (color = HEX.glow, opacity = 0.45, blur = 28) => ({ type: "outer", color, opacity, blur, offset: 0, angle: 90 });
const softShadow = () => ({ type: "outer", color: "000000", opacity: 0.35, blur: 18, offset: 4, angle: 90 });

function glass(s, x, y, w, h, o = {}) {
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, {
    x, y, w, h, rectRadius: o.r ?? 0.16,
    fill: { color: o.fill ?? HEX.white, transparency: o.transparency ?? 93 },
    line: { color: o.line ?? HEX.white, width: o.lineWidth ?? 1, transparency: o.lineTransparency ?? 80 },
    shadow: o.shadow,
    objectName: o.name,
  });
}
function txt(s, text, x, y, w, h, o = {}) {
  s.addText(text, {
    x, y, w, h, margin: 0, isTextBox: true, valign: o.valign ?? "top", align: o.align ?? "left",
    fontFace: o.font, fontSize: o.size ?? 14, color: o.color ?? HEX.white, bold: o.bold,
    charSpacing: o.charSpacing, lineSpacingMultiple: o.lsm, paraSpaceAfter: o.psa,
    objectName: o.name, fit: "none",
  });
}
function pill(s, text, x, y, w, h, o = {}) {
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, {
    x, y, w, h, rectRadius: h / 2,
    fill: { color: o.fill ?? HEX.white, transparency: o.transparency ?? 90 },
    line: { color: o.line ?? HEX.white, width: 1, transparency: o.lineTransparency ?? 75 },
    objectName: o.name ? o.name + " fon" : undefined,
  });
  s.addText(text, {
    x: x + (o.padL ?? 0.18), y, w: w - (o.padL ?? 0.18) - 0.12, h, margin: 0, isTextBox: true, valign: "middle",
    align: o.align ?? "left", fontSize: o.size ?? 12, color: o.color ?? HEX.white, bold: o.bold,
    charSpacing: o.charSpacing, fontFace: o.font, objectName: o.name,
  });
}
function dot(s, x, y, d, color, o = {}) {
  s.addShape(pres.shapes.OVAL, {
    x, y, w: d, h: d, fill: { color, transparency: o.transparency ?? 0 },
    line: o.line ? { color: o.line, width: o.lineWidth ?? 1, transparency: o.lineTransparency ?? 0 } : { type: "none" },
    shadow: o.shadow, objectName: o.name,
  });
}

// ---------- layouts ----------
pres.defineSlideMaster({
  title: "MP Sarlavha",
  background: { color: HEX.night },
  objects: [
    { image: { path: "img/logo.png", x: 12.27, y: 0.46, w: 0.46, h: 0.46 } },
    {
      placeholder: {
        options: { name: "eyebrow", type: "body", x: 0.65, y: 0.5, w: 9, h: 0.3, fontSize: 12, bold: true, color: HEX.turqLt, charSpacing: 4, margin: 0, valign: "middle" },
        text: "",
      },
    },
    {
      placeholder: {
        options: { name: "title", type: "title", x: 0.65, y: 0.84, w: 11.3, h: 0.78, fontFace: HEAD, fontSize: 34, color: HEX.white, valign: "top", align: "left", margin: 0 },
        text: "",
      },
    },
  ],
  slideNumber: { x: 12.13, y: 6.98, w: 0.6, h: 0.3, fontSize: 11, color: HEX.faint, align: "right" },
});
pres.defineSlideMaster({
  title: "MP Muqova",
  background: { color: HEX.night },
  objects: [
    {
      placeholder: {
        options: { name: "title", type: "title", x: 0.75, y: 2.25, w: 6.6, h: 2.75, fontFace: HEAD, fontSize: 42, color: HEX.white, margin: 0, valign: "top", align: "left" },
        text: "",
      },
    },
  ],
});

function header(s, eyebrow, title, eyebrowColor) {
  s.addText(eyebrowColor ? [{ text: eyebrow, options: { color: eyebrowColor } }] : eyebrow, { placeholder: "eyebrow" });
  s.addText(title, { placeholder: "title" });
}

(async () => {
  const I = {
    radar: await icon("LuRadar", HEX.turqLt), dollar: await icon("LuDollarSign", HEX.turqLt),
    scan: await icon("LuScanSearch", HEX.turqLt), scale: await icon("LuScale", HEX.turqLt),
    file: await icon("LuFileCheck2", HEX.turqLt), landmark: await icon("LuLandmark", HEX.saffron),
    user: await icon("LuUser", HEX.muted, 256, 1.4), alert: await icon("LuTriangleAlert", HEX.ember),
    globe: await icon("LuGlobe", HEX.turqLt), shield: await icon("LuShieldCheck", HEX.saffron),
  };

  // ================= 1. MUQOVA =================
  pres.addSection({ title: "Muqova" });
  {
    const s = pres.addSlide({ masterName: "MP Muqova", sectionTitle: "Muqova" });
    s.background = { path: "img/bg1.jpg" };
    s.addImage({ path: "img/logo.png", x: 0.75, y: 0.72, w: 0.62, h: 0.62, objectName: "Logo" });
    txt(s, "Market Pulse", 1.5, 0.77, 4, 0.52, { font: HEAD, size: 24, valign: "middle", name: "Nom" });
    pill(s, "3-TREK · AI FOR MARKET MONITORING", 0.75, 1.68, 4.55, 0.4, {
      fill: HEX.glow, transparency: 84, line: HEX.glow, lineTransparency: 55, color: HEX.turqLt, size: 11, bold: true, charSpacing: 2, name: "Xakaton",
    });
    s.addText(
      [
        { text: "Kartel birjada", options: { breakLine: true } },
        { text: "iz qoldiradi.", options: { breakLine: true } },
        { text: "Market Pulse ", options: { color: HEX.turqLt } },
        { text: "uni", options: { breakLine: true } },
        { text: "erta köradi.", options: { color: HEX.saffron } },
      ],
      { placeholder: "title", lineSpacingMultiple: 0.95 }
    );
    txt(s, "Signal, modda va dalil — bir ekranda", 0.75, 5.2, 6.2, 0.45, { size: 17, color: HEX.muted, name: "Qisqa tavsif" });
    pill(s, "New-Era jamoasi", 0.75, 6.42, 2.05, 0.4, { size: 12, bold: true, name: "Jamoa" });
    // product hero card
    s.addImage({ path: "img/hero-card.png", x: 7.25, y: 1.0, w: 5.35, h: 5.42, objectName: "Mahsulot: kuzatuv kartasi", shadow: glowShadow(HEX.cobaltHi, 0.55, 40) });
    glass(s, 6.55, 5.85, 3.55, 0.62, { r: 0.31, fill: HEX.night, transparency: 15, line: HEX.saffron, lineTransparency: 55, shadow: softShadow(), name: "Jonli fon" });
    dot(s, 6.78, 6.07, 0.18, HEX.saffron, { shadow: glowShadow(HEX.saffron, 0.8, 10), name: "Jonli nuqta" });
    txt(s, [
      { text: "240+ ", options: { bold: true, color: HEX.white } },
      { text: "bozor · ", options: { color: HEX.muted } },
      { text: "300+ ", options: { bold: true, color: HEX.white } },
      { text: "sotuvçi", options: { color: HEX.muted } },
    ], 7.08, 5.85, 2.95, 0.62, { size: 14, valign: "middle", name: "Jonli raqamlar" });
    s.addNotes(notesFor(1, "Raqamlar: 240+ bozor va 300+ sotuvçi — radar yiğgan haqiqiy UZEX maʼlumoti (2026-12-03 12:05 holatiga 245 bozor, 322 sotuvçi; sintetik 'Namuna' sotuvçilar sanalmagan). Son har yiğişda ösadi. Kartadagi grafik — namuna."));
  }

  // ================= 2. MUAMMO: PROPAN =================
  pres.addSection({ title: "Muammo" });
  {
    const s = pres.addSlide({ masterName: "MP Sarlavha", sectionTitle: "Muammo" });
    s.background = { path: "img/bg2.jpg" };
    header(s, "MUAMMO", "Propan narxi bir yilda 45% oşdi", HEX.ember);
    glass(s, 0.65, 1.95, 7.35, 4.25, { name: "Grafik kartasi" });
    txt(s, "Propan, birja narxi", 0.98, 2.2, 4.5, 0.35, { size: 15, bold: true, name: "Grafik sarlavhasi" });
    txt(s, "ming söm / tonna", 0.98, 2.53, 4.5, 0.3, { size: 12, color: HEX.muted, name: "Grafik birligi" });
    s.addImage({ data: I.alert, x: 7.3, y: 2.2, w: 0.4, h: 0.4, objectName: "Ogohlantiriş belgisi" });
    s.addChart(pres.charts.LINE, [{
      name: "Propan, ming söm/t",
      labels: ["Dek 2024", "Dek 2025", "6-yanvar", "8-yanvar", "13-yanvar"],
      values: [6400, 8080, 8700, 9270, 7800],
    }], {
      x: 0.85, y: 2.9, w: 6.95, h: 3.15, objectName: "Propan narxi grafigi",
      chartColors: [HEX.ember], lineSize: 3.5, lineDataSymbol: "circle", lineDataSymbolSize: 11,
      lineDataSymbolLineColor: HEX.white, lineDataSymbolLineSize: 1.5,
      showValue: true, dataLabelPosition: "t", dataLabelColor: HEX.white, dataLabelFontSize: 14, dataLabelFontBold: true,
      dataLabelFontFace: "+mj-lt", dataLabelFormatCode: '0" "000',
      catAxisLabelColor: HEX.muted, catAxisLabelFontSize: 12, catAxisLabelFontFace: "+mn-lt", catAxisLineShow: false,
      valAxisHidden: true, valAxisMinVal: 5000, valAxisMaxVal: 10400, valGridLine: { style: "none" }, catGridLine: { style: "none" },
      showLegend: false, showTitle: false,
    });
    // stat cards
    const cards = [
      ["−23%", "birjaga çiqqan hajm", HEX.ember],
      ["12", "kompaniya kelişuvda", HEX.white],
      ["28,9 mlrd söm", "jarima", HEX.saffron],
    ];
    cards.forEach(([n, l, c], i) => {
      const y = 1.95 + i * 1.485;
      glass(s, 8.3, y, 4.38, 1.28, { name: `Raqam ${i + 1} kartasi` });
      txt(s, n, 8.58, y + 0.13, 4.0, 0.68, { font: NUM, size: 36, color: c, valign: "middle", name: `Raqam ${i + 1}` });
      txt(s, l, 8.58, y + 0.8, 4.0, 0.36, { size: 14, color: HEX.muted, name: `Raqam ${i + 1} izohi` });
    });
    glass(s, 0.65, 6.4, 12.03, 0.5, { r: 0.25, fill: HEX.saffron, transparency: 88, line: HEX.saffron, lineTransparency: 60, name: "Xulosa fon" });
    txt(s, [
      { text: "Buzilişdan qarorgaça — ", options: { color: HEX.white } },
      { text: "4 oydan ortiq", options: { color: HEX.saffron, bold: true } },
    ], 0.65, 6.4, 12.03, 0.5, { size: 16, align: "center", valign: "middle", name: "Xulosa" });
    s.addNotes(notesFor(2, "Halol izoh: Qömita yanvardayoq izoh bergan. Biz 'oldin topardik' demaymiz; signal va dalil birinçi kunlardayoq tayyor bölişini taklif qilamiz. Buziliş davri: 2025-yil noyabr – 2026-yil yanvar; qaror 2026-yil 30-martda.", "Manbalar: daryo.uz 2026-01-08 (27.12.2024 6,4 mln → 30.12.2025 8,08 mln, +27,56%; 6-yanvar 8,7 mln; 8-yanvar 9,27 mln+); 6,4 → 9,27 = +44,8%, daryo.uz 2026-02-04 ham '45%' deydi. Ehtiyot: daryo '1 oyga yetmay +28%' ham yozgan, lekin 8,08 → 9,27 = +14,7%, şuning uçun bu son işlatilmadi; kun.uz 2026-01-08 (2 375 → 1 832 t); kun.uz 2026-01-13 (9,3 → 7,8 mln, −18%); kun.uz 2026-03-30 va anhor.uz (31 / 12 kompaniya, 28,9 mlrd söm jarima, 34,1 mlrd undiriş)."));
  }

  // ================= 3. MUAMMO KÖLAMI =================
  {
    const s = pres.addSlide({ masterName: "MP Sarlavha", sectionTitle: "Muammo" });
    s.background = { path: "img/bg3.jpg" };
    header(s, "MUAMMO KÖLAMI", "Inspektor közi yetmaydigan kölam");
    glass(s, 0.65, 1.95, 6.15, 4.95, { name: "Waffle kartasi" });
    const d = 0.3, g = 0.1, x0 = 0.98, y0 = 2.3;
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 10; c++) {
        const idx = (9 - r) * 10 + c; // fill from the bottom row
        const lit = idx < 13;
        dot(s, x0 + c * (d + g), y0 + r * (d + g), d, lit ? HEX.saffron : HEX.white, {
          transparency: lit ? 0 : 86, shadow: lit ? glowShadow(HEX.saffron, 0.55, 8) : undefined,
        });
      }
    }
    txt(s, "~13%", 5.05, 2.3, 1.7, 0.8, { font: NUM, size: 44, color: HEX.saffron, name: "13 foiz" });
    txt(s, "kartel yiliga uşlanadi", 5.05, 3.1, 1.6, 0.9, { size: 14, color: HEX.white, lsm: 1.05, name: "13 foiz izohi" });
    txt(s, "87%", 5.05, 5.25, 1.6, 0.55, { font: NUM, size: 28, color: HEX.muted, name: "87 foiz" });
    txt(s, "körinmay qoladi", 5.05, 5.8, 1.6, 0.6, { size: 13, color: HEX.muted, name: "87 foiz izohi" });
    const rows = [
      ["1,7 mln+", "bitim, 9 oyda", HEX.turqLt],
      ["165", "qoidabuziliş, 2024", HEX.ember],
      ["23%", "ortiqça narx", HEX.saffron],
    ];
    rows.forEach(([n, l, c], i) => {
      const y = 1.95 + i * 1.7;
      glass(s, 7.1, y, 5.58, 1.5, { name: `Kölam ${i + 1} kartasi` });
      txt(s, n, 7.4, y, 2.7, 1.5, { font: NUM, size: 42, color: c, valign: "middle", name: `Kölam ${i + 1}` });
      txt(s, l, 10.15, y, 2.4, 1.5, { size: 16, color: HEX.muted, valign: "middle", name: `Kölam ${i + 1} izohi` });
    });
    s.addNotes(notesFor(3, "Manbalar: uza.uz (UZEX, 2026-yil yanvar–sentyabr: 1,7 mln+ bitim); kun.uz, spot.uz, kursiv.media 2025-03-25 (2024-yil: 165 holat, 156 subyekt, 94 tasiga jarima, 77,7 mlrd söm qaytariladi); Combe, Monnier, Legal (2008), 'Cartels: the probability of getting caught in the European Union' (yillik ehtimol 12,9–13,3%, faqat oxiri uşlangan kartellar asosida); Connor (2014), 'Price-fixing overcharges' (uzoq muddatli ortiqça narx medianasi 23%)."));
  }

  // ================= 4. YEÇIM =================
  pres.addSection({ title: "Yeçim" });
  {
    const s = pres.addSlide({ masterName: "MP Sarlavha", sectionTitle: "Yeçim" });
    s.background = { path: "img/bg4.jpg" };
    header(s, "YEÇIM", "Birjadan inspektor stoligaça — avtomatik");
    const steps = [
      [I.radar, "Kuzatadi", "UZEX, 5 daqiqada"],
      [I.dollar, "Tozalaydi", "dollar taʼsiri"],
      [I.scan, "Aniqlaydi", "5 ekran + Imhof"],
      [I.scale, "Modda tanlaydi", "faktlardan"],
      [I.file, "Dalil beradi", "DOCX xulosa"],
    ];
    const D = 1.3, cy = 2.45, xs = [0.95, 3.5, 6.02, 8.55, 11.08];
    s.addShape(pres.shapes.LINE, { x: xs[0] + D / 2, y: cy + D / 2, w: xs[4] - xs[0], h: 0, line: { color: HEX.glow, width: 2, transparency: 35, dashType: "dash" }, objectName: "Oqim çizigi" });
    steps.forEach(([ic, t, sub], i) => {
      const x = xs[i];
      dot(s, x, cy, D, HEX.night, { line: HEX.glow, lineWidth: 2, lineTransparency: 10, shadow: glowShadow(HEX.glow, 0.6, 26), name: `Qadam ${i + 1} doira` });
      s.addImage({ data: ic, x: x + 0.32, y: cy + 0.32, w: 0.66, h: 0.66, objectName: `Qadam ${i + 1} belgisi` });
      dot(s, x + D - 0.3, cy - 0.06, 0.4, HEX.saffron, { name: `Qadam ${i + 1} raqam fon` });
      txt(s, String(i + 1), x + D - 0.3, cy - 0.06, 0.4, 0.4, { font: NUM, size: 14, color: HEX.night, align: "center", valign: "middle", name: `Qadam ${i + 1} raqam` });
      txt(s, t, x + D / 2 - 1.15, cy + D + 0.3, 2.3, 0.45, { size: 20, bold: true, align: "center", name: `Qadam ${i + 1}` });
      txt(s, sub, x + D / 2 - 1.15, cy + D + 0.8, 2.3, 0.4, { size: 14, color: HEX.muted, align: "center", name: `Qadam ${i + 1} izohi` });
    });
    glass(s, 0.65, 5.75, 12.03, 0.72, { r: 0.36, fill: HEX.saffron, transparency: 88, line: HEX.saffron, lineTransparency: 55, name: "Asosiy tamoyil fon" });
    txt(s, [
      { text: "Tizim taklif qiladi — ", options: { color: HEX.white } },
      { text: "qarorni inspektor qiladi", options: { color: HEX.saffron, bold: true } },
    ], 0.65, 5.75, 12.03, 0.72, { size: 20, align: "center", valign: "middle", name: "Asosiy tamoyil" });
    s.addNotes(notesFor(4, "Qöşimça: modda faktlardan tanlanadi — ikki va undan ortiq sotuvçi: 19 va 29-moddalar; 40 foizlik uluş: 13 va 18-moddalar; bir şaxslar guruhi: 10-modda. Narx yetakçiligi — alohida belgi, isbot emas. Maʼlumot UZEX oçiq sahifalaridan, robots.txt ruxsat bergan doirada. Yadro LLMʼsiz işlaydi."));
  }

  // ================= 5. MAHSULOT =================
  {
    const s = pres.addSlide({ masterName: "MP Sarlavha", sectionTitle: "Yeçim" });
    s.background = { path: "img/bg5.jpg" };
    header(s, "MAHSULOT", "Inspektorning uç quroli");
    // big: the Tergov board in full-screen mode
    s.addImage({ path: "img/shot-board.png", x: 0.65, y: 1.85, w: 7.95, h: 4.472, objectName: "Ekran: Tergov stoli, töliq ekran", shadow: glowShadow(HEX.glow, 0.55, 36) });
    const cap = (n, t, sub, x, y, w, name) => {
      dot(s, x, y + 0.03, 0.36, HEX.saffron, { name: name + " raqam fon" });
      txt(s, String(n), x, y + 0.03, 0.36, 0.36, { font: NUM, size: 13, color: HEX.night, align: "center", valign: "middle", name: name + " raqam" });
      txt(s, [
        { text: t + "  ", options: { bold: true, color: HEX.white } },
        { text: sub, options: { color: HEX.muted } },
      ], x + 0.5, y, w - 0.5, 0.42, { size: 14, valign: "middle", name });
    };
    cap(1, "Tergov stoli", "qizil iplar va DOCX xulosa", 0.65, 6.45, 7.95, "Izoh 1");
    s.addImage({ path: "img/shot-alert.png", x: 8.98, y: 1.85, w: 3.7, h: 1.941, objectName: "Ekran: Kuzatuv signali", shadow: glowShadow(HEX.cobaltHi, 0.45, 28) });
    cap(2, "Kuzatuv", "signalda töxtaydi", 8.98, 3.9, 3.7, "Izoh 2");
    s.addImage({ path: "img/shot-wall.png", x: 8.98, y: 4.45, w: 3.7, h: 1.99, objectName: "Ekran: Kuzatuv devori", shadow: glowShadow(HEX.cobaltHi, 0.45, 28) });
    cap(3, "Devor", "barça bozorlar", 8.98, 6.5, 3.7, "Izoh 3");
    pill(s, "Ekranlarda sintetik demo maʼlumot", 8.98, 1.08, 3.7, 0.36, { size: 11, color: HEX.saffron, fill: HEX.saffron, transparency: 90, line: HEX.saffron, lineTransparency: 60, name: "Sintetik belgisi" });
    s.addNotes(notesFor(5, "Qöşimça: Kuzatuv kartasida — 6 sotuvçi narxni bir kunda 3,5% kötardi, sinovdagi aniqlik 90%, 19 va 29-moddalar, taxminiy zarar 75 mln söm. Ekranlardagi kompaniyalar sintetik ('Namuna ...'): real kompaniyani kartel deb atamaymiz."));
  }

  // ================= 6. ISBOT VA XORIJIY TAJRIBA =================
  pres.addSection({ title: "Isbot" });
  {
    const s = pres.addSlide({ masterName: "MP Sarlavha", sectionTitle: "Isbot" });
    s.background = { path: "img/bg6.jpg" };
    header(s, "ISBOT", "Dunyo usuli, özbek qonuniga moslangan");
    txt(s, "SINOV", 0.65, 1.92, 2, 0.32, { size: 12, bold: true, color: HEX.turqLt, charSpacing: 4, valign: "middle", name: "Sinov sarlavhasi" });
    pill(s, "30 sintetik bozor dunyosi", 1.55, 1.9, 2.75, 0.36, { size: 11, color: HEX.saffron, fill: HEX.saffron, transparency: 90, line: HEX.saffron, lineTransparency: 60, name: "Sintetik sinov belgisi" });
    const stats = [
      ["180/180", "ekilgan kelişuv topildi", HEX.turqLt],
      ["0", "begunoh hodisada signal", HEX.white],
      ["4,5 kun", "aniqlaş vaqti", HEX.saffron],
      ["180/180", "töğri qonun moddasi", HEX.cobaltLt],
    ];
    stats.forEach(([n, l, c], i) => {
      const x = 0.65 + (i % 2) * 3.05, y = 2.5 + Math.floor(i / 2) * 2.1;
      glass(s, x, y, 2.85, 1.9, { name: `Sinov ${i + 1} kartasi` });
      txt(s, n, x + 0.25, y + 0.2, 2.45, 0.9, { font: NUM, size: 40, color: c, valign: "middle", name: `Sinov ${i + 1}` });
      txt(s, l, x + 0.25, y + 1.12, 2.45, 0.6, { size: 14, color: HEX.muted, lsm: 1.0, name: `Sinov ${i + 1} izohi` });
    });
    txt(s, "XORIJIY TAJRIBA", 7.15, 1.92, 4, 0.32, { size: 12, bold: true, color: HEX.turqLt, charSpacing: 4, valign: "middle", name: "Tajriba sarlavhasi" });
    s.addImage({ data: I.globe, x: 12.3, y: 1.9, w: 0.36, h: 0.36, objectName: "Dunyo belgisi" });
    const world = [
      ["2006", "Koreya", "BRIAS", "tenderlar", false],
      ["2013", "Braziliya", "Cérebro", "tenderlar", false],
      ["2018", "Rossiya", "Big Digital Cat", "tenderlar", false],
      ["2026", "Özbekiston", "Market Pulse", "tovar birjasi", true],
    ];
    world.forEach(([yr, who, tool, tag, ours], i) => {
      const y = 2.5 + i * 1.05;
      glass(s, 7.15, y, 5.53, 0.9, ours
        ? { fill: HEX.glow, transparency: 80, line: HEX.glow, lineTransparency: 25, shadow: glowShadow(HEX.glow, 0.5, 24), name: `Tajriba ${i + 1} kartasi` }
        : { name: `Tajriba ${i + 1} kartasi` });
      txt(s, yr, 7.4, y, 0.9, 0.9, { font: NUM, size: 20, color: ours ? HEX.saffron : HEX.muted, valign: "middle", name: `Tajriba ${i + 1} yili` });
      txt(s, [
        { text: tool + "  ", options: { bold: true, color: HEX.white } },
        { text: who, options: { color: ours ? HEX.white : HEX.muted } },
      ], 8.35, y, 2.65, 0.9, { size: 15, valign: "middle", name: `Tajriba ${i + 1} vositasi` });
      pill(s, tag, 11.05, y + 0.25, 1.45, 0.4, { size: 11, align: "center", padL: 0.08, color: ours ? HEX.night : HEX.muted, fill: ours ? HEX.saffron : HEX.white, transparency: ours ? 0 : 90, bold: ours, name: `Tajriba ${i + 1} yönaliş` });
    });
    s.addNotes(notesFor(6, "Halol: sinov dunyosini özimiz yasaganmiz — bu qoidalar işlayotganini körsatadi, real bozordagi aniqlikni emas. Real aniqlikni pilotda Qömita tasdiqlagan işlarda ölçaymiz. 4,5 kun — mediana. OECD 2022-yilda bunday vositalarni 'data screening' deb umumlaştirgan.", "Manbalar: docs/radar-benchmark.md (2026-12-03); OECD (2022) Data screening tools for competition investigations; Imhof (2017), Huber va Imhof (2019)."));
  }

  // ================= 6b. RAQOBATÇILAR =================
  pres.addSection({ title: "Raqobatçilar" });
  {
    const s = pres.addSlide({ masterName: "MP Sarlavha", sectionTitle: "Raqobatçilar" });
    s.background = { path: "img/bg6.jpg" };
    header(s, "RAQOBATÇILAR", "Ular grafni beradi — Market Pulse signalni özi topadi");
    const cols = ["Birja maʼlumoti avtomatik", "Kartel skriningi", "ÖzR qonuni, özbek tili", "Boğliqlik grafi"];
    const rows = [
      ["Maltego", "OSINT va boğliqlik grafi", [0, 0, 0, 1]],
      ["i2 Analyst's Notebook", "Tergovçi uçun boğliqlik tahlili", [0, 0, 0, 1]],
      ["Palantir Gotham", "Davlat tergov platformasi", [2, 0, 0, 1]],
      ["EIU", "Mamlakat va soha tahlili, prognoz", [0, 0, 0, 0]],
      ["Market Pulse", "UZEX radar: signal → graf → DOCX", [1, 1, 1, 1]],
    ];
    const X = 0.65, NW = 2.55, DW = 3.35, CW = 1.53, Y0 = 1.72, HH = 0.55, RH = 0.6;
    const cx = (j) => X + NW + DW + j * CW;
    cols.forEach((c, j) => txt(s, c, cx(j), Y0, CW - 0.08, HH, { size: 12, bold: true, color: HEX.muted, align: "center", valign: "middle", name: `Mezon ${j + 1}` }));
    rows.forEach(([n, d, v], i) => {
      const y = Y0 + HH + 0.08 + i * (RH + 0.08);
      const me = i === rows.length - 1;
      glass(s, X, y, NW + DW + 4 * CW, RH, me
        ? { fill: HEX.glow, transparency: 82, line: HEX.glow, lineTransparency: 30, shadow: glowShadow(HEX.glow, 0.45, 22), name: `Qator ${i + 1}` }
        : { name: `Qator ${i + 1}` });
      txt(s, n, X + 0.2, y, NW - 0.25, RH, { size: me ? 17 : 15, bold: true, color: me ? HEX.saffron : HEX.white, valign: "middle", name: `Raqobatçi ${i + 1}` });
      txt(s, d, X + NW, y, DW - 0.1, RH, { size: 13, color: me ? HEX.white : HEX.muted, valign: "middle", name: `Raqobatçi ${i + 1} izohi` });
      v.forEach((k, j) => txt(s, k === 1 ? "✓" : k === 2 ? "qisman" : "—", cx(j), y, CW - 0.08, RH, {
        font: k === 2 ? undefined : NUM, size: k === 2 ? 12 : 22, bold: true, align: "center", valign: "middle",
        color: k === 1 ? HEX.turqLt : k === 2 ? HEX.saffron : HEX.faint, name: `Baho ${i + 1}.${j + 1}`,
      }));
    });
    glass(s, X, 6.0, NW + DW + 4 * CW, 0.62, { fill: HEX.saffron, transparency: 90, line: HEX.saffron, lineTransparency: 55, name: "Xulosa kartasi" });
    txt(s, [
      { text: "Farq: ", options: { bold: true, color: HEX.saffron } },
      { text: "ularda maʼlumotni tergovçi özi yiğadi va qidiradi. Market Pulse birjani özi kuzatadi, signalni modda bilan beradi.", options: { color: HEX.white } },
    ], X + 0.2, 6.0, NW + DW + 4 * CW - 0.4, 0.62, { size: 14, valign: "middle", name: "Xulosa" });
    s.addNotes("Nutq: Bozorda tergov uçun kuçli vositalar bor. Maltego va i2 Analyst's Notebook — boğliqlik grafini çizadi, lekin maʼlumotni tergovçi özi topib, özi kiritadi. Palantir Gotham katta davlat platformasi, ammo uni har bir manbaga alohida ulaş kerak va u kartel belgilarini özi qidirmaydi. EIU mamlakat va soha bö'yiça tahlil va prognoz beradi, birjadagi bitimlarni kuzatmaydi. Market Pulse esa birjani har 5 daqiqada özi kuzatadi, kartel belgisini topadi, «Raqobat töğrisida»gi Qonun moddasini körsatadi va grafni özi quradi.\n\nHalol izoh: taqqoslaş mahsulotlarning umumiy, oçiq taʼriflangan imkoniyatlari bö'yiça; Palantir — 'qisman', çunki birja maʼlumotini integratsiya orqali ulaş mumkin. Narxlar ataylab yozilmagan. Bu vositalar raqib emas, to'ldiruvçi ham böla oladi: Market Pulse grafini eksport qilib, i2 yoki Maltego'da davom ettiriş mumkin.\n\nManbalar: maltego.com; i2group.com (Analyst's Notebook); palantir.com/platforms/gotham; eiu.com.");
  }

  // ================= 7. BIZNES MODEL VA REJA =================
  pres.addSection({ title: "Biznes" });
  {
    const s = pres.addSlide({ masterName: "MP Sarlavha", sectionTitle: "Biznes" });
    s.background = { path: "img/bg7.jpg" };
    header(s, "BIZNES MODEL VA REJA", "Mijoz — Qömita. Pilot — 3 oyda");
    glass(s, 0.65, 1.95, 4.95, 4.35, { name: "Model kartasi" });
    s.addImage({ data: I.landmark, x: 0.95, y: 2.22, w: 0.5, h: 0.5, objectName: "B2G belgisi" });
    txt(s, "B2G: töloyçi — Qömita", 1.6, 2.2, 3.85, 0.5, { size: 18, bold: true, valign: "middle", name: "Model" });
    const money = [
      ["300–400 mln söm", "3 oylik pilot", HEX.saffron],
      ["150–250 mln söm", "yiliga qöllab-quvvatlaş", HEX.white],
      ["< 50 $ / oy", "LLM xarajati", HEX.turqLt],
    ];
    money.forEach(([n, l, c], i) => {
      const y = 3.0 + i * 0.92;
      txt(s, n, 0.95, y, 4.4, 0.5, { font: NUM, size: 26, color: c, valign: "middle", name: `Narx ${i + 1}` });
      txt(s, l, 0.95, y + 0.5, 4.4, 0.32, { size: 13, color: HEX.muted, name: `Narx ${i + 1} izohi` });
    });
    txt(s, "taxminiy hisob", 0.95, 5.8, 4.4, 0.3, { size: 11, color: HEX.faint, name: "Taxmin izohi" });
    // roadmap
    const steps = [
      ["0–3 oy", "Pilot", "1 inspektor jamoasi"],
      ["3–6 oy", "Fair Tech", "API va SSO"],
      ["6–12 oy", "Kengaytiriş", "çakana narx"],
      ["2–3 yil", "Eksport", "qöşni davlatlar"],
    ];
    const X0 = 5.95, CW = 1.56, GAP = 0.2, LY = 2.25;
    s.addShape(pres.shapes.LINE, { x: X0 + CW / 2, y: LY, w: 3 * (CW + GAP), h: 0, line: { color: HEX.glow, width: 2, transparency: 30 }, objectName: "Reja çizigi" });
    steps.forEach(([p, t, sub], i) => {
      const x = X0 + i * (CW + GAP);
      const first = i === 0;
      dot(s, x + CW / 2 - 0.14, LY - 0.14, 0.28, first ? HEX.saffron : HEX.night, { line: first ? HEX.saffron : HEX.glow, lineWidth: 2, shadow: first ? glowShadow(HEX.saffron, 0.7, 16) : undefined, name: `Bosqiç ${i + 1} nuqta` });
      glass(s, x, 2.65, CW, 2.25, first
        ? { fill: HEX.saffron, transparency: 88, line: HEX.saffron, lineTransparency: 45, name: `Bosqiç ${i + 1} kartasi` }
        : { name: `Bosqiç ${i + 1} kartasi` });
      txt(s, p, x + 0.18, 2.85, CW - 0.3, 0.4, { font: NUM, size: 17, color: first ? HEX.saffron : HEX.turqLt, name: `Bosqiç ${i + 1} muddat` });
      txt(s, t, x + 0.18, 3.3, CW - 0.3, 0.45, { size: 16, bold: true, name: `Bosqiç ${i + 1}` });
      txt(s, sub, x + 0.18, 3.85, CW - 0.3, 0.9, { size: 13, color: HEX.muted, lsm: 1.05, name: `Bosqiç ${i + 1} izohi` });
    });
    glass(s, 5.95, 5.35, 6.73, 0.95, { fill: HEX.white, transparency: 92, name: "Huquqiy asos kartasi" });
    s.addImage({ data: I.shield, x: 6.17, y: 5.58, w: 0.48, h: 0.48, objectName: "Huquqiy asos belgisi" });
    txt(s, [
      { text: "32-modda: ", options: { bold: true, color: HEX.saffron } },
      { text: "birja bazasiga bepul ulaniş", options: { color: HEX.white } },
    ], 6.85, 5.35, 5.7, 0.95, { size: 16, valign: "middle", name: "Huquqiy asos" });
    s.addNotes(notesFor(7, "Xarajat — taxminiy hisob: 4 kişi × 3 oy, örta bozor maoşi ~1 750 $, 30% ustama; MB kursi 12 021,82 söm. LLM faqat tuşuntiriş yozadi — oyiga 50 $ dan kam; kalitsiz ham şablon rejimida işlaydi. Reja: 0–3 oy pilot; 3–6 oy Fair Tech bilan REST API, SSO, audit; 6–12 oy çakana narx, reyestr, Telegram; 2–3 yil qöşni davlatlar.", "Manbalar: docs/tashkiliy-biznes-savollar.html (Xarajat bölimi, hammasi taxmin); lex.uz ÖRQ-850, 7, 9, 31, 32-moddalar; docs/roadmap.md."));
  }

  // ================= 8. JAMOA VA RAHMAT =================
  pres.addSection({ title: "Jamoa" });
  {
    const s = pres.addSlide({ masterName: "MP Sarlavha", sectionTitle: "Jamoa" });
    s.background = { path: "img/bg8.jpg" };
    header(s, "JAMOA", "New-Era jamoasi");
    const team = [
      ["[Ism Familiya]", "Data va AI"],
      ["[Ism Familiya]", "Backend"],
      ["[Ism Familiya]", "Frontend"],
      ["[Ism Familiya]", "Huquq va pitch"],
    ];
    const D = 1.35;
    team.forEach(([n, r], i) => {
      const cx = 1.35 + i * 1.78;
      dot(s, cx - D / 2, 2.0, D, HEX.night2, { line: HEX.glow, lineWidth: 2.5, shadow: glowShadow(HEX.glow, 0.5, 20), name: `Aʼzo ${i + 1} foto` });
      s.addImage({ data: I.user, x: cx - 0.3, y: 2.0 + D / 2 - 0.3, w: 0.6, h: 0.6, objectName: `Aʼzo ${i + 1} belgisi` });
      txt(s, n, cx - 0.85, 3.5, 1.7, 0.35, { size: 13, bold: true, align: "center", name: `Aʼzo ${i + 1} ismi` });
      txt(s, r, cx - 0.85, 3.85, 1.7, 0.32, { size: 12, color: HEX.turqLt, align: "center", name: `Aʼzo ${i + 1} roli` });
    });
    txt(s, "BIZGA KERAK", 0.65, 4.62, 4, 0.32, { size: 12, bold: true, color: HEX.saffron, charSpacing: 4, valign: "middle", name: "Sörov sarlavhasi" });
    const asks = [
      ["Pilot", "3 oy"],
      ["Birja bazasi", "32-modda"],
      ["Reyestr", "10-modda"],
    ];
    const aw = [1.75, 2.75, 2.0];
    let ax = 0.65;
    asks.forEach(([a, b], i) => {
      glass(s, ax, 5.1, aw[i], 0.56, { r: 0.28, name: `Sörov ${i + 1} fon` });
      txt(s, [
        { text: a + "  ", options: { bold: true, color: HEX.saffron } },
        { text: b, options: { color: HEX.white } },
      ], ax, 5.1, aw[i], 0.56, { size: 14, align: "center", valign: "middle", name: `Sörov ${i + 1}` });
      ax += aw[i] + 0.12;
    });
    // closing
    s.addImage({ path: "img/logo.png", x: 8.55, y: 2.0, w: 1.1, h: 1.1, objectName: "Logo katta", shadow: glowShadow(HEX.cobaltHi, 0.7, 30) });
    txt(s, "Rahmat!", 8.45, 3.3, 4.3, 1.2, { font: HEAD, size: 66, color: HEX.saffron, valign: "middle", name: "Rahmat" });
    pill(s, "Savollaringizga tayyormiz", 8.5, 4.75, 3.1, 0.48, { size: 13, bold: true, color: HEX.night, fill: HEX.white, transparency: 0, line: HEX.white, lineTransparency: 0, name: "Savollar" });
    s.addNotes(notesFor(8, "Eslatma: aʼzolar ismi va rasmini [Ism Familiya] örniga qöying (doirani tanlang → Format Shape → Fill → Picture)."));
  }

  await pres.writeFile({ fileName: OUT });
  await applyTheme(OUT, THEME);
  console.log("written", OUT);
})().catch((e) => { console.error(e); process.exit(1); });
