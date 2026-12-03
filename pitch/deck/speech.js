// Market Pulse: the 3-minute pitch speech as an editable Word file.
// Text comes from speech-text.js (shared with the deck's speaker notes).
const fs = require("fs");
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, ShadingType,
  BorderStyle, AlignmentType, LevelFormat, Footer, PageNumber, TabStopType,
} = require("docx");
const SPEECH = require("./speech-text.js");

const OUT = process.argv[2] || "Market-Pulse-nutq.docx";
const HEAD = "Bahnschrift SemiBold";
const BODY = "Segoe UI";
const C = { night: "0A1430", cobalt: "1F3F8F", turq: "0B7F7A", saffron: "B7791F", ember: "B8302B", muted: "5B6785", rule: "C9D2E6", tint: "EEF2FA" };

// A4, 2 cm margins: content width 11906 - 2 * 1134 = 9638 DXA
const CONTENT = 9638;

// "**bold**" = stress, "[pauza]" = short stop
function runs(text, size = 28) {
  return text.split(/(\*\*[^*]+\*\*|\[pauza\])/).filter(Boolean).map((part) => {
    if (part === "[pauza]") return new TextRun({ text: "[pauza]", font: BODY, size: size - 6, color: C.ember, bold: true });
    if (part.startsWith("**")) return new TextRun({ text: part.slice(2, -2), font: BODY, size, bold: true, color: C.night });
    return new TextRun({ text: part, font: BODY, size, color: "1C2333" });
  });
}

const words = SPEECH.reduce((n, s) => n + s.paras.join(" ").replace(/\*\*|\[pauza\]/g, "").split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length, 0);

const children = [];
children.push(new Paragraph({ children: [new TextRun({ text: "Market Pulse", font: HEAD, size: 52, color: C.night })], spacing: { after: 60 } }));
children.push(new Paragraph({ children: [new TextRun({ text: "3 daqiqalik pitch nutqi", font: HEAD, size: 30, color: C.turq })], spacing: { after: 80 } }));
children.push(new Paragraph({
  children: [new TextRun({ text: `New-Era jamoasi · 8 slayd · ${words} söz · ~3:00`, font: BODY, size: 20, color: C.muted })],
  spacing: { after: 240 },
  border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: C.rule, space: 8 } },
}));

// how to read
const tips = [
  "**Qalin** söz — urğu bering.",
  "[pauza] — bir soniya töxtang, hakamlarga qarang.",
  "Raqamlarni sekin ayting: ular slaydda ham turibdi.",
  "Vaqtni tekşiring: 1:30 da 5-slaydda bölişingiz kerak.",
];
children.push(new Paragraph({ children: [new TextRun({ text: "QANDAY ÖQIŞ", font: HEAD, size: 20, color: C.cobalt, characterSpacing: 40 })], spacing: { after: 80 } }));
tips.forEach((t) => children.push(new Paragraph({ numbering: { reference: "dots", level: 0 }, children: runs(t, 22), spacing: { after: 40 } })));

// the speech, slide by slide
SPEECH.forEach((s) => {
  children.push(new Paragraph({
    keepNext: true,
    spacing: { before: 360, after: 120 },
    tabStops: [{ type: TabStopType.RIGHT, position: CONTENT }],
    border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: C.rule, space: 4 } },
    children: [
      new TextRun({ text: `${s.n}-slayd · ${s.title}`, font: HEAD, size: 26, color: C.cobalt }),
      new TextRun({ text: `\t${s.time}`, font: HEAD, size: 22, color: C.muted }),
    ],
  }));
  s.paras.forEach((p, i) => children.push(new Paragraph({
    keepNext: i < s.paras.length - 1,
    keepLines: true,
    spacing: { after: 140, line: 336 },
    children: runs(p),
  })));
});

