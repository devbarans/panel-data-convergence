// Build the presentation deck (PowerPoint).
// Run from the repository root:  npm install && npm run slides
// Input : outputs/results.json, outputs/figures/*.png, data/processed/panel_pwt11.csv,
//         config/authors.json (optional, not tracked by git)
// Output: slides/panel_data_slides.pptx
//
// The slide and figure palettes use the same model colours. Line styles and
// markers also distinguish observed values and predictions.
// Slide text is Turkish because the talk is given in Turkish.

const pptxgen = require("pptxgenjs");
const JSZip = require("jszip");
const fs = require("fs");
const path = require("path");
const THEME = require("../config/visual_theme.json");

const ROOT = path.resolve(__dirname, "..");
const RESULT = JSON.parse(fs.readFileSync(path.join(ROOT, "outputs", "results.json"), "utf8"));
const S = RESULT.pwt11;
const K = RESULT.pwt5;
const FIGURE = (name) => path.join(ROOT, "outputs", "figures", name);
const OUTPUT = path.join(__dirname, "panel_data_slides.pptx");
const REPO_URL = "https://github.com/devbarans/panel-data-convergence";
const REPO_LABEL = "github.com/devbarans/panel-data-convergence";

// ---------------------------------------------------------------- cover details
// Personal details live in config/authors.json, which is not committed.
// See config/authors.example.json for the format.
function loadAuthors() {
  const file = path.join(ROOT, "config", "authors.json");
  if (!fs.existsSync(file)) return { course: "", authors: [] };
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  return { course: data.course || "", authors: (data.authors || []).map((a) => [a.name || "", a.student_id || ""]) };
}
const COVER = loadAuthors();

// ---------------------------------------------------------------- formatting helpers
const MINUS = "−";
const num = (x, d = 2) => {
  const s = Math.abs(x).toFixed(d).replace(".", ",");
  return (x < 0 && Number(Math.abs(x).toFixed(d)) !== 0 ? MINUS : "") + s;
};
const signed = (x, d = 2) => (Number(Math.abs(x).toFixed(d)) !== 0 && x > 0 ? "+" : "") + num(x, d);
const pValue = (p) => (p < 0.001 ? "< 0,001" : num(p, 3));
const thousands = (x) => Math.round(x).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const stars = (p) => (p < 0.01 ? "***" : p < 0.05 ? "**" : p < 0.1 ? "*" : "");

// ---------------------------------------------------------------- theme
const pptColor = (hex) => hex.slice(1);
const INK = pptColor(THEME.ink);
const DARK = pptColor(THEME.text);
const MID = pptColor(THEME.muted);
const SOFT = pptColor(THEME.line);
const CARD = pptColor(THEME.tint);
const ACCENT = pptColor(THEME.accent);
const WHITE = "FFFFFF";
const HEAD = "Cambria";
const BODY = "Calibri";

const ML = 0.6; // left margin (inches)
const CW = 12.133; // content width (inches)

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.33 x 7.5 in
pres.title = "Panel Veri Analizi: Büyüme ve Yakınsama, 1973–2023";
pres.subject = "Panel veri ekonometrisi";
pres.author = COVER.authors.map(([name]) => name).join(", ");
pres.company = "";

// ---------------------------------------------------------------- slide masters
pres.defineSlideMaster({
  title: "CONTENT",
  background: { color: WHITE },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: ML, y: 0.62, w: CW, h: 0.85, fontFace: HEAD, fontSize: 34, bold: true, color: INK, align: "left", valign: "middle", margin: 0 }, text: "" } },
    { text: { text: "Panel Veri Analizi · Büyüme ve Yakınsama, 1973–2023", options: { x: ML, y: 7.05, w: 8, h: 0.3, fontFace: BODY, fontSize: 11, color: MID, margin: 0 } } },
  ],
  slideNumber: { x: 12.13, y: 7.05, w: 0.6, h: 0.3, fontFace: BODY, fontSize: 11, color: MID, align: "right" },
});
pres.defineSlideMaster({ title: "COVER", background: { color: WHITE }, objects: [] });

// ---------------------------------------------------------------- drawing helpers
// Light inline markup: **bold** and _{subscript}; "\n" starts a new line.
function runs(str, o = {}) {
  const lines = str.split("\n");
  const out = [];
  lines.forEach((line, i) => {
    const r = parseRuns(line, o);
    if (i < lines.length - 1) r[r.length - 1].options.breakLine = true;
    out.push(...r);
  });
  return out;
}
function parseRuns(str, o = {}) {
  return str
    .split(/(\*\*[^*]+\*\*|_\{[^}]*\})/)
    .filter((t) => t !== "")
    .map((t) => {
      if (t.startsWith("**")) return { text: t.slice(2, -2), options: { ...o, bold: true } };
      if (t.startsWith("_{")) return { text: t.slice(2, -1), options: { ...o, subscript: true } };
      return { text: t, options: { ...o } };
    });
}
function paragraphs(items, o = {}, p = {}) {
  const out = [];
  items.forEach((item, i) => {
    const r = runs(item, { fontFace: BODY, color: INK, ...o });
    Object.assign(r[0].options, p);
    r[r.length - 1].options.breakLine = i < items.length - 1;
    out.push(...r);
  });
  return out;
}
const BULLET = { bullet: { indent: 18 }, paraSpaceAfter: 9 };