// shorter version
children.push(new Paragraph({ pageBreakBefore: true, spacing: { after: 100 }, keepNext: true, children: [new TextRun({ text: "VAQT QISQARSA (~2:40)", font: HEAD, size: 20, color: C.cobalt, characterSpacing: 40 })] }));
[
  "2-slayd: «Şu orada ortiqça narxni xaridor tölab turdi» gapini tuşiring.",
  "5-slayd: Devor haqidagi gapni tuşiring.",
  "6-slayd: ikkinçi xatboşini («Bu usul dunyoda sinalgan…») tuşiring.",
].forEach((t) => children.push(new Paragraph({ numbering: { reference: "dots", level: 0 }, children: runs(t, 22), spacing: { after: 40 } })));

// where each number comes from, for questions
children.push(new Paragraph({ spacing: { before: 400, after: 120 }, keepNext: true, children: [new TextRun({ text: "RAQAMLAR QAYERDAN (SAVOLLAR UÇUN)", font: HEAD, size: 20, color: C.cobalt, characterSpacing: 40 })] }));
const rows = [
  ["6,4 → 9,27 mln söm/t, +45%", "daryo.uz, 2026-01-08 va 2026-02-04"],
  ["Birjaga çiqqan hajm −23% (2 375 → 1 832 t)", "kun.uz, 2026-01-08"],
  ["12 kompaniya kelişuvda, 28,9 mlrd söm jarima", "kun.uz, 2026-03-30; buziliş 2025-yil noyabr – 2026-yil yanvar"],
  ["1,7 mln+ bitim, 2026-yil 9 oyi", "uza.uz (UZEX maʼlumoti)"],
  ["165 qoidabuziliş, 2024-yil", "spot.uz, kun.uz, 2025-03-25"],
  ["Kartel uşlaniş ehtimoli ~13% / yil", "Combe, Monnier, Legal (2008), Yevropa Ittifoqi"],
  ["Kartel ortiqça narxi ~23% (mediana)", "Connor (2014), «Price-fixing overcharges»"],
  ["180/180 topildi, 0 soxta signal, 4,5 kun", "Özimizning sintetik sinovimiz (docs/radar-benchmark.md)"],
  ["300–400 mln va 150–250 mln söm", "Taxminiy hisob: 4 kişi × 3 oy + 30% ustama"],
  ["32-modda: bazaga bepul ulaniş", "«Raqobat töğrisida»gi qonun, lex.uz"],
];
const W = [4400, CONTENT - 4400];
const cellBorder = { style: BorderStyle.SINGLE, size: 4, color: C.rule };
const borders = { top: cellBorder, bottom: cellBorder, left: cellBorder, right: cellBorder };
const cell = (text, w, head, shade) => new TableCell({
  width: { size: w, type: WidthType.DXA },
  borders,
  shading: shade ? { type: ShadingType.CLEAR, fill: shade, color: "auto" } : undefined,
  margins: { top: 70, bottom: 70, left: 120, right: 120 },
  children: [new Paragraph({ children: [new TextRun({ text, font: head ? HEAD : BODY, size: 19, color: head ? C.cobalt : "1C2333" })] })],
});
children.push(new Table({
  width: { size: CONTENT, type: WidthType.DXA },
  columnWidths: W,
  rows: [
    new TableRow({ tableHeader: true, children: [cell("Raqam", W[0], true, C.tint), cell("Manba", W[1], true, C.tint)] }),
    ...rows.map(([a, b]) => new TableRow({ children: [cell(a, W[0]), cell(b, W[1])] })),
  ],
}));

const doc = new Document({
  creator: "New-Era jamoasi",
  title: "Market Pulse — 3 daqiqalik pitch nutqi",
  styles: { default: { document: { run: { font: BODY, size: 28 } } } },
  numbering: {
    config: [{
      reference: "dots",
      levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 360, hanging: 260 } } } }],
    }],
  },
  sections: [{
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } },
    footers: {
      default: new Footer({
        children: [new Paragraph({
          alignment: AlignmentType.RIGHT,
          children: [
            new TextRun({ text: "Market Pulse · pitch nutqi · ", font: BODY, size: 16, color: C.muted }),
            new TextRun({ children: [PageNumber.CURRENT], font: BODY, size: 16, color: C.muted }),
          ],
        })],
      }),
    },
    children,
  }],
});

Packer.toBuffer(doc).then((buf) => {
  fs.writeFileSync(OUT, buf);
  console.log("written", OUT, words, "words");
});