function text(s, content, o) {
  if (typeof content === "string" && /\*\*|_\{/.test(content)) {
    content = runs(content, { fontFace: o.fontFace || BODY, fontSize: o.fontSize, color: o.color || INK, bold: o.bold });
  }
  s.addText(content, { fontFace: BODY, color: INK, margin: 0, isTextBox: true, valign: "top", ...o });
}
function card(s, x, y, w, h, o = {}) {
  s.addShape(pres.ShapeType.rect, {
    x, y, w, h,
    fill: { color: o.fill || CARD }, line: { color: o.line || SOFT, width: 0.8 },
    objectName: o.name || "Card",
  });
}
// Clickable link to the code repository, placed in the top-right corner by default.
function repoLink(s, o = {}) {
  const prefix = o.prefix === undefined ? "Kod: " : o.prefix;
  const size = o.fontSize || 11;
  s.addText([
    { text: prefix, options: { fontFace: BODY, fontSize: size, color: MID } },
    { text: REPO_LABEL, options: { fontFace: BODY, fontSize: size, color: o.color || DARK, bold: o.bold, hyperlink: { url: REPO_URL, tooltip: "GitHub: kod ve veri" } } },
  ], { x: o.x ?? ML + CW - 5.2, y: o.y ?? 0.3, w: o.w ?? 5.2, h: o.h ?? 0.3, align: o.align || "right", valign: "middle", margin: 0, isTextBox: true, objectName: "Repository link" });
}
// Section label (top left) and repository link (top right) shared by every content slide.
function slideHeader(s, label) {
  text(s, label.toLocaleUpperCase("tr-TR"), { x: ML, y: 0.3, w: 6.5, h: 0.3, fontSize: 12, bold: true, color: MID, charSpacing: 3, objectName: "Section label" });
  repoLink(s);
}
function title(s, t, color = INK) {
  s.addText(t, { placeholder: "title", color });
}
function circle(s, x, y, d, content, o = {}) {
  s.addShape(pres.ShapeType.ellipse, {
    x, y, w: d, h: d,
    fill: { color: o.fill || INK }, line: { color: INK, width: 1.5 },
    objectName: "Circle",
  });
  s.addText(content, { x, y, w: d, h: d, align: "center", valign: "middle", fontFace: o.font || BODY, fontSize: o.size || 20, bold: true, color: o.color || WHITE, margin: 0, isTextBox: true });
}
function pngSize(file) {
  const b = fs.readFileSync(file);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}
function image(s, file, x, y, w, h, alt) {
  card(s, x, y, w, h, { fill: WHITE, name: "Figure frame" });
  const pad = 0.12;
  const { w: iw, h: ih } = pngSize(file);
  const ratio = iw / ih;
  let W = w - 2 * pad, H = W / ratio;
  if (H > h - 2 * pad) { H = h - 2 * pad; W = H * ratio; }
  s.addImage({ path: file, x: x + (w - W) / 2, y: y + (h - H) / 2, w: W, h: H, altText: alt });
}
function table(s, rows, o) {
  const size = o.fontSize || 14;
  const border = () => ({ type: "solid", color: SOFT, pt: 0.8 });
  const data = rows.map((r, ri) =>
    r.map((c, ci) => ({
      text: typeof c === "string"
        ? runs(c, { fontFace: BODY, fontSize: size, bold: ri === 0 || (o.boldFirstColumn && ci === 0), color: ri === 0 ? WHITE : INK })
        : c.map((x) => ({ text: x.text, options: { fontFace: BODY, fontSize: size, color: INK, ...x.options } })),
      options: {
        fill: { color: ri === 0 ? ACCENT : ri % 2 === 0 ? CARD : WHITE },
        border: [border(), border(), border(), border()],
        valign: "middle",
        align: (o.align && o.align[ci]) || "left",
        margin: o.cellMargin || [0.05, 0.1, 0.05, 0.1],
      },
    }))
  );
  s.addTable(data, { x: o.x, y: o.y, w: o.w, colW: o.colW, rowH: o.rowH, autoPage: false, objectName: o.name || "Table" });
}

// ---------------------------------------------------------------- data for the cover grid
function readPanel() {
  const lines = fs.readFileSync(path.join(ROOT, "data", "processed", "panel_pwt11.csv"), "utf8").trim().split("\n");
  const header = lines[0].split(",");
  return lines.slice(1).map((line) => {
    // country names may contain commas ("Korea, Republic of"); commas inside quotes are skipped
    const parts = line.match(/("[^"]*"|[^,]*)(,|$)/g).map((x) => x.replace(/,$/, "").replace(/^"|"$/g, ""));
    const row = {};
    header.forEach((h, i) => (row[h] = isNaN(Number(parts[i])) ? parts[i] : Number(parts[i])));
    return row;
  });
}
const PANEL = readPanel();

function growthShade(growth) {
  // Blend the colour for positive or negative growth towards a neutral zero.
  const color = growth < 0 ? THEME.warm : THEME.accent;
  const strength = Math.min(1, Math.abs(growth) / 7);
  return [1, 3, 5].map((index) => {
    const neutral = Number.parseInt(THEME.tint.slice(index, index + 2), 16);
    const channel = Number.parseInt(color.slice(index, index + 2), 16);
    return Math.round(neutral + strength * (channel - neutral)).toString(16).padStart(2, "0");
  }).join("");
}
function coverGrid(s, x0, y0) {
  const countries = [["TUR", "Türkiye"], ["USA", "ABD"], ["KOR", "Güney Kore"], ["CHN", "Çin"], ["IND", "Hindistan"], ["BRA", "Brezilya"], ["ARG", "Arjantin"], ["NGA", "Nijerya"]];
  const periods = [...new Set(PANEL.map((r) => r.period))].sort();
  const cell = 0.35, gap = 0.05, labelW = 1.23;
  periods.forEach((p, j) => {
    if (j % 3 === 0)
      text(s, `’${String(p).slice(2)}`, { x: x0 + labelW + j * (cell + gap) - 0.1, y: y0, w: cell + 0.2, h: 0.3, fontSize: 12, color: MID, align: "center" });
  });
  countries.forEach(([code, name], i) => {
    const y = y0 + 0.4 + i * (cell + gap + 0.12);
    text(s, name, { x: x0, y, w: labelW - 0.12, h: cell, fontSize: 14, align: "right", valign: "middle", bold: code === "TUR" });
    periods.forEach((p, j) => {
      const growth = PANEL.find((r) => r.country === code && r.period === p).growth;
      s.addShape(pres.ShapeType.rect, {
        x: x0 + labelW + j * (cell + gap), y, w: cell, h: cell,
        fill: { color: growthShade(growth) }, line: { color: code === "TUR" ? INK : SOFT, width: code === "TUR" ? 2 : 0.75 },
        objectName: `Cell ${code} ${p}`,
      });
    });
  });
  text(s, "Her kare bir ülke ve beş yıllık dönemdir. Mavi büyümeyi, kiremit daralmayı gösterir. Renk yoğunluğu ±7 yüzde puanda sabitlenir.",
    { x: x0, y: y0 + 0.45 + 8 * (cell + gap + 0.12), w: labelW + periods.length * (cell + gap), h: 0.65, fontSize: 12, color: MID });
}

// ---------------------------------------------------------------- results
const coef = (model, variable, source = S) => source.coefficients.find((c) => c.model === model && c.variable === variable);
const TESTS = S.tests;
const TUR = S.turkey;
const OLS = "pooled", FE = "fe", RE = "re";
const N = S.data.N, TT = S.data.T, OBS = S.data.observations;
const MLT = S.ml.tasks;
const ML_NAMES = { random_forest: "Random Forest", xgboost: "XGBoost", lightgbm: "LightGBM" };
const ML_KEYS = Object.keys(ML_NAMES);
const LINEAR = { level: "pooled_ols", within: "fe_ols" };
const perf = (task, model) => MLT[task].performance[model];
const bestModel = (task) => ML_KEYS.reduce((a, b) => (perf(task, b).r2 > perf(task, a).r2 ? b : a));
const bestWithin = bestModel("within");
// Number of outer test folds in which a tree model beats the linear benchmark.
const wins = (task, model) => perf(task, model).r2_folds.filter((r2, k) => r2 > perf(task, LINEAR[task]).r2_folds[k]).length;

// ================================================================= 1. COVER
{
  pres.addSection({ title: "Giriş" });
  const s = pres.addSlide({ masterName: "COVER", sectionTitle: "Giriş" });
  const label = COVER.course ? `${COVER.course} DERSİ · PANEL VERİ` : "EKONOMETRİ · PANEL VERİ";
  text(s, label.toLocaleUpperCase("tr-TR"), { x: ML, y: 1.35, w: 7, h: 0.35, fontSize: 14, bold: true, color: MID, charSpacing: 4 });
  text(s, "Yoksul ülkeler\narayı kapatıyor mu?", { x: ML, y: 1.85, w: 7.0, h: 2.3, fontFace: HEAD, fontSize: 50, bold: true, color: INK, valign: "top" });
  text(s, `Panel veri ile ${N} ülkede ekonomik büyüme, 1973–2023`, { x: ML, y: 4.15, w: 6.6, h: 0.9, fontSize: 24, color: DARK });
  text(s, "Penn World Table 11.0 · Python ile panel ekonometri ve makine öğrenmesi",{ x: ML, y: 5.02, w: 6.7, h: 0.29, fontSize: 14, color: MID });
  text(s, ML_KEYS.map((key, i) => ({
    text: `${i ? "  ·  " : ""}${ML_NAMES[key]}`,
    options: { color: pptColor(THEME.models[key]) },
  })), { x: ML, y: 5.38, w: 6.7, h: 0.4, fontSize: 17, bold: true });
  if (COVER.authors.length) {
    s.addShape(pres.ShapeType.line, { x: ML, y: 5.95, w: 6.4, h: 0, line: { color: INK, width: 1.25 }, objectName: "Divider" });
    text(s, "HAZIRLAYANLAR", { x: ML, y: 6.07, w: 6.4, h: 0.28, fontSize: 11, bold: true, color: MID, charSpacing: 3 });
    COVER.authors.forEach(([name, id], i) => {
      text(s, name, { x: ML, y: 6.4 + i * 0.4, w: 3.6, h: 0.38, fontSize: 18, bold: true, valign: "middle" });
      text(s, id, { x: ML + 3.6, y: 6.4 + i * 0.4, w: 2.8, h: 0.38, fontSize: 18, color: DARK, valign: "middle" });
    });
  }
  repoLink(s, { y: 0.3 });
  coverGrid(s, 7.5, 0.9);
}

// ================================================================= 2. OUTLINE
{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Giriş" });
  slideHeader(s,"Giriş");
  title(s, "Sunum akışı");
  const items = [
    ["Soru ve temel kavramlar", "Türkiye ve Kore örneği, veri tipleri, panel verinin tanımı (slayt 3–6)"],
    ["Modeller ve testler", "Havuzlanmış EKK, sabit ve rassal etkiler; F, LM, Hausman, Mundlak (slayt 7–11)"],
    ["Uygulama", "PWT 11.0, tahminler ve model seçimi (slayt 12–18)"],
    ["Güncel tartışma", "Yakınsama literatürü, 1991 ve 2025 verisi, T'nin etkisi (slayt 19–21)"],
    ["Makine öğrenmesi", "Random Forest, XGBoost ve LightGBM. Model grafikleri, hata ve etkileşim analizi (slayt 22–37)"],
    ["Türkiye ve sonuç", "Türkiye, sınırlılıklar ve çıkarımlar (slayt 38–40)"],
  ];
  const w = 5.95, h = 1.5, gap = 0.233;
  items.forEach((item, i) => {
    const x = ML + (i % 2) * (w + gap);
    const y = 1.75 + Math.floor(i / 2) * (h + 0.22);
    card(s, x, y, w, h);
    circle(s, x + 0.25, y + 0.38, 0.74, String(i + 1), { size: 24, fill: ACCENT, color: WHITE });
    text(s, item[0], { x: x + 1.2, y: y + 0.2, w: w - 1.4, h: 0.4, fontSize: 20, bold: true, color: INK });
    text(s, item[1], { x: x + 1.2, y: y + 0.65, w: w - 1.4, h: 0.75, fontSize: 15, color: DARK });
  });
}

// ================================================================= 3. OPENING QUESTION
{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Giriş" });
  slideHeader(s,"Giriş");
  title(s, "Türkiye ve Güney Kore'nin gelir farkı");
  image(s, FIGURE("01_turkey_korea.png"), ML, 1.6, 7.9, 4.0, "Türkiye, Güney Kore ve Arjantin'de kişi başı gelir, 1960-2023");
  text(s, "Kaynak: PWT 11.0. Kişi başı reel GSYH (rgdpe / nüfus), zincirlenmiş satın alma gücü paritesi, logaritmik eksen.", { x: ML, y: 5.7, w: 7.9, h: 0.4, fontSize: 11, color: MID });
  const g = S.intro;
  card(s, 8.75, 1.6, 3.983, 4.5);
  text(s, paragraphs([
    `**1973:** Türkiye'de kişi başı gelir ${num(g.TUR_1973, 1)} bin $, Güney Kore'de ${num(g.KOR_1973, 1)} bin $.`,
    `**2023:** Güney Kore'de ${num(g.KOR_2023, 1)} bin $, Türkiye'de ${num(g.TUR_2023, 1)} bin $.`,
    `**Gelir oranı:** 1973'te Türkiye, Güney Kore'nin ${num(g.TUR_1973 / g.KOR_1973, 1)} katıydı. 2023'te Güney Kore, Türkiye'nin ${num(g.KOR_2023 / g.TUR_2023, 2)} katıydı.`,
    `**Arjantin:** 1973'te ${num(g.ARG_1973, 1)} bin $ ile Güney Kore'nin önündeydi; 2023'te ${num(g.ARG_2023, 1)} bin $ ile üç ülkenin en gerisinde.`,
  ], { fontSize: 16 }, { paraSpaceAfter: 14 }), { x: 9.0, y: 1.85, w: 3.5, h: 4.1 });
  card(s, ML, 6.15, CW, 0.75, { fill: INK, line: INK });
  text(s, "**Soru:** Ülkeler neden farklı hızlarda büyüyor ve yoksul ülkeler zenginlere yetişiyor mu?", { x: ML + 0.3, y: 6.15, w: CW - 0.6, h: 0.75, fontSize: 19, color: WHITE, valign: "middle" });
}

// ================================================================= 4. DATA TYPES
{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Giriş" });
  slideHeader(s,"Giriş");
  title(s, "Neden panel veri?");
  const cards = [
    ["Yatay kesit verisi", "Tek bir dönemde çok sayıda ülke. Ülkeler arası farkı görürüz; ancak kurum, kültür ve coğrafya gibi gözlenemeyen farkları kontrol edemeyiz (Wooldridge, 2010).", 5, 1],
    ["Zaman serisi", "Tek bir ülke, çok sayıda dönem. Zaman içindeki değişimi görürüz; ancak gözlem sayısı azdır ve sonuç tek ülkeye özgüdür (Baltagi, 2021).", 1, 5],
    ["Panel veri", "Aynı ülkeler, çok sayıda dönem. Hem ülkeler arası hem zaman içi değişim kullanılır ve gözlenemeyen ülke farkları kontrol edilebilir (Baltagi, 2021).", 5, 5],
  ];
  const w = 3.9, gap = (CW - 3 * w) / 2;
  cards.forEach(([name, description, nRows, nCols], i) => {
    const x = ML + i * (w + gap), y = 1.65;
    card(s, x, y, w, 4.3);
    const c = 0.2, g = 0.045;
    const gridW = nCols * c + (nCols - 1) * g;
    const x0 = x + (w - gridW) / 2;
    for (let r = 0; r < nRows; r++)
      for (let k = 0; k < nCols; k++)
        s.addShape(pres.ShapeType.rect, { x: x0 + k * (c + g), y: y + 0.3 + r * (c + g), w: c, h: c, fill: { color: i === 2 ? MID : INK }, line: { color: INK, width: 0.75 }, objectName: "Grid cell" });
    text(s, name, { x: x + 0.25, y: y + 1.65, w: w - 0.5, h: 0.45, fontSize: 22, bold: true, fontFace: HEAD });
    text(s, description, { x: x + 0.25, y: y + 2.15, w: w - 0.5, h: 2.0, fontSize: 16, color: DARK });
  });
  card(s, ML, 6.15, CW, 0.75, { fill: WHITE, line: INK });
  text(s, "Türkiye–Kore farkı tek ülkeye bakarak açıklanamaz. Ülkeleri ve yılları birlikte izlemek gerekir: panel veri.", { x: ML + 0.3, y: 6.15, w: CW - 0.6, h: 0.75, fontSize: 17, valign: "middle" });
}

// ================================================================= 5. DEFINITION
{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Giriş" });
  slideHeader(s,"Giriş");
  title(s, "Panel veri nedir?");
  card(s, ML, 1.65, 5.9, 5.2);
  text(s, paragraphs([
    "**Tanım:** Aynı N birimin (ülke, firma, birey) T dönem boyunca izlenmesiyle oluşan veridir (Baltagi, 2021).",
    "**İndeks:** Her gözlem (i, t) çiftiyle belirlenir: i = 1,…,N birim; t = 1,…,T dönem.",
    "**Dengeli panel:** Her birim tüm dönemlerde gözlenir (N×T gözlem). **Dengesiz panel:** Bazı gözlemler eksiktir (Baltagi, 2021).",
    `**Kısa panel:** N büyük, T küçük (Wooldridge, 2010). Bu uygulamada N = ${N}, T = ${TT}: kısa ve dengeli panel.`,
  ], { fontSize: 17 }, { ...BULLET, paraSpaceAfter: 14 }), { x: ML + 0.3, y: 1.9, w: 5.3, h: 4.8 });

  text(s, "Veri örneği: Türkiye (10 dönem)", { x: 6.75, y: 1.6, w: 5.98, h: 0.4, fontSize: 19, bold: true, fontFace: HEAD });
  const rows = [["Dönem", "Büyüme (%)", "Yatırım (%)", "Nüfus artışı (%)"]];
  TUR.periods.forEach((p) => rows.push([p.period_label, num(p.growth), num(p.investment, 1), num(p.pop_growth)]));
  table(s, rows, { x: 6.75, y: 2.05, w: 5.98, colW: [1.4, 1.5, 1.5, 1.58], rowH: [0.42, ...Array(10).fill(0.34)], fontSize: 13, align: ["left", "center", "center", "center"], cellMargin: [0.02, 0.1, 0.02, 0.1] });
  text(s, `Uygulamadaki panelde ${N} ülke × ${TT} dönem = ${thousands(OBS)} satır bulunur. Kaynak: PWT 11.0 (Feenstra vd., 2015), kendi hesaplamalarımız.`, { x: 6.75, y: 6.3, w: 5.98, h: 0.6, fontSize: 12, color: MID });
}

// ================================================================= 6. ADVANTAGES / CAVEATS
{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Giriş" });
  slideHeader(s,"Giriş");
  title(s, "Avantajlar ve dikkat edilecekler");
  const w = 5.95, y = 1.65, h = 5.2;
  card(s, ML, y, w, h);
  card(s, ML + w + 0.233, y, w, h);
  circle(s, ML + 0.3, y + 0.28, 0.6, "+", { size: 26 });
  text(s, "Avantajlar", { x: ML + 1.1, y: y + 0.28, w: 4, h: 0.6, fontSize: 24, bold: true, fontFace: HEAD, valign: "middle" });
  text(s, paragraphs([
    "Gözlenemeyen ülke farklarını (kurum, kültür, coğrafya) kontrol edebiliriz (Baltagi, 2021).",
    "N×T gözlem; hem ülkeler arası farkları hem de ülke içi değişimi inceleyebiliriz (Baltagi, 2021).",
    "Daha fazla değişkenlik, daha az çoklu doğrusal bağlantı ve daha kesin tahmin (Baltagi, 2021).",
    "Zaman içi değişimle dinamik süreçler incelenebilir (Arellano ve Bond, 1991).",
  ], { fontSize: 17 }, { ...BULLET, paraSpaceAfter: 14 }), { x: ML + 0.3, y: y + 1.15, w: w - 0.6, h: 3.9 });
  const x2 = ML + w + 0.233;
  circle(s, x2 + 0.3, y + 0.28, 0.6, "!", { size: 26, fill: WHITE, color: INK });
  text(s, "Dikkat edilecekler", { x: x2 + 1.1, y: y + 0.28, w: 4.6, h: 0.6, fontSize: 24, bold: true, fontFace: HEAD, valign: "middle" });
  text(s, paragraphs([
    "Aynı ülkenin hataları dönemler arasında ilişkili olabilir: seri korelasyon (Wooldridge, 2010).",
    "Hata varyansı ülkeden ülkeye değişebilir: değişen varyans (Greene, 2018).",
    "Ülkeler ortak şoklardan etkilenebilir, örneğin 2008 krizi ve pandemi: yatay kesit bağımlılığı (Pesaran, 2021).",
    "Dengesiz panelde birimlerin seçilerek kaybolması yanlılık yaratabilir (Baltagi, 2021).",
  ], { fontSize: 17 }, { ...BULLET, paraSpaceAfter: 14 }), { x: x2 + 0.3, y: y + 1.15, w: w - 0.6, h: 3.9 });
}

// ================================================================= 7. BASIC MODEL
{
  pres.addSection({ title: "Kuram" });
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Kuram" });
  slideHeader(s,"Kuram");
  title(s, "Temel panel modeli");
  card(s, ML, 1.65, CW, 1.35, { fill: WHITE, line: INK });
  text(s, runs("y_{it} = α + x_{it}′β + μ_{i} + ε_{it}", { fontFace: HEAD, fontSize: 38, bold: true, color: INK }), { x: ML, y: 1.65, w: CW, h: 1.35, align: "center", valign: "middle" });
  const terms = [
    ["y_{it}", "Bağımlı değişken", "i. ülkenin t. dönemdeki kişi başı gelir büyümesi."],
    ["x_{it}", "Açıklayıcı değişkenler", "Başlangıç geliri, yatırım oranı, nüfus artışı, beşeri sermaye."],
    ["μ_{i}", "Ülkeye özgü etki", "Zamanla değişmeyen, gözlenemeyen ülke özellikleri (kurum, kültür, coğrafya)."],
    ["ε_{it}", "İdiyosinkratik hata", "Hem ülkeye hem döneme özgü, tahmin edilemeyen şoklar."],
  ];
  const w = 2.89, gap = (CW - 4 * w) / 3;
  terms.forEach(([symbol, name, description], i) => {
    const x = ML + i * (w + gap), y = 3.25;
    card(s, x, y, w, 2.45);
    text(s, runs(symbol, { fontFace: HEAD, fontSize: 30, bold: true, color: INK }), { x: x + 0.2, y: y + 0.12, w: w - 0.4, h: 0.65, valign: "middle" });
    text(s, name, { x: x + 0.2, y: y + 0.8, w: w - 0.4, h: 0.4, fontSize: 17, bold: true });
    text(s, description, { x: x + 0.2, y: y + 1.22, w: w - 0.4, h: 1.15, fontSize: 15, color: DARK });
  });
  card(s, ML, 5.9, CW, 0.95, { fill: INK, line: INK });
  text(s, "Üç tahmin edicinin farkı, μ_{i} ile ne yapıldığından doğar: yok saymak, ülke başına sabit parametre saymak ya da rassal bir değişken saymak (Baltagi, 2021).", { x: ML + 0.3, y: 5.9, w: CW - 0.6, h: 0.95, fontSize: 18, color: WHITE, valign: "middle" });
}

// ================================================================= 8. THREE ESTIMATORS
{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Kuram" });
  slideHeader(s,"Kuram");
  title(s, "Üç temel tahmin edici");
  table(s, [
    ["", "Havuzlanmış EKK", "Sabit Etkiler (FE)", "Rassal Etkiler (RE)"],
    ["μ_{i} nasıl ele alınır?", "Yok sayılır; tüm ülkeler aynı kesişimi paylaşır.", "Her ülke için ayrı bir sabit parametre.", "Rassal değişken; hata teriminin parçasıdır."],
    ["Temel varsayım", "μ_{i} = 0 ya da açıklayıcılarla ilişkisiz.", "μ_{i} açıklayıcılarla ilişkili olabilir.", "μ_{i} açıklayıcılarla ilişkisizdir."],
    ["Yöntem", "Tüm gözlemlere EKK uygulanır.", "İçi (within) dönüşüm: ülke ortalamalarından sapmalar.", "Genelleştirilmiş EKK (GLS): kısmi ortalama çıkarma."],
    ["Güçlü yanı", "Basit; zamanla sabit değişkenler tahmin edilir.", "Ülke etkisiyle ilişkiye izin verir.", "Verimlidir; zamanla sabit değişkenler tahmin edilir."],
    ["Sınırlaması", "μ_{i} ilişkiliyse tutarsızdır.", "Zamanla sabit değişkenler (ör. denize kıyısı olmamak) tahmin edilemez.", "μ_{i} ilişkiliyse tutarsızdır."],
  ], { x: ML, y: 1.65, w: CW, colW: [2.0, 3.35, 3.45, 3.333], rowH: [0.55, 0.85, 0.85, 0.9, 0.9, 0.9], fontSize: 15, boldFirstColumn: true });
  text(s, "Kaynak: Baltagi (2021), 2. ve 3. bölümler; Wooldridge (2010), 10. bölüm.", { x: ML, y: 6.65, w: CW, h: 0.3, fontSize: 11, color: MID });
}

// ================================================================= 9. MODEL SELECTION
{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Kuram" });
  slideHeader(s,"Kuram");
  title(s, "Model seçimi: hangi test neyi sınar?");
  const steps = [
    ["1", "F testi", "Havuzlanmış EKK ↔ Sabit etkiler", "H₀: Tüm ülke etkileri eşit (kıyısızlık kontrol edilerek).", "Klasik F testi, havuzlanmış EKK'nin ülke etkileri üzerine koyduğu kısıtları sınar (Baltagi, 2021)."],
    ["2", "Breusch–Pagan LM", "Havuzlanmış EKK ↔ Rassal etkiler", "H₀: Var(μᵢ) = 0.", "H₀ reddedilirse ülkeye özgü bir varyans bileşeni vardır (Breusch ve Pagan, 1980)."],
    ["3", "Hausman testi", "Sabit etkiler ↔ Rassal etkiler", "H₀: μᵢ açıklayıcılarla ilişkisiz (RE tutarlı ve verimli).", "H₀ reddedilirse sabit etkiler tercih edilir (Hausman, 1978)."],
  ];
  const w = 3.7, gap = (CW - 3 * w) / 2;
  steps.forEach(([no, name, comparison, h0, decision], i) => {
    const x = ML + i * (w + gap), y = 1.65;
    card(s, x, y, w, 4.2);
    circle(s, x + 0.25, y + 0.25, 0.6, no, { size: 22 });
    text(s, name, { x: x + 1.05, y: y + 0.25, w: w - 1.2, h: 0.6, fontSize: 20, bold: true, fontFace: HEAD, valign: "middle" });
    text(s, comparison, { x: x + 0.25, y: y + 1.05, w: w - 0.5, h: 0.65, fontSize: 16, bold: true });
    text(s, h0, { x: x + 0.25, y: y + 1.75, w: w - 0.5, h: 0.95, fontSize: 16 });
    text(s, decision, { x: x + 0.25, y: y + 2.75, w: w - 0.5, h: 1.3, fontSize: 16, color: DARK });
    if (i < 2) {
      s.addShape(pres.ShapeType.rightArrow, { x: x + w + 0.07, y: y + 1.9, w: gap - 0.14, h: 0.4, fill: { color: INK }, line: { color: INK, width: 1 }, objectName: "Arrow" });
    }
  });
  card(s, ML, 6.05, CW, 0.8, { fill: WHITE, line: INK });
  text(s, "**Mundlak:** Açıklayıcıların ülke ortalamaları RE modeline eklenir. Katsayılar sıfırdan farklıysa RE varsayımı çöker. Kümelenmiş standart hatayla da çalışır (Mundlak, 1978).", { x: ML + 0.25, y: 6.05, w: CW - 0.5, h: 0.8, fontSize: 15, valign: "middle" });
}

// ================================================================= 10. ASSUMPTION TESTS
{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Kuram" });
  slideHeader(s,"Kuram");
  title(s, "Varsayım testleri ve önlemler");
  table(s, [
    ["Test", "Sıfır hipotezi", "Tespit edilen sorun", "Önlem"],
    ["Wooldridge (2010)", "Birinci derece seri korelasyon yoktur.", "Hatalar dönemler arasında ilişkilidir; standart hatalar yanıltıcıdır.", "Ülke düzeyinde kümelenmiş standart hata."],
    ["Değiştirilmiş Wald (Greene, 2018)", "Tüm ülkelerde hata varyansı eşittir.", "Gruplara göre değişen varyans.", "Robust ya da kümelenmiş standart hata."],
    ["Pesaran CD (Pesaran, 2021)", "Ülkeler arasında hata korelasyonu yoktur.", "Yatay kesit bağımlılığı (ortak şoklar).", "Ortak şoklar için dönem etkileri; kalan bağımlılığı ayrıca incele."],
  ], { x: ML, y: 1.65, w: CW, colW: [2.4, 3.2, 3.5, 3.033], rowH: [0.6, 1.1, 1.1, 1.1], fontSize: 15, boldFirstColumn: true });
  card(s, ML, 5.85, CW, 1.0, { fill: INK, line: INK });
  text(s, "Katsayı tablolarında ülke düzeyinde kümelenmiş standart hatalar kullanıldı. Dönem kuklaları ülkelerin paylaştığı ortalama dönem farklarını yakalar.", { x: ML + 0.3, y: 5.85, w: CW - 0.6, h: 1.0, fontSize: 17, color: WHITE, valign: "middle" });
}

// ================================================================= 11. DYNAMIC PANELS
{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Kuram" });
  slideHeader(s,"Kuram");
  title(s, "Dinamik paneller (kısaca)");
  card(s, ML, 1.65, CW, 1.2, { fill: WHITE, line: INK });
  text(s, runs("y_{it} = ρ y_{i,t−1} + x_{it}′β + μ_{i} + ε_{it}", { fontFace: HEAD, fontSize: 34, bold: true, color: INK }), { x: ML, y: 1.65, w: CW, h: 1.2, align: "center", valign: "middle" });
  const boxes = [
    ["Sorun: Nickell yanlılığı", "Sabit etkiler dönüşümünde gecikmeli bağımlı değişken hata ile ilişkili hale gelir. Yanlılık yaklaşık 1/T mertebesindedir (Nickell, 1981)."],
    ["Çözüm: GMM", "Fark GMM gecikmeli düzeyleri araç olarak kullanır (Arellano ve Bond, 1991). Sistem GMM düzey denklemini de ekler (Blundell ve Bond, 1998)."],
    ["Kontroller", "AR(2) testi fark artıklarını, Sargan testi araç kısıtlarını sınar (Arellano ve Bond, 1991). Araç sayısını sınırlı tutmak gerekir."],
  ];
  const w = 3.9, gap = (CW - 3 * w) / 2;
  boxes.forEach(([name, description], i) => {
    const x = ML + i * (w + gap), y = 3.1;
    card(s, x, y, w, 2.75);
    text(s, name, { x: x + 0.25, y: y + 0.2, w: w - 0.5, h: 0.5, fontSize: 21, bold: true, fontFace: HEAD });
    text(s, description, { x: x + 0.25, y: y + 0.8, w: w - 0.5, h: 1.85, fontSize: 16, color: DARK });
  });
  card(s, ML, 6.05, CW, 0.8, { fill: WHITE, line: INK });
  text(s, "Bizim modelde başlangıç geliri gecikmeli bağımlı değişken gibi davranır. Bu yüzden T'nin etkisine slayt 21'de ayrıca bakıyoruz.", { x: ML + 0.25, y: 6.05, w: CW - 0.5, h: 0.8, fontSize: 16, valign: "middle" });
}

// ================================================================= 12. DATA AND MODEL
{
  pres.addSection({ title: "Uygulama" });
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Uygulama" });
  slideHeader(s,"Uygulama");
  title(s, "Veri ve model");
  card(s, ML, 1.65, 5.2, 3.75);
  text(s, paragraphs([
    "**Kaynak:** Penn World Table 11.0, Ekim 2025 (Feenstra vd., 2015).",
    `**Kapsam:** 1973–2023 tüm yıllarda verisi olan ${N} ülke; on adet beş yıllık dönem (Islam, 1995).`,
    `**Yapı:** N = ${N}, T = ${TT}, ${thousands(OBS)} gözlem; dengeli panel.`,
    "**Model:** Beşeri sermayeyle genişletilmiş Solow büyüme regresyonu (Mankiw, Romer ve Weil, 1992; Islam, 1995).",
  ], { fontSize: 15 }, { ...BULLET, paraSpaceAfter: 9 }), { x: ML + 0.25, y: 1.8, w: 4.7, h: 3.5 });

  const d = S.descriptives;
  const meanSd = (v, digits = 2) => `${num(d[v].mean, digits)} (${num(d[v].std, digits)})`;
  const landlocked = new Set(PANEL.filter((r) => r.landlocked === 1).map((r) => r.country)).size;
  table(s, [
    ["Değişken", "Tanım", "Ort. (Std. s.)"],
    ["Büyüme", "Kişi başı reel GSYH'nin yıllık ortalama log büyümesi (%)", meanSd("growth")],
    ["ln(Başl. GSYH)", "Dönem başı kişi başı reel GSYH'nin logu", meanSd("ln_gdp0")],
    ["Yatırım", "Yatırımın GSYH payı, dönem ortalaması (%)", meanSd("investment", 1)],
    ["Nüfus artışı", "Nüfusun yıllık ortalama log artışı (%)", meanSd("pop_growth")],
    ["ln(Beşeri sermaye)", "Dönem başı beşeri sermaye endeksinin logu (eğitim yılı ve getirisi)", meanSd("ln_hc0")],
    ["Denize kıyısız", "Zamanla sabit 0/1 gösterge", `${landlocked} ülke`],
  ], { x: 6.0, y: 1.65, w: 6.733, colW: [1.75, 3.4, 1.583], rowH: [0.45, 0.6, 0.5, 0.5, 0.5, 0.65, 0.45], fontSize: 13, boldFirstColumn: true });
  text(s, "Kaynak: PWT 11.0 (Feenstra vd., 2015), kendi hesaplamalarımız.", { x: 6.0, y: 5.33, w: 6.733, h: 0.22, fontSize: 10, color: MID });

  card(s, ML, 5.6, CW, 1.25, { fill: INK, line: INK });
  text(s, runs("Büyüme_{it} = β_{1} ln(GSYH_{0})_{it} + β_{2} Yatırım_{it} + β_{3} Nüfus_{it} + β_{4} ln(Beşeri s.)_{it} + γ Kıyısız_{i} + dönem etkileri + μ_{i} + ε_{it}", { fontFace: HEAD, fontSize: 17, bold: true, color: WHITE }), { x: ML + 0.3, y: 5.6, w: CW - 0.6, h: 1.25, align: "center", valign: "middle" });
}

// ================================================================= 13. PANEL STRUCTURE
{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Uygulama" });
  slideHeader(s,"Uygulama");
  title(s, "Panel yapısı: ülkeler ve dönemler");
  image(s, FIGURE("02_panel_structure.png"), ML, 1.65, 7.8, 4.2, "Seçili ülkelerin on dönemlik büyüme serileri");
  text(s, "Açık çizgiler seçili ülkeleri, koyu çizgiler Türkiye'yi ve panel ortalamasını gösterir. Kaynak PWT 11.0 (Feenstra vd., 2015).", { x: ML, y: 5.95, w: 7.8, h: 0.9, fontSize: 12, color: MID });
  const m = S.period_mean_growth;
  card(s, 8.6, 1.65, 4.133, 5.2);
  text(s, paragraphs([
    "Her çizgi bir ülkenin on dönemlik büyüme serisidir.",
    `Ortalama büyüme 1978–83'te %${num(m["1978"], 1)} ile en düşük, 2003–08'de %${num(m["2003"], 1)} ile en yüksek.`,
    `Pandemiyi içeren 2018–23 döneminde ortalama %${num(m["2018"], 1)}.`,
    "Bu ortak dalgalanmaları dönem etkileri (zaman kuklaları) kontrol eder (Baltagi, 2021).",
  ], { fontSize: 17 }, { ...BULLET, paraSpaceAfter: 13 }), { x: 8.85, y: 1.9, w: 3.65, h: 4.8 });
}

// ================================================================= 14. POOLED vs WITHIN
{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Uygulama" });
  slideHeader(s,"Uygulama");
  title(s, "Aynı veri, iki farklı cevap");
  image(s, FIGURE("03_pooled_vs_within.png"), ML, 1.65, 8.2, 3.45, "Havuzlanmış veri ile ülke içi sapmaların karşılaştırması");
  const b = S.bivariate_slopes;
  card(s, ML, 5.3, 8.2, 1.55, { fill: INK, line: INK });
  text(s, `Yalnızca başlangıç geliriyle: havuzlanmış eğim ${num(b.pooled)}, ülke ortalamaları çıkarıldığında ${num(b.within)}. Ülke içi ilişki yaklaşık ${Math.round(b.within / b.pooled)} kat güçlü.`, { x: ML + 0.3, y: 5.3, w: 7.6, h: 1.55, fontSize: 18, color: WHITE, valign: "middle" });
  card(s, 9.0, 1.65, 3.733, 5.2);
  text(s, paragraphs([
    "Sol: tüm ülke-dönem gözlemleri. Zengin ve yoksul ülkeler karışık; ilişki neredeyse düz.",
    "Sağ: her ülke kendi ortalamasıyla kıyaslanıyor. Bir ülke kendi ortalamasından zenginleştikçe yavaşlıyor.",
    `Ülke ortalamalarıyla yapılan regresyonun eğimi ${num(b.between)}.`,
    "Islam (1995) da panel veriyle yatay kesite göre çok daha hızlı yakınsama bulmuştur.",
    "Kaynak: PWT 11.0 (Feenstra vd., 2015), kendi hesaplamalarımız.",
  ], { fontSize: 15 }, { ...BULLET, paraSpaceAfter: 10 }), { x: 9.2, y: 1.85, w: 3.35, h: 4.9 });
}

// ================================================================= 15. ESTIMATION RESULTS
{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Uygulama" });
  slideHeader(s,"Uygulama");
  title(s, "Tahmin sonuçları");
  const cell = (model, variable) => {
    const c = coef(model, variable);
    if (!c) return "—";
    return [
      { text: num(c.estimate, 3) + stars(c.p), options: { bold: true, breakLine: true } },
      { text: `(${num(c.std_error, 3)})`, options: {} },
    ];
  };
  const variables = [["ln_gdp0", "ln(Başlangıç GSYH)"], ["investment", "Yatırım oranı"], ["pop_growth", "Nüfus artışı"], ["ln_hc0", "ln(Beşeri sermaye)"], ["landlocked", "Denize kıyısız"]];
  const rows = [["Bağımlı değişken: büyüme (%)", "Havuzlanmış EKK", "Sabit Etkiler", "Rassal Etkiler"]];
  variables.forEach(([v, label]) => rows.push([label, cell(OLS, v), cell(FE, v), cell(RE, v)]));
  const fit = Object.fromEntries(S.fit.map((x) => [x.model, x]));
  rows.push(["Dönem etkileri", "Evet", "Evet", "Evet"]);
  rows.push(["Gözlem / ülke sayısı", ...Array(3).fill(`${thousands(OBS)} / ${N}`)]);
  rows.push(["R² (ülke içi)", num(fit[OLS].r2_within, 3), num(fit[FE].r2_within, 3), num(fit[RE].r2_within, 3)]);
  table(s, rows, {
    x: ML, y: 1.6, w: CW, colW: [3.8, 2.78, 2.78, 2.773],
    rowH: [0.5, 0.58, 0.58, 0.58, 0.58, 0.58, 0.38, 0.38, 0.38], fontSize: 14, boldFirstColumn: true, align: ["left", "center", "center", "center"],
    cellMargin: [0.03, 0.1, 0.03, 0.1],
  });
  text(s, [{ text: "Parantez içi: ülke düzeyinde kümelenmiş standart hata (Wooldridge, 2010).  *** p < 0,01   ** p < 0,05   * p < 0,10.  Denize kıyısız göstergesi zamanla sabit olduğundan sabit etkiler modelinde tahmin edilemez (—). Kaynak: PWT 11.0 (Feenstra vd., 2015), kendi hesaplamalarımız.", options: { fontFace: BODY, fontSize: 11, color: MID } }], { x: ML, y: 6.3, w: CW, h: 0.6 });
}

// ================================================================= 16. COEFFICIENT PLOT
{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Uygulama" });
  slideHeader(s,"Uygulama");
  title(s, "Katsayılar ve yorum");
  image(s, FIGURE("05_coefficients.png"), ML, 1.6, CW, 3.55, "Üç modelin katsayı tahminleri ve güven aralıkları");
  const est = (model, variable) => coef(model, variable).estimate;
  const speed = S.convergence_speed;
  const cards = [
    ["Başlangıç geliri", `FE'de ${num(est(FE, "ln_gdp0"))}: yılda %${num(speed.fe.lambda * 100, 1)} yakınsama, yarılanma ${Math.round(speed.fe.half_life)} yıl. Havuzlanmış EKK'de ${Math.round(speed.pooled.half_life)} yıl. Kendi hesaplamamız.`],
    ["Yatırım oranı", `Yatırım oranı 10 puan yüksek olan dönemde yıllık büyüme ${num(10 * est(FE, "investment"), 1)} puan yüksek (FE, p < 0,01). Üç modelde de anlamlı.`],
    ["Nüfus ve beşeri sermaye", "Nüfus yalnızca EKK'de, beşeri sermaye yalnızca RE'de anlamlı (%5). FE'de ikisi de sıfıra yakın: ülke içinde yavaş değişip ülke etkisine karışıyorlar."],
  ];
  const w = 3.9, gap = (CW - 3 * w) / 2;
  cards.forEach(([name, description], i) => {
    const x = ML + i * (w + gap), y = 5.3;
    card(s, x, y, w, 1.6);
    text(s, name, { x: x + 0.2, y: y + 0.1, w: w - 0.4, h: 0.35, fontSize: 17, bold: true, fontFace: HEAD });
    text(s, description, { x: x + 0.2, y: y + 0.5, w: w - 0.4, h: 1.05, fontSize: 14, color: DARK });
  });
}

// ================================================================= 17. MODEL SELECTION RESULTS
{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Uygulama" });
  slideHeader(s,"Uygulama");
  title(s, "Model seçimi testleri");
  const F = TESTS.f_poolability, BP = TESTS.breusch_pagan_lm, H = TESTS.hausman, M = TESTS.mundlak;
  table(s, [
    ["Test", "Sıfır hipotezi", "İstatistik", "p-değeri", "Karar"],
    ["F (Baltagi, 2021)", "Tüm ülke etkileri eşit (kıyısızlık kontrol edilerek)",`F(${F.df[0]}; ${thousands(F.df[1])}) = ${num(F.statistic)}`, pValue(F.p), "Klasik test H₀'ı reddeder."],
    ["Breusch–Pagan LM (Breusch ve Pagan, 1980)", "Var(μ_{i}) = 0", `χ²(${BP.df}) = ${num(BP.statistic)}`, pValue(BP.p), "H₀ reddedilir: RE, havuzlanmış EKK'den iyi."],
    ["Hausman (1978)", "Ülke etkileri açıklayıcılarla ilişkisiz", `χ²(${H.df}) = ${num(H.statistic)}`, pValue(H.p), "H₀ reddedilir: FE tercih edilir."],
    ["Mundlak (1978), kümelenmiş", "Ülke ortalamalarının katsayıları sıfır", `χ²(${M.df}) = ${num(M.statistic)}`, pValue(M.p), "H₀ reddedilir: Hausman ile aynı sonuç."],
  ], { x: ML, y: 1.65, w: CW, colW: [2.9, 2.6, 2.35, 1.2, 3.083], rowH: [0.55, 0.85, 0.85, 0.85, 0.85], fontSize: 15, boldFirstColumn: true, align: ["left", "left", "center", "center", "left"] });
  card(s, ML, 5.85, CW, 1.0, { fill: INK, line: INK });
  text(s, "Kümelenmiş Mundlak testi, ülke etkileri ile açıklayıcılar arasındaki ilişkiye işaret ediyor. Ana yorum sabit etkiler modeline dayanıyor.", { x: ML + 0.3, y: 5.85, w: CW - 0.6, h: 1.0, fontSize: 17, color: WHITE, valign: "middle" });
}

// ================================================================= 18. ASSUMPTION TEST RESULTS
{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Uygulama" });
  slideHeader(s,"Uygulama");
  title(s, "Varsayım testi sonuçları");
  const W = TESTS.wooldridge, MW = TESTS.modified_wald, P = TESTS.pesaran_cd;
  table(s, [
    ["Test", "İstatistik", "p-değeri", "Bulgu"],
    ["Wooldridge (2010): seri korelasyon", `F(${W.df[0]}; ${W.df[1]}) = ${num(W.statistic)}`, pValue(W.p), "Seri korelasyon yok hipotezi reddedilir."],
    ["Değiştirilmiş Wald (Greene, 2018): değişen varyans", `χ²(${MW.df}) = ${thousands(MW.statistic)}`, pValue(MW.p), "Eşit varyans hipotezi reddedilir."],
    ["Pesaran CD (Pesaran, 2021): yatay kesit", `CD = ${num(P.statistic)}`, pValue(P.p), "Bu uygulamada sıfır hipotezi reddedilemedi."],
  ], { x: ML, y: 1.65, w: CW, colW: [3.6, 2.6, 1.4, 4.533], rowH: [0.55, 0.75, 0.75, 0.75], fontSize: 15, boldFirstColumn: true, align: ["left", "center", "center", "left"] });

  const se = S.standard_error_comparison;
  const ratio = Object.values(se).map((v) => v.clustered / v.conventional - 1);
  const labels = { ln_gdp0: "ln(Başl. GSYH)", investment: "Yatırım oranı", pop_growth: "Nüfus artışı", ln_hc0: "ln(Beşeri sermaye)" };
  table(s, [
    ["Sabit etkiler", "Klasik SH", "Kümelenmiş SH"],
    ...Object.entries(se).map(([v, x]) => [labels[v], num(x.conventional, 3), num(x.clustered, 3)]),
  ], { x: ML, y: 4.6, w: 6.0, colW: [2.4, 1.7, 1.9], rowH: [0.45, 0.45, 0.45, 0.45, 0.45], fontSize: 15, boldFirstColumn: true, align: ["left", "center", "center"] });
  card(s, 6.85, 4.6, 5.883, 2.25, { fill: INK, line: INK });
  text(s, `Kümelenmiş standart hatalar klasik olanlardan %${Math.round(Math.min(...ratio) * 100)}–%${Math.round(Math.max(...ratio) * 100)} daha büyük. Klasik hatalarla yapılan çıkarım fazla iyimser olurdu (Wooldridge, 2010).`, { x: 7.1, y: 4.6, w: 5.4, h: 2.25, fontSize: 17, color: WHITE, valign: "middle" });
}

// ================================================================= 19. CURRENT DEBATE
{
  pres.addSection({ title: "Güncel tartışma" });
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Güncel tartışma" });
  slideHeader(s,"Güncel tartışma");
  title(s, "Yakınsamaya doğru mu gidiyoruz?");
  image(s, FIGURE("04_convergence.png"), ML, 1.6, 7.9, 3.75, "Her dönem için ayrı yatay kesit regresyonunun eğimi");
  const cs = S.cross_section_slopes;
  card(s, ML, 5.5, 7.9, 1.4, { fill: WHITE, line: INK });
  text(s, `Eski veride (PWT 5, 1960–85; Summers ve Heston, 1991) her dönemde eğim pozitif: zenginler daha hızlı büyüyor. Yeni veride (PWT 11.0; Feenstra vd., 2015) 2008–13 döneminde eğim ${num(cs["2008"])}: yoksullar daha hızlı. 2018–23'te yeniden ${signed(cs["2018"])}.`, { x: ML + 0.25, y: 5.5, w: 7.4, h: 1.4, fontSize: 15, valign: "middle" });
  card(s, 8.75, 1.6, 3.983, 5.3);
  text(s, paragraphs([
    "**Kremer, Willis ve You (2022):** 1990'lardan bu yana koşulsuz yakınsamaya doğru bir eğilim var.",
    "**Acemoglu ve Molina (2022):** Ülke sabit etkileri konmadan bu eğimler sıfıra doğru yanlı. Sabit etkili modelde yakınsama hep vardı.",
    "**Bizim sonuç:** havuzlanmış eğim küçük, ülke içi eğim belirgin şekilde negatif (slayt 14). Bu, Islam (1995) ve Acemoglu ve Molina (2022) ile uyumlu.",
  ], { fontSize: 15 }, { paraSpaceAfter: 14 }), { x: 8.95, y: 1.8, w: 3.6, h: 5.0 });
}

// ================================================================= 20. OLD DATA / NEW DATA
{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Güncel tartışma" });
  slideHeader(s,"Güncel tartışma");
  title(s, "1991 verisi ile 2025 verisi aynı şeyi söylüyor mu?");
  const cell = (model, variable, source) => {
    const c = coef(model, variable, source);
    return c ? num(c.estimate, 3) + stars(c.p) : "—";
  };
  table(s, [
    ["", "Havuzlanmış EKK\nPWT 5, 1960–85", "Havuzlanmış EKK\nPWT 11, 1973–2023", "Sabit Etkiler\nPWT 5, 1960–85", "Sabit Etkiler\nPWT 11, 1973–2023"],
    ["ln(Başlangıç GSYH)", cell(OLS, "ln_gdp0", K), cell(OLS, "ln_gdp0", S), cell(FE, "ln_gdp0", K), cell(FE, "ln_gdp0", S)],
    ["Yatırım / tasarruf oranı", cell(OLS, "investment", K), cell(OLS, "investment", S), cell(FE, "investment", K), cell(FE, "investment", S)],
    ["Nüfus artışı", cell(OLS, "pop_growth", K), cell(OLS, "pop_growth", S), cell(FE, "pop_growth", K), cell(FE, "pop_growth", S)],
    ["N × T", `${K.data.N} × ${K.data.T}`, `${N} × ${TT}`, `${K.data.N} × ${K.data.T}`, `${N} × ${TT}`],
    ["Hausman", "", "", `χ²(${K.tests.hausman.df}) = ${num(K.tests.hausman.statistic, 1)}`, `χ²(${TESTS.hausman.df}) = ${num(TESTS.hausman.statistic, 1)}`],
  ], { x: ML, y: 1.6, w: CW, colW: [2.9, 2.3, 2.3, 2.3, 2.333], rowH: [0.75, 0.55, 0.55, 0.55, 0.5, 0.5], fontSize: 15, boldFirstColumn: true, align: ["left", "center", "center", "center", "center"] });
  text(s, "PWT 5'te tasarruf oranı (Summers ve Heston, 1991), PWT 11'de yatırımın GSYH payı (Feenstra vd., 2015) kullanıldı. Yeni modelde ayrıca beşeri sermaye ve denize kıyısız göstergesi var; tablo yalnızca ortak değişkenleri gösterir. Kaynak: kendi hesaplamalarımız.", { x: ML, y: 5.08, w: CW, h: 0.52, fontSize: 11, color: MID });
  const cards = [
    ["Benzerlik", "Başlangıç geliri katsayısı her iki panelde negatif. Yatırım ve tasarruf katsayıları pozitif."],
    ["Katsayı farkı", `FE yakınsama katsayısı eski veride ${num(coef(FE, "ln_gdp0", K).estimate)}, yeni veride ${num(coef(FE, "ln_gdp0").estimate)}. Yeni panelde nüfus artışı katsayısı sıfıra yakın.`],
    ["Karşılaştırma kapsamı", "Dönemler, ülke grupları, değişken tanımları ve panel uzunluğu birlikte değişiyor."],
  ];
  const w = 3.9, gap = (CW - 3 * w) / 2;
  cards.forEach(([name, description], i) => {
    const x = ML + i * (w + gap), y = 5.65;
    card(s, x, y, w, 1.25);
    text(s, name, { x: x + 0.2, y: y + 0.08, w: w - 0.4, h: 0.35, fontSize: 16, bold: true, fontFace: HEAD });
    text(s, description, { x: x + 0.2, y: y + 0.43, w: w - 0.4, h: 0.8, fontSize: 13, color: DARK });
  });
}

// ================================================================= 21. PANEL LENGTH
{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Güncel tartışma" });
  slideHeader(s,"Güncel tartışma");
  title(s, "Panel uzadıkça ne değişiyor?");
  image(s, FIGURE("06_panel_length.png"), ML, 1.6, 7.9, 4.0, "Sabit etkiler katsayısının panel uzunluğuna göre değişimi");
  const effect = S.panel_length_effect;
  const first = effect[0], last = effect[effect.length - 1];
  card(s, 8.75, 1.6, 3.983, 5.3);
  text(s, paragraphs([
    `Aynı ${N} ülke; panel 1973'ten başlayıp her adımda bir dönem uzatılıyor.`,
    `T = ${first.T} iken FE katsayısı ${num(first.estimate)}, T = ${last.T} iken ${num(last.estimate)}.`,
    "Nickell yanlılığı 1/T ile küçülür (Nickell, 1981); katsayının sıfıra doğru gelmesi bununla uyumlu.",
    "Ancak her adımda yeni yıllar da ekleniyor. Bu grafik yanlılığın kanıtı değil, işareti.",
  ], { fontSize: 16 }, { ...BULLET, paraSpaceAfter: 12 }), { x: 8.95, y: 1.8, w: 3.6, h: 5.0 });
  card(s, ML, 5.75, 7.9, 1.15, { fill: INK, line: INK });
  text(s, "Panel uzarken kapsanan yıllar da değişiyor. Sabit etkilerin ima ettiği yarılanma süresi, dinamik panel yanlılığına duyarlı bir tahmindir.", { x: ML + 0.3, y: 5.75, w: 7.3, h: 1.15, fontSize: 16, color: WHITE, valign: "middle" });
}

// ================================================================= 22. MACHINE LEARNING: ALGORITHMS
{
  pres.addSection({ title: "Makine öğrenmesi" });
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Makine öğrenmesi" });
  slideHeader(s, "Makine öğrenmesi");
  title(s, "Üç ağaç tabanlı büyüme modeli");
  text(s, `PWT 11.0 panelinde ${N} ülkenin büyüme oranları ve ülke ortalamasından sapmaları tahmin edildi.`,
    { x: ML, y: 1.55, w: CW, h: 0.6, fontSize: 20, color: DARK });
  const grids = S.ml.grids;
  const modelLabel = (key) => [{ text: ML_NAMES[key], options: { bold: true, color: pptColor(THEME.models[key]) } }];
  const rows = [
    ["Model", "Ağaçlar nasıl kullanılır?", "Bu çalışmada ayarlanan değerler"],
    [modelLabel("random_forest"), "Yeniden örneklenen verilerle 500 ağaç eğitilir. Ağaçların tahminleri ortalanır.",
      `Bölünmede denenen değişken oranları %${grids.random_forest.max_features.map((v) => v * 100).join(", %")}. Yaprak alt sınırı ${grids.random_forest.min_samples_leaf.join(", ")} gözlem.`],
    [modelLabel("xgboost"), "Ağaçlar sırayla eklenir. Her ağaç önceki topluluğun tahmin kaybını azaltır.",
      `Ağaç sayısı ${grids.xgboost.n_estimators.join(" veya ")}. Azami derinlik ${grids.xgboost.max_depth.join(" veya ")}. Öğrenme hızı ve çocuk düğüm ağırlığı da tarandı.`],
    [modelLabel("lightgbm"), "Gradyan artırmada sıradaki bölünme, kaybı en çok azaltacak yaprakta yapılır.",
      `Yaprak üst sınırı ${grids.lightgbm.num_leaves.join(" veya ")}. Yaprak alt sınırı ${grids.lightgbm.min_child_samples.join(" veya ")} gözlem. Ağaç sayısı ve öğrenme hızı da tarandı.`],
  ];
  table(s, rows, { x: ML, y: 2.2, w: CW, colW: [2.2, 4.95, CW - 7.15],
    rowH: [0.55, 1.08, 1.08, 1.08], fontSize: 17, boldFirstColumn: true });
  text(s, "Üç model aynı test ülkelerinde karşılaştırıldı. Izgaradaki ayarlar her eğitim katında yeniden seçildi.",
    { x: ML, y: 6.24, w: CW, h: 0.55, fontSize: 18, bold: true, color: DARK });
}

// ================================================================= 23. MACHINE LEARNING: VALIDATION DESIGN
{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Makine öğrenmesi" });
  slideHeader(s, "Makine öğrenmesi");
  title(s, "Panel veriye uygun doğrulama");
  const folds = S.ml.outer_folds;
  text(s, `Ülkeye göre gruplanmış ${folds} katlı çapraz doğrulama`, { x: ML, y: 1.6, w: 6.7, h: 0.4, fontSize: 18, bold: true, fontFace: HEAD });
  const x0 = ML + 0.85, bw = (6.6 - 0.85 - (folds - 1) * 0.08) / folds, rh = 0.5;
  for (let g = 0; g < folds; g++)
    text(s, `${g + 1}. grup`, { x: x0 + g * (bw + 0.08), y: 2.05, w: bw, h: 0.3, fontSize: 12, color: MID, align: "center" });
  for (let r = 0; r < folds; r++) {
    const y = 2.4 + r * (rh + 0.1);
    text(s, `Tur ${r + 1}`, { x: ML, y, w: 0.8, h: rh, fontSize: 14, bold: true, valign: "middle" });
    for (let g = 0; g < folds; g++) {
      const test = g === r;
      s.addShape(pres.ShapeType.rect, { x: x0 + g * (bw + 0.08), y, w: bw, h: rh, fill: { color: test ? ACCENT : CARD }, line: { color: test ? ACCENT : SOFT, width: 1 }, objectName: test ? "Test fold" : "Training fold" });
      text(s, test ? "Test" : "Eğitim", { x: x0 + g * (bw + 0.08), y, w: bw, h: rh, fontSize: 13, bold: test, color: test ? WHITE : DARK, align: "center", valign: "middle" });
    }
  }
  text(s, `Her grupta ${Math.floor(N / folds)}–${Math.ceil(N / folds)} ülke ve bu ülkelerin ${TT} dönemi var. Hiperparametreler yalnızca eğitim ülkelerinde, ${S.ml.inner_folds} katlı iç çapraz doğrulamayla seçildi (iç içe doğrulama; Varma ve Simon, 2006).`, { x: ML, y: 5.45, w: 6.6, h: 0.55, fontSize: 12, color: MID });
  const tasks = [
    ["Düzey görevi", "Hedef büyüme oranıdır. Yatırım ve nüfus artışı, büyümenin ölçüldüğü döneme aittir.", "Doğrusal model · Havuzlanmış EKK"],
    ["Ülke içi görevi", "Büyüme ve zamanla değişen girdiler, her ülkenin bütün dönemlerinden hesaplanan ortalamaya göre merkezlenir.", "Doğrusal model · Ülke içi EKK (FE)"],
  ];
  tasks.forEach(([name, description, benchmark], i) => {
    const x = 7.45, y = 1.6 + i * 2.17, w = ML + CW - 7.45;
    card(s, x, y, w, 2.0);
    text(s, name, { x: x + 0.25, y: y + 0.15, w: w - 0.5, h: 0.4, fontSize: 19, bold: true, fontFace: HEAD });
    text(s, description, { x: x + 0.25, y: y + 0.6, w: w - 0.5, h: 0.95, fontSize: 14, color: DARK });
    text(s, benchmark, { x: x + 0.25, y: y + 1.55, w: w - 0.5, h: 0.35, fontSize: 14, bold: true });
  });
  card(s, ML, 6.05, CW, 0.8, { fill: INK, line: INK });
  text(s, "Test ülkelerinin tüm dönemleri eğitim dışında kalır. Değerlendirme, gözlenmiş dönemlerde geriye dönük tahmin başarısını ölçer.", { x: ML + 0.3, y: 6.05, w: CW - 0.6, h: 0.8, fontSize: 16, color: WHITE, valign: "middle" });
}

// ================================================================= 24–26. MACHINE LEARNING: INDIVIDUAL MODEL RESULTS
{
  const descriptions = {
    random_forest: "Ayrı ağaçların ortalaması · rastgele gözlem ve değişken örnekleri",
    xgboost: "Sıralı gradyan artırma · ağaç derinliği iç doğrulamada seçildi",
    lightgbm: "Yaprak bazlı gradyan artırma · yaprak sınırları iç doğrulamada seçildi",
  };
  ML_KEYS.forEach((model, index) => {
    const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Makine öğrenmesi" });
    const name = ML_NAMES[model];
    const within = perf("within", model);
    const level = perf("level", model);
    const delta = within.r2 - perf("within", LINEAR.within).r2;
    slideHeader(s, "Makine öğrenmesi");
    title(s, name, pptColor(THEME.models[model]));
    text(s, descriptions[model], { x: ML, y: 1.49, w: CW, h: 0.4, fontSize: 19, color: DARK });
    image(s, FIGURE(`${14 + index}_ml_${model}.png`), ML, 1.99, CW, 3.92,
      `${name} için gerçekleşen ve tahmin edilen büyüme sapmaları. Test ülkelerinin dağılımı ve Türkiye'nin dönem serisi.`);
    text(s, `**Ülke içi**   R² ${num(within.r2, 3)}   ·   RMSE ${num(within.rmse, 3)} yüzde puan   ·   EKK'ye göre ΔR² ${signed(delta, 3)}`,
      { x: ML, y: 6.04, w: CW, h: 0.36, fontSize: 20, color: INK });
    text(s, `**Düzey R²** ${num(level.r2, 3)}   ·   **Ülke içi test grupları** ${wins("within", model)}/${S.ml.outer_folds} grupta EKK'den yüksek R²`,
      { x: ML, y: 6.50, w: CW, h: 0.36, fontSize: 17, color: DARK });
  });
}

// ================================================================= 27. MACHINE LEARNING: PREDICTIVE PERFORMANCE
{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Makine öğrenmesi" });
  slideHeader(s, "Makine öğrenmesi");
  title(s, "Üç modelin test başarısı");
  text(s, `Her model ve görev için ${thousands(OBS)} test tahmini birleştirildi. RMSE yüzde puan cinsindendir.`,
    { x: ML, y: 1.60, w: CW, h: 0.43, fontSize: 19, color: DARK });
  const pairs = [
    ["Doğrusal EKK", null, LINEAR.level, LINEAR.within],
    ...ML_KEYS.map((key) => [ML_NAMES[key], key, key, key]),
  ];
  const level = pairs.map(([, , key]) => perf("level", key));
  const within = pairs.map(([, , , key]) => perf("within", key));
  const highlight = (value, best) => value === best ? `**${num(value, 3)}**` : num(value, 3);
  const rows = [["Model", "Düzey R²", "Düzey RMSE", "Ülke içi R²", "Ülke içi RMSE"]];
  pairs.forEach(([name, modelKey], i) => {
    const label = modelKey ? [{ text: name, options: { bold: true, color: pptColor(THEME.models[modelKey]) } }] : name;
    rows.push([label,
      highlight(level[i].r2, Math.max(...level.map((p) => p.r2))),
      highlight(level[i].rmse, Math.min(...level.map((p) => p.rmse))),
      highlight(within[i].r2, Math.max(...within.map((p) => p.r2))),
      highlight(within[i].rmse, Math.min(...within.map((p) => p.rmse))),
    ]);
  });
  table(s, rows, { x: ML, y: 2.16, w: CW, colW: [2.8, 2.1, 2.3, 2.3, CW - 9.5],
    rowH: [0.58, 0.67, 0.67, 0.67, 0.67], fontSize: 19,
    boldFirstColumn: true, align: ["left", "center", "center", "center", "center"] });
  text(s, "Doğrusal karşılaştırma, düzeyde havuzlanmış EKK ve ülke içinde ortalamadan arındırılmış EKK'dir.",
    { x: ML, y: 5.66, w: CW, h: 0.44, fontSize: 16, color: MID });
  text(s, `**${ML_NAMES[bestWithin]}** ülke içi görevde en yüksek R²'ye sahip. Kazancın belirsizliği ve katlara dağılımı sonraki slaytlarda gösteriliyor.`,
    { x: ML, y: 6.2, w: CW, h: 0.57, fontSize: 19, color: DARK });
}

// ================================================================= 28. MACHINE LEARNING: TRAINING VS TEST
{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Makine öğrenmesi" });
  slideHeader(s, "Makine öğrenmesi");
  title(s, "Eğitim ve test başarısı");
  text(s, `**Eğitim:** modelin eğitildiği ülkelerdeki uyum (${S.ml.outer_folds} katın ortalaması)   ·   **Test:** eğitimde hiç kullanılmayan ülkeler`,
    { x: ML, y: 1.58, w: CW, h: 0.5, fontSize: 17, color: DARK });
  const w = 5.92, gap = CW - 2 * w;
  [["level", "Düzey görevi"], ["within", "Ülke içi görevi"]].forEach(([task, label], i) => {
    const x = ML + i * (w + gap);
    text(s, label, { x, y: 2.17, w, h: 0.4, fontSize: 19, bold: true, fontFace: HEAD });
    const rows = [["Model", "Eğitim\nR²", "Test\nR²", "Eğitim\nRMSE", "Test\nRMSE"]];
    [LINEAR[task], ...ML_KEYS].forEach((key) => {
      const p = perf(task, key);
      const label = key in ML_NAMES
        ? [{ text: ML_NAMES[key], options: { bold: true, color: pptColor(THEME.models[key]) } }]
        : "Doğrusal EKK";
      rows.push([label, num(p.train_r2, 3), `**${num(p.r2, 3)}**`, num(p.train_rmse, 3), `**${num(p.rmse, 3)}**`]);
    });
    table(s, rows, { x, y: 2.62, w, colW: [1.84, 1.02, 1.02, 1.02, 1.02],
      rowH: [0.7, 0.56, 0.56, 0.56, 0.56], fontSize: 16,
      boldFirstColumn: true, align: ["left", "center", "center", "center", "center"] });
  });
  text(s, `RMSE yüzde puan cinsindendir. Test değerleri önceki slayttaki ${thousands(OBS)} birleştirilmiş test tahminine aittir.`,
    { x: ML, y: 5.66, w: CW, h: 0.36, fontSize: 14, color: MID });
  const range = (values) => `${num(Math.min(...values), 2)}–${num(Math.max(...values), 2)}`;
  const trees = ML_KEYS.map((key) => perf("within", key));
  const fe = perf("within", LINEAR.within);
  const treesAhead = trees.every((p) => p.r2 > fe.r2);
  card(s, ML, 6.12, CW, 0.8, { fill: INK, line: INK });
  text(s, `**Ülke içi:** ağaç modellerinde eğitim R² ${range(trees.map((p) => p.train_r2))}, test R² ${range(trees.map((p) => p.r2))}; EKK'de ${num(fe.train_r2, 2)} → ${num(fe.r2, 2)}. Ağaçlar eğitim verisine daha sıkı uyuyor${treesAhead ? ", ancak testte yine EKK'nin önünde" : ""}.`,
    { x: ML + 0.3, y: 6.12, w: CW - 0.6, h: 0.8, fontSize: 16, color: WHITE, valign: "middle" });
}

// ================================================================= 29. MACHINE LEARNING: RMSE AND MAE
const INF = Object.fromEntries(RESULT.pwt11.ml_inference.rows.map((r) => [`${r.task}:${r.model}`, r]));
{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Makine öğrenmesi" });
  slideHeader(s, "Makine öğrenmesi");
  title(s, "Tahmin hatası: RMSE ve MAE");
  image(s, FIGURE("19_ml_rmse_mae.png"), ML, 1.55, CW, 4.45,
    "Düzey ve ülke içi görevlerinde modellerin RMSE (%95 küme bootstrap aralığı) ve MAE karşılaştırması");
  const rf = perf("within", bestWithin);
  const fe = perf("within", LINEAR.within);
  card(s, ML, 6.12, CW, 0.8, { fill: INK, line: INK });
  text(s, `**Ülke içi hata:** ${ML_NAMES[bestWithin]} hem RMSE'yi (${num(fe.rmse, 3)} → ${num(rf.rmse, 3)}) hem MAE'yi (${num(fe.mae, 3)} → ${num(rf.mae, 3)}) düşürüyor; ancak %95 bootstrap aralıkları geniş ölçüde örtüşüyor.`,
    { x: ML + 0.3, y: 6.12, w: CW - 0.6, h: 0.8, fontSize: 15.5, color: WHITE, valign: "middle" });
}

// ================================================================= 30. MACHINE LEARNING: STATISTICAL TEST
{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Makine öğrenmesi" });
  slideHeader(s, "Makine öğrenmesi");
  title(s, "Fark istatistiksel olarak anlamlı mı?");
  image(s, FIGURE("12_ml_inference.png"), ML, 1.55, CW, 4.45, "Ağaç modellerinin doğrusal modele göre R² kazancı: bootstrap dağılımı, güven aralığı ve p değerleri");
  const rf = INF[`within:${bestWithin}`];
  card(s, ML, 6.12, CW, 0.8, { fill: INK, line: INK });
  text(s, `**${ML_NAMES[bestWithin]} · ülke içi:** ΔR² ${signed(rf.delta_r2, 3)}, %95 küme bootstrap aralığı [${signed(rf.delta_r2_lo, 3)}, ${signed(rf.delta_r2_hi, 3)}]. Kare hata farkı testinde Holm düzeltilmiş p = ${pValue(rf.p_holm)}.`,
    { x: ML + 0.3, y: 6.12, w: CW - 0.6, h: 0.8, fontSize: 16, color: WHITE, valign: "middle" });
}

// ================================================================= 31. MACHINE LEARNING: FOLD-LEVEL COMPARISON
{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Makine öğrenmesi" });
  slideHeader(s, "Makine öğrenmesi");
  title(s, "Beş test grubunda tutarlılık");
  image(s, FIGURE("13_ml_folds.png"), ML, 1.55, CW, 4.45, "Her test grubunda doğrusal model ile ağaç modellerinin R² değerleri");
  const F = S.ml.outer_folds;
  const cards = [
    ["random_forest", `Ülke içinde ${wins("within", "random_forest")}/${F}, düzeyde ${wins("level", "random_forest")}/${F} grupta doğrusal modelden iyi. En tutarlı model.`],
    ["lightgbm", `Ülke içinde ${wins("within", "lightgbm")}/${F}, düzeyde ${wins("level", "lightgbm")}/${F}. Kazanç ülke içi görevde belirgin.`],
    ["xgboost", `Ülke içinde ${wins("within", "xgboost")}/${F}, düzeyde yalnızca ${wins("level", "xgboost")}/${F}. Düzey görevinde doğrusal modelin gerisinde.`],
  ];
  const w = 3.9, gap = (CW - 3 * w) / 2;
  cards.forEach(([key, description], i) => {
    const x = ML + i * (w + gap), y = 6.12;
    const color = pptColor(THEME.models[key]);
    card(s, x, y, w, 0.8);
    s.addShape(pres.ShapeType.rect, { x, y, w: 0.08, h: 0.8, fill: { color }, line: { color }, objectName: "Accent bar" });
    text(s, [
      { text: `${ML_NAMES[key]}: `, options: { bold: true, color } },
      { text: description, options: { color: DARK } },
    ], { x: x + 0.22, y, w: w - 0.38, h: 0.8, fontSize: 12.5, valign: "middle" });
  });
}

// ================================================================= 32. MACHINE LEARNING: ERRORS BY OBSERVED GROWTH
{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Makine öğrenmesi" });
  slideHeader(s, "Makine öğrenmesi");
  title(s, "Tahmin hatası büyüme dilimlerine göre");
  text(s, `Test ülkelerindeki ${thousands(OBS)} gözlem, gerçekleşen ülke içi büyüme sapmasına göre beş dilime ayrıldı.`,
    { x: ML, y: 1.53, w: CW, h: 0.43, fontSize: 17, color: DARK });
  image(s, FIGURE("17_ml_errors_by_growth.png"), ML, 2.02, CW, 4.02,
    "Gerçekleşen büyüme sapmasının beş diliminde Random Forest, XGBoost ve LightGBM için ortalama hata ve ortalama mutlak hata.");
  text(s, "Üç model de en düşük dilimde gerçekleşenin üzerinde, en yüksek dilimde gerçekleşenin altında tahmin verdi. Mutlak hata iki uçta daha büyük.",
    { x: ML, y: 6.21, w: CW, h: 0.66, fontSize: 18, bold: true, color: DARK });
}

// ================================================================= 33. MACHINE LEARNING: TURKEY MODEL COMPARISON
{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Makine öğrenmesi" });
  slideHeader(s, "Makine öğrenmesi");
  title(s, "Türkiye'de tüm modellerin karşılaştırması");
  image(s, FIGURE("20_ml_turkey_comparison.png"), ML, 1.55, CW, 4.45,
    "Türkiye için düzey ve ülke içi görevlerinde gerçekleşen büyüme ile doğrusal ve ağaç modellerinin tahminleri");
  card(s, ML, 6.12, CW, 0.8, { fill: INK, line: INK });
  text(s, "Üç ağaç modeli de Türkiye'de **2003–08** sıçramasını yakalıyor; ancak **1978–83**, **1998–03** ve **2018–23** gibi şok/kriz dönemlerinde doğrusal EKK ile benzer biçimde ortalamaya yakınsıyor.",
    { x: ML + 0.3, y: 6.12, w: CW - 0.6, h: 0.8, fontSize: 15.5, color: WHITE, valign: "middle" });
}

// ================================================================= 34. MACHINE LEARNING: FEATURE IMPORTANCE
{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Makine öğrenmesi" });
  slideHeader(s, "Makine öğrenmesi");
  title(s, "Hangi değişken önemli?");
  image(s, FIGURE("10_ml_importance.png"), ML, 1.6, 8.2, 3.85, "Permütasyon önemi: düzey ve ülke içi görevlerde değişkenlerin önemi");
  const imp = (task, f) => ML_KEYS.map((m) => MLT[task].importance[m][f]);
  const levelAll = Object.keys(MLT.level.importance.random_forest).filter((f) => f !== "landlocked").flatMap((f) => imp("level", f));
  const gdp = imp("within", "ln_gdp0");
  const second = Math.max(...Object.keys(MLT.within.importance.random_forest).filter((f) => f !== "ln_gdp0").flatMap((f) => imp("within", f)));
  card(s, 9.0, 1.6, 3.733, 5.3);
  text(s, paragraphs([
    "**Permütasyon önemi:** bir değişken test ülkelerinde karıştırılınca hata (RMSE) ne kadar artıyor?",
    `**Düzey:** denize kıyısızlık dışındaki girdiler karıştırıldığında RMSE ${num(Math.min(...levelAll))}–${num(Math.max(...levelAll))} puan artıyor.`,
    `**Ülke içi:** başlangıç geliri açık ara önde (${num(Math.min(...gdp))}–${num(Math.max(...gdp))} puan); en yakın rakibi en fazla ${num(second)}.`,
    "**Nüfus artışı:** üç ağaç modelinde de ülke içi RMSE'ye katkısı düşük.",
  ], { fontSize: 15 }, { ...BULLET, paraSpaceAfter: 10 }), { x: 9.2, y: 1.8, w: 3.35, h: 5.0 });
  card(s, ML, 5.6, 8.2, 1.3, { fill: INK, line: INK });
  text(s, "Test ülkelerinde başlangıç geliri karıştırıldığında ülke içi tahmin hatası üç modelde de en çok artıyor. Bu ölçü modellerin girdiye ne kadar dayandığını gösterir.", { x: ML + 0.3, y: 5.6, w: 7.6, h: 1.3, fontSize: 16, color: WHITE, valign: "middle" });
}

// ================================================================= 35. MACHINE LEARNING: PARTIAL DEPENDENCE (INITIAL INCOME)
{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Makine öğrenmesi" });
  slideHeader(s, "Makine öğrenmesi");
  title(s, "Başlangıç geliri ve kısmi bağımlılık");
  image(s, FIGURE("11_ml_partial_dependence.png"), ML, 1.6, 8.2, 3.85, "Başlangıç gelirinin kısmi bağımlılık eğrileri ve doğrusal modelin eğimi");
  const pdSlope = (task, m) => MLT[task].partial_dependence[m].ln_gdp0.slope;
  const rows = [["Eğim", "Düzey", "Ülke içi"], ["Doğrusal model", num(MLT.level.linear_slopes.ln_gdp0), num(MLT.within.linear_slopes.ln_gdp0)]];
  ML_KEYS.forEach((m) => rows.push([[{ text: ML_NAMES[m], options: { bold: true, color: pptColor(THEME.models[m]) } }], num(pdSlope("level", m)), num(pdSlope("within", m))]));
  table(s, rows, { x: 9.0, y: 1.6, w: 3.733, colW: [1.65, 0.95, 1.133], rowH: Array(5).fill(0.4), fontSize: 13, boldFirstColumn: true, align: ["left", "center", "center"], cellMargin: [0.02, 0.08, 0.02, 0.08] });
  card(s, 9.0, 3.75, 3.733, 3.15);
  text(s, paragraphs([
    "**Düzey:** ağaç eğrilerinin eğimi hafif negatif.",
    "**Ülke içi:** üç eğri de daha belirgin biçimde aşağı yönlü.",
    "**Yorum:** örüntü koşullu yakınsamayla uyumlu. Eğimler model tahminlerini özetliyor.",
  ], { fontSize: 14 }, { ...BULLET, paraSpaceAfter: 8 }), { x: 9.2, y: 3.9, w: 3.35, h: 2.9 });
  card(s, ML, 5.6, 8.2, 1.3, { fill: INK, line: INK });
  text(s, "Üç ağaç modelinde de başlangıç geliri aynı ızgarada değiştirilip tahminler tüm örneklem üzerinde ortalandı. Tablodaki ağaç eğimleri bu eğrilere uydurulan doğrulardan geliyor.", { x: ML + 0.3, y: 5.6, w: 7.6, h: 1.3, fontSize: 15, color: WHITE, valign: "middle" });
}

// ================================================================= 36. MACHINE LEARNING: PARTIAL DEPENDENCE (INVESTMENT)
{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Makine öğrenmesi" });
  slideHeader(s, "Makine öğrenmesi");
  title(s, "Yatırım oranı ve kısmi bağımlılık");
  image(s, FIGURE("18_ml_investment_pdp.png"), ML, 1.6, 8.2, 3.85, "Yatırım oranının kısmi bağımlılık eğrileri ve doğrusal modelin eğimi");
  const pdSlope = (task, m) => MLT[task].partial_dependence[m].investment.slope;
  const invSlopes = ["level", "within"].flatMap((t) => ML_KEYS.map((m) => pdSlope(t, m)));
  const rows = [["Eğim", "Düzey", "Ülke içi"], ["Doğrusal model", num(MLT.level.linear_slopes.investment), num(MLT.within.linear_slopes.investment)]];
  ML_KEYS.forEach((m) => rows.push([[{ text: ML_NAMES[m], options: { bold: true, color: pptColor(THEME.models[m]) } }], num(pdSlope("level", m)), num(pdSlope("within", m))]));
  table(s, rows, { x: 9.0, y: 1.6, w: 3.733, colW: [1.65, 0.95, 1.133], rowH: Array(5).fill(0.4), fontSize: 13, boldFirstColumn: true, align: ["left", "center", "center"], cellMargin: [0.02, 0.08, 0.02, 0.08] });
  card(s, 9.0, 3.75, 3.733, 3.15);
  text(s, paragraphs([
    "**Düzey ve ülke içi:** üç ağaç modelinde de yatırım oranı arttıkça beklenen büyüme artıyor.",
    `**Eğimler:** doğrusal EKK ile aynı yönde (${num(Math.min(...invSlopes))}–${num(Math.max(...invSlopes))}); ancak uç bölgelerde basamaklı / doygunlaşan bir yapı var.`,
    "**Solow uyumu:** sermaye birikiminin pozitif katkısı doğrusal olmayan modellerde de korunuyor.",
  ], { fontSize: 13.5 }, { ...BULLET, paraSpaceAfter: 7 }), { x: 9.2, y: 3.9, w: 3.35, h: 2.9 });
  card(s, ML, 5.6, 8.2, 1.3, { fill: INK, line: INK });
  text(s, "Yatırım oranı tek başına doğrusal eğime yakın bir artış gösteriyor. Peki başlangıç geliri ile birlikte nasıl etkileşiyor? Sonraki slayt iki değişkenli ortak etkiyi inceliyor.", { x: ML + 0.3, y: 5.6, w: 7.6, h: 1.3, fontSize: 15, color: WHITE, valign: "middle" });
}

// ================================================================= 37. MACHINE LEARNING: 2D INTERACTION
{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Makine öğrenmesi" });
  slideHeader(s, "Makine öğrenmesi");
  title(s, "Ortak etki: Başlangıç geliri × Yatırım oranı");
  image(s, FIGURE("21_ml_interaction_2d.png"), ML, 1.55, CW, 4.45,
    "Ülke içi görevde Random Forest, XGBoost ve LightGBM için başlangıç geliri ve yatırım oranının iki boyutlu kısmi bağımlılık yüzeyi");
  card(s, ML, 6.12, CW, 0.8, { fill: INK, line: INK });
  text(s, "Doğrusal FE modeli paralel düz çizgiler varsayar. Ağaç modelleri ise **düşük başlangıç geliri + yüksek yatırım** bölgesinde (sol üst, mavi) daha güçlü pozitif büyüme sapması, yüksek gelir + düşük yatırımda (sağ alt, kiremit) belirgin yavaşlama yakalıyor.",
    { x: ML + 0.3, y: 6.12, w: CW - 0.6, h: 0.8, fontSize: 15, color: WHITE, valign: "middle" });
}

// ================================================================= 38. TURKEY
{
  pres.addSection({ title: "Türkiye ve sonuç" });
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Türkiye ve sonuç" });
  slideHeader(s,"Türkiye");
  title(s, "Türkiye: gerçekleşen büyüme ve model");
  image(s, FIGURE("07_turkey.png"), ML, 1.6, 8.0, 3.85, "Türkiye için gerçekleşen büyüme ve sabit etkiler modelinin uyum değeri");
  const rows = [["Dönem", ...TUR.periods.map((p) => p.period_label.slice(2))], ["Fark (puan)", ...TUR.periods.map((p) => signed(p.residual, 1))]];
  table(s, rows, { x: ML, y: 5.6, w: 8.0, colW: [1.3, ...Array(10).fill(0.67)], rowH: [0.5, 0.55], fontSize: 12, boldFirstColumn: true, align: ["left", ...Array(10).fill("center")], cellMargin: [0.02, 0.03, 0.02, 0.05] });
  text(s, "Fark: gerçekleşen büyüme − model değeri. Kaynak: PWT 11.0 (Feenstra vd., 2015), kendi hesaplamalarımız.", { x: ML, y: 6.68, w: 8.0, h: 0.3, fontSize: 11, color: MID });
  const byPeriod = (p) => TUR.periods.find((x) => x.period === p);
  const p78 = byPeriod(1978), p98 = byPeriod(1998), p18 = byPeriod(2018);
  card(s, 8.85, 1.6, 3.883, 5.3);
  text(s, paragraphs([
    `1973–2023 ortalama büyüme: Türkiye %${num(TUR.mean_growth)}, ${N} ülke %${num(TUR.sample_mean_growth)}.`,
    `Ülke sabit etkisinde Türkiye ${N} ülke içinde ${TUR.fixed_effect_rank}. sırada.`,
    `Kriz dönemlerinde büyüme modelin altında kalıyor: 1978–83 (${signed(p78.residual, 1)}) ve 1998–03 (${signed(p98.residual, 1)}).`,
    `2018–23'te gerçekleşen büyüme, modelin uyum değerinden ${num(p18.residual, 1)} puan yüksek.`,
  ], { fontSize: 15 }, { ...BULLET, paraSpaceAfter: 11 }), { x: 9.05, y: 1.8, w: 3.5, h: 5.0 });
}

// ================================================================= 39. LIMITATIONS
{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Türkiye ve sonuç" });
  slideHeader(s,"Sonuç");
  title(s, "Sınırlılıklar ve dikkat noktaları");
  const boxes = [
    ["Dinamik yapı", `Başlangıç geliri, gelir düzeyi denkleminin gecikmeli bağımlı değişkenidir. T = ${TT} dönemli panelde FE tahmini Nickell yanlılığına duyarlıdır (Nickell, 1981).`],
    ["Örneklem ve ölçüm", `Dengeli panel için 1973'ten beri verisi olan ${N} ülke alındı; 1990 sonrası verisi başlayanlar dışarıda. Gelirdeki ölçüm hatası ve PWT revizyonları da tahminleri etkileyebilir.`],
    ["Nedensellik", "Katsayılar ve kısmi bağımlılık eğimleri koşullu ilişki gösterir, nedensel etki değil. Yatırım büyümeyi etkilediği kadar büyümeden de etkilenir: ters nedensellik (Wooldridge, 2010)."],
    ["Tahmin kapsamı", "Makine öğrenmesi skorları gözlenmiş dönemlere ait. Gelecek dönem tahmini için zamana göre ayrılmış bir test ve önceden bilinen girdiler gerekir."],
  ];
  const w = 5.95, h = 2.5, gap = 0.233;
  boxes.forEach(([name, description], i) => {
    const x = ML + (i % 2) * (w + gap), y = 1.65 + Math.floor(i / 2) * (h + 0.2);
    card(s, x, y, w, h);
    circle(s, x + 0.25, y + 0.25, 0.55, String(i + 1), { size: 20 });
    text(s, name, { x: x + 1.0, y: y + 0.25, w: w - 1.2, h: 0.55, fontSize: 21, bold: true, fontFace: HEAD, valign: "middle" });
    text(s, description, { x: x + 0.3, y: y + 0.95, w: w - 0.6, h: 1.45, fontSize: 17, color: DARK });
  });
}

// ================================================================= 40. CONCLUSION
{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Türkiye ve sonuç" });
  slideHeader(s,"Sonuç");
  title(s, "Sonuç ve çıkarımlar");
  const speed = S.convergence_speed;
  const b = S.bivariate_slopes;
  const slopes11 = Object.values(S.cross_section_slopes), slopes5 = Object.values(K.cross_section_slopes);
  const points = [
    "**Cevap.** Ülkeler bir arada ele alındığında gelir ile büyüme arasındaki yalın ilişki zayıf. Ülke içindeki negatif eğim koşullu yakınsamayla uyumlu.",
    `**Panel verinin farkı.** Havuzlanmış eğim ${num(b.pooled)}, ülke ortalamaları çıkarılınca ${num(b.within)}. FE katsayısı (${num(coef(FE, "ln_gdp0").estimate)}) havuzlanmış EKK'nin yaklaşık ${Math.round(coef(FE, "ln_gdp0").estimate / coef(OLS, "ln_gdp0").estimate)} katı; yarılanma ${Math.round(speed.pooled.half_life)} yıldan ${Math.round(speed.fe.half_life)} yıla iniyor.`,
    `**Model seçimi.** Hausman ve kümelenmiş Mundlak testleri ülke etkilerinin açıklayıcılarla ilişkili olduğunu gösteriyor: yorum FE'ye dayanıyor. ${Math.round(speed.fe.half_life)} yıl, dinamik panel yanlılığına duyarlı bir tahmin.`,
    `**Yatırım.** Ülke içinde yatırım oranı 10 puan yüksekken yıllık büyüme, diğer değişkenler sabitken yaklaşık ${num(10 * coef(FE, "investment").estimate, 1)} puan yüksek.`,
    `**Eski ve yeni veri.** Koşulsuz eğim PWT 5'te pozitif (${slopes5.filter((v) => v > 0).length}/${slopes5.length} dönem), PWT 11.0'da çoğunlukla negatif (${slopes11.filter((v) => v < 0).length}/${slopes11.length} dönem). FE yakınsaması iki veride de var.`,
    `**Makine öğrenmesi.** ${ML_NAMES[bestWithin]} ülke içi R²'yi ${num(perf("within", LINEAR.within).r2, 3)}'den ${num(perf("within", bestWithin).r2, 3)}'e çıkardı. Holm düzeltilmiş p = ${pValue(INF[`within:${bestWithin}`].p_holm)}.`,
  ];
  points.forEach((point, i) => {
    const y = 1.6 + i * 0.88;
    const featured = i < 2;
    card(s, ML, y, CW, 0.78, featured ? { fill: INK, line: INK } : {});
    circle(s, ML + 0.2, y + 0.12, 0.54, String(i + 1), { size: 19, fill: featured ? WHITE : INK, color: featured ? INK : WHITE });
    text(s, runs(point, { fontFace: BODY, fontSize: 16, color: featured ? WHITE : INK }), { x: ML + 0.95, y, w: CW - 1.15, h: 0.78, valign: "middle" });
  });
}

// ================================================================= 41. REFERENCES
{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Türkiye ve sonuç" });
  slideHeader(s,"Sonuç");
  title(s, "Kaynaklar: ekonometri ve veri");
  const left = [
    "Acemoglu, D. ve Molina, C. (2022). Converging to converge? A comment. NBER Macroeconomics Annual, 36.",
    "Arellano, M. ve Bond, S. (1991). Some tests of specification for panel data. Review of Economic Studies, 58(2).",
    "Baltagi, B. H. (2021). Econometric Analysis of Panel Data (6. baskı). Springer.",
    "Blundell, R. ve Bond, S. (1998). Initial conditions and moment restrictions in dynamic panel data models. Journal of Econometrics, 87(1).",
    "Breusch, T. S. ve Pagan, A. R. (1980). The Lagrange multiplier test and its applications to model specification in econometrics. Review of Economic Studies, 47(1).",
    "Feenstra, R. C., Inklaar, R. ve Timmer, M. P. (2015). The next generation of the Penn World Table. American Economic Review, 105(10). Veri: PWT 11.0 (2025).",
    "Greene, W. H. (2018). Econometric Analysis (8. baskı). Pearson.",
    "Hausman, J. A. (1978). Specification tests in econometrics. Econometrica, 46(6).",
  ];
  const right = [
    "Islam, N. (1995). Growth empirics: a panel data approach. Quarterly Journal of Economics, 110(4).",
    "Kremer, M., Willis, J. ve You, Y. (2022). Converging to convergence. NBER Macroeconomics Annual, 36.",
    "Mankiw, N. G., Romer, D. ve Weil, D. N. (1992). A contribution to the empirics of economic growth. Quarterly Journal of Economics, 107(2).",
    "Mundlak, Y. (1978). On the pooling of time series and cross section data. Econometrica, 46(1).",
    "Nickell, S. (1981). Biases in dynamic models with fixed effects. Econometrica, 49(6).",
    "Pesaran, M. H. (2021). General diagnostic tests for cross-sectional dependence in panels. Empirical Economics, 60.",
    "Summers, R. ve Heston, A. (1991). The Penn World Table (Mark 5). Quarterly Journal of Economics, 106(2).",
    "Wooldridge, J. M. (2010). Econometric Analysis of Cross Section and Panel Data (2. baskı). MIT Press.",
  ];
  const w = 5.95;
  card(s, ML, 1.65, w, 5.2);
  card(s, ML + w + 0.233, 1.65, w, 5.2);
  text(s, paragraphs(left, { fontSize: 13 }, { paraSpaceAfter: 6 }), { x: ML + 0.25, y: 1.8, w: w - 0.5, h: 5.0 });
  text(s, paragraphs(right, { fontSize: 13 }, { paraSpaceAfter: 6 }), { x: ML + w + 0.233 + 0.25, y: 1.8, w: w - 0.5, h: 5.0 });
}

// ================================================================= 42. REFERENCES (MACHINE LEARNING)
{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Türkiye ve sonuç" });
  slideHeader(s, "Sonuç");
  title(s, "Kaynaklar: makine öğrenmesi");
  const refs = [
    "Athey, S. ve Imbens, G. W. (2019). Machine learning methods that economists should know about. Annual Review of Economics, 11.",
    "Breiman, L. (2001). Random forests. Machine Learning, 45(1).",
    "Cameron, A. C., Gelbach, J. B. ve Miller, D. L. (2008). Bootstrap-based improvements for inference with clustered errors. Review of Economics and Statistics, 90(3).",
    "Chen, T. ve Guestrin, C. (2016). XGBoost: a scalable tree boosting system. Proceedings of the 22nd ACM SIGKDD International Conference on Knowledge Discovery and Data Mining.",
    "Diebold, F. X. ve Mariano, R. S. (1995). Comparing predictive accuracy. Journal of Business & Economic Statistics, 13(3).",
    "Friedman, J. H. (2001). Greedy function approximation: a gradient boosting machine. Annals of Statistics, 29(5).",
    "Holm, S. (1979). A simple sequentially rejective multiple test procedure. Scandinavian Journal of Statistics, 6(2).",
    "Ke, G., Meng, Q., Finley, T., Wang, T., Chen, W., Ma, W., Ye, Q. ve Liu, T.-Y. (2017). LightGBM: a highly efficient gradient boosting decision tree. Advances in Neural Information Processing Systems, 30.",
    "Mullainathan, S. ve Spiess, J. (2017). Machine learning: an applied econometric approach. Journal of Economic Perspectives, 31(2).",
    "Varma, S. ve Simon, R. (2006). Bias in error estimation when using cross-validation for model selection. BMC Bioinformatics, 7.",
  ];
  card(s, ML, 1.65, CW, 5.2);
  text(s, paragraphs(refs, { fontSize: 15 }, { paraSpaceAfter: 10 }), { x: ML + 0.3, y: 1.85, w: CW - 0.6, h: 4.85 });
}

// ================================================================= 43. CLOSING
{
  const s = pres.addSlide({ masterName: "COVER", sectionTitle: "Türkiye ve sonuç" });
  text(s, "Teşekkürler", { x: ML, y: 2.3, w: 6.6, h: 1.4, fontFace: HEAD, fontSize: 60, bold: true, valign: "middle" });
  text(s, "Sorular ve tartışma", { x: ML, y: 3.9, w: 6.6, h: 0.8, fontSize: 28, color: DARK });
  text(s, "Kod ve veri", { x: ML, y: 5.0, w: 6.6, h: 0.35, fontSize: 15, bold: true, color: MID });
  repoLink(s, { prefix: "", x: ML, y: 5.35, w: 6.6, h: 0.45, fontSize: 18, bold: true, color: INK, align: "left" });
  text(s, "Analiz ve rapor · python src/run_all.py\nPowerPoint · npm run slides", { x: ML, y: 5.85, w: 6.6, h: 0.65, fontSize: 14, color: MID });
  coverGrid(s, 7.5, 0.9);
}

async function writeDeck() {
  const pptx = await pres.write({ outputType: "nodebuffer" });
  const zip = await JSZip.loadAsync(pptx);
  const contentTypes = "[Content_Types].xml";
  const types = await zip.file(contentTypes).async("string");
  // PptxGenJS declares slide masters that it does not always write; drop those entries.
  const cleaned = types.replace(/<Override PartName="\/(ppt\/slideMasters\/slideMaster\d+\.xml)"[^>]*\/>/g,
    (entry, part) => (zip.file(part) ? entry : ""));
  zip.file(contentTypes, cleaned);
  fs.writeFileSync(OUTPUT, await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }));
  console.log("written:", path.relative(ROOT, OUTPUT));
}

writeDeck().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
