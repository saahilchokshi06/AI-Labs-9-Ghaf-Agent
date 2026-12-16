/**
 * Draws a clearly marked sample page for a document this prototype has no real copy of:
 * a passport, an Emirates ID, a license, a contract and so on. Invented data only, no real
 * emblem, logo or layout is copied, and ID numbers show the last 4 characters (bank rule).
 */
export interface SampleDocument {
  code: string; docName: string; customerId: string; lang: "en" | "ar";
  business?: string | null; person?: string | null; country?: string | null;
  issued?: string | null; expires?: string | null;
  /** Show the page out of focus, for a file an officer could not read. */
  blurred?: boolean;
}

export type SampleKind = "passport" | "id" | "certificate" | "tenancy" | "table" | "letter";
export function sampleKind(code: string): SampleKind {
  if (code === "IDO") return "passport";
  if (code === "IDS") return "id";
  if (code === "TL" || code === "CGS" || code === "LIC" || code === "FML") return "certificate";
  if (code === "ADR") return "tenancy";
  if (code === "BNK" || code === "SHR" || code === "FIN") return "table";
  return "letter";
}

const INK = "#16211d", SOFT = "#5f6b64", LINE = "#cfd8d3", GREEN = "#1f4d3a", RED = "#b42318";
const L = {
  en: {
    banner: "DEMO SAMPLE · NOT A REAL DOCUMENT", mark: "SAMPLE", foot: "Invented data for the Ghaf Bank prototype.", number: "Number", issued: "Issued", expires: "Expires", none: "No expiry date",
    name: "Name", nationality: "Nationality", born: "Date of birth", holder: "Holder", passport: "Passport", id: "Resident identity card", business: "Business", manager: "Manager", activity: "Activity",
    activityV: "As registered", country: "Country", landlord: "Landlord", tenant: "Tenant", premises: "Premises", premisesV: "Office 412, Sample Tower, Business Bay", start: "Start date", end: "End date", rent: "Yearly rent",
    signed: "Signature", stamp: "Stamp", page: "Page 1 of 1", seal: "SAMPLE SEAL",
    BNK: [["Date", "Details", "Amount", "Balance"], ["03", "Customer payment", "12,400", "86,210"], ["09", "Supplier payment", "-7,950", "78,260"], ["14", "Office rent", "-9,000", "69,260"], ["21", "Customer payment", "18,300", "87,560"], ["28", "Salaries", "-31,200", "56,360"]],
    SHR: [["Owner", "Shares", "Share of business"], ["$P", "700", "70%"], ["Sample Holding Ltd", "200", "20%"], ["Employee share plan", "100", "10%"]],
    FIN: [["Audited figures (AED)", "This year", "Last year"], ["Revenue", "4,820,000", "4,310,000"], ["Cost of sales", "-2,960,000", "-2,700,000"], ["Operating costs", "-1,240,000", "-1,180,000"], ["Profit", "620,000", "430,000"], ["Total assets", "3,150,000", "2,780,000"]],
    letter: {
      MOA: ["1. The company carries on the business in its trade license.", "2. The share capital is AED 100,000 in 1,000 shares.", "3. The manager runs the company and signs for it.", "4. Profits are shared in line with the shares held.", "5. This version includes every amendment to date."],
      RES: ["The directors met and agreed:", "1. The company may hold an account with Ghaf Bank.", "2. $P may open and operate the account.", "3. $P may sign account documents alone.", "4. This resolution stays in force until it is cancelled."],
      AML: ["1. We check who every customer is before we start.", "2. We watch payments and look into unusual ones.", "3. We keep records for at least five years.", "4. Staff are trained every year.", "5. The board approved this policy."],
      FOD: ["1. The fund invests in listed shares and sukuk.", "2. Units can be sold back once a month.", "3. The fund manager is licensed.", "4. Risks: the value of units can go down.", "5. This is the latest version."],
      SOF: ["1. The starting capital came from the owner's savings.", "2. Income comes from sales to business customers.", "3. Main customers: Sample Retail LLC, Example Stores.", "4. Main suppliers: Demo Imports FZE, Test Goods Ltd.", "5. This statement is true and complete."],
    } as Record<string, string[]>,
  },
  ar: {
    banner: "نموذج تجريبي · ليس مستندًا حقيقيًا", mark: "نموذج", foot: "بيانات خيالية لنموذج بنك الغاف.", number: "الرقم", issued: "تاريخ الإصدار", expires: "تاريخ الانتهاء", none: "بلا تاريخ انتهاء",
    name: "الاسم", nationality: "الجنسية", born: "تاريخ الميلاد", holder: "حامل الوثيقة", passport: "جواز سفر", id: "بطاقة هوية مقيم", business: "الشركة", manager: "المدير", activity: "النشاط",
    activityV: "كما هو مسجل", country: "الدولة", landlord: "المؤجر", tenant: "المستأجر", premises: "العقار", premisesV: "مكتب 412، برج النموذج، الخليج التجاري", start: "تاريخ البداية", end: "تاريخ النهاية", rent: "الإيجار السنوي",
    signed: "التوقيع", stamp: "الختم", page: "صفحة 1 من 1", seal: "ختم نموذجي",
    BNK: [["التاريخ", "البيان", "المبلغ", "الرصيد"], ["03", "دفعة من عميل", "12,400", "86,210"], ["09", "دفعة لمورد", "-7,950", "78,260"], ["14", "إيجار المكتب", "-9,000", "69,260"], ["21", "دفعة من عميل", "18,300", "87,560"], ["28", "الرواتب", "-31,200", "56,360"]],
    SHR: [["المالك", "الأسهم", "نسبة الملكية"], ["$P", "700", "70%"], ["شركة نموذج القابضة", "200", "20%"], ["أسهم الموظفين", "100", "10%"]],
    FIN: [["أرقام مدققة (درهم)", "هذا العام", "العام الماضي"], ["الإيرادات", "4,820,000", "4,310,000"], ["تكلفة المبيعات", "-2,960,000", "-2,700,000"], ["مصاريف التشغيل", "-1,240,000", "-1,180,000"], ["الربح", "620,000", "430,000"], ["إجمالي الأصول", "3,150,000", "2,780,000"]],
    letter: {
      MOA: ["1. تمارس الشركة النشاط المذكور في رخصتها التجارية.", "2. رأس المال 100,000 درهم مقسم إلى 1,000 سهم.", "3. يدير المدير الشركة ويوقع عنها.", "4. توزع الأرباح حسب الأسهم.", "5. تشمل هذه النسخة كل التعديلات حتى اليوم."],
      RES: ["اجتمع المديرون واتفقوا على ما يلي:", "1. يجوز للشركة فتح حساب لدى بنك الغاف.", "2. يحق لـ $P فتح الحساب وتشغيله.", "3. يحق لـ $P توقيع مستندات الحساب منفردًا.", "4. يسري هذا القرار حتى إلغائه."],
      AML: ["1. نتحقق من هوية كل عميل قبل البدء.", "2. نراقب المدفوعات وندرس غير المعتاد منها.", "3. نحتفظ بالسجلات خمس سنوات على الأقل.", "4. يتدرب الموظفون كل عام.", "5. وافق مجلس الإدارة على هذه السياسة."],
      FOD: ["1. يستثمر الصندوق في الأسهم المدرجة والصكوك.", "2. يمكن استرداد الوحدات مرة كل شهر.", "3. مدير الصندوق مرخص.", "4. المخاطر: قد تنخفض قيمة الوحدات.", "5. هذه أحدث نسخة."],
      SOF: ["1. رأس المال الأولي من مدخرات المالك.", "2. الدخل من المبيعات لعملاء من الشركات.", "3. العملاء الرئيسيون: شركة نموذج للتجزئة، متاجر المثال.", "4. الموردون الرئيسيون: واردات تجريبية، بضائع الاختبار.", "5. هذا البيان صحيح وكامل."],
    } as Record<string, string[]>,
  },
};

/** Stable made-up digits for one customer and document. */
function digits(seed: string, n: number): string {
  let h = 7; for (const c of seed) h = (h * 31 + c.charCodeAt(0)) % 1_000_003;
  return String(h).padStart(6, "0").repeat(2).slice(0, n);
}

/** Returns null where there is no canvas (tests, the server). */
export function drawSampleDocument(d: SampleDocument): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const kind = sampleKind(d.code);
  const card = kind === "passport" || kind === "id";
  const W = card ? 1040 : 794, H = card ? 720 : 1123;
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  let ctx: CanvasRenderingContext2D | null = null;
  try { ctx = canvas.getContext("2d"); } catch { return null; }
  if (!ctx) return null;
  const c = ctx, t = L[d.lang], rtl = d.lang === "ar", M = 64;
  const font = (size: number, weight = 400) => { c.font = `${weight} ${size}px "Segoe UI", Tahoma, Arial, sans-serif`; };
  const x = (v: number) => (rtl ? W - v : v); // v counts from the reading side
  const ltr = (v: string) => `⁦${v}⁩`;
  const person = d.person || (rtl ? "اسم نموذجي" : "Sample Person"), business = d.business || d.customerId;
  const fill = (s: string) => s.replaceAll("$P", person);
  const number = `•••• ${digits(d.customerId + d.code, 4)}`;
  c.direction = rtl ? "rtl" : "ltr"; c.textAlign = rtl ? "right" : "left";
  const text = (s: string, v: number, y: number, size: number, weight = 400, color = INK, max = W - v - M) => { font(size, weight); c.fillStyle = color; c.fillText(s, x(v), y, max); };
  const box = (v: number, y: number, w: number, h: number, color: string) => { c.fillStyle = color; c.fillRect(rtl ? W - v - w : v, y, w, h); };
  const field = (label: string, value: string, v: number, y: number, max: number) => { text(label, v, y, 17, 400, SOFT, max); text(value, v, y + 30, 24, 600, INK, max); };
  const expiry = d.expires ? ltr(d.expires) : t.none, issued = d.issued ? ltr(d.issued) : "—";

  c.fillStyle = kind === "passport" ? "#f3f7f5" : kind === "id" ? "#eef5f9" : "#ffffff"; c.fillRect(0, 0, W, H);
  if (card) { // a faint wave pattern, so it looks like an identity page
    c.strokeStyle = kind === "passport" ? "#dbe8e1" : "#d8e6ee"; c.lineWidth = 1.5;
    for (let i = 0; i < 26; i++) { c.beginPath(); for (let px = 0; px <= W; px += 20) c.lineTo(px, i * 30 + Math.sin(px / 60 + i) * 14); c.stroke(); }
    box(0, 0, W, 92, kind === "passport" ? GREEN : "#27506b");
    text(kind === "passport" ? t.passport : t.id, 40, 58, 34, 700, "#ffffff");
    font(20, 600); c.textAlign = rtl ? "left" : "right"; c.fillText(t.mark, rtl ? 40 : W - 40, 56); c.textAlign = rtl ? "right" : "left";
    // Photo: a plain outline, never a face.
    const pw = 230, ph = 290, px = rtl ? W - 40 - pw : 40, py = 150;
    c.fillStyle = "#dfe7e3"; c.fillRect(px, py, pw, ph);
    c.fillStyle = "#a9b8b1"; c.beginPath(); c.arc(px + pw / 2, py + 108, 54, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(px + pw / 2, py + ph, 96, 108, 0, Math.PI, 0); c.fill();
    c.strokeStyle = "#8fa29a"; c.lineWidth = 2; c.strokeRect(px, py, pw, ph);
    const f = 310;
    field(t.name, person, f, 170, 660);
    field(t.number, ltr(number), f, 250, 320); field(t.nationality, rtl ? "نموذج" : "Sample", f + 350, 250, 320);
    field(t.born, ltr("01 Jan 1980"), f, 330, 320); field(t.business, business, f + 350, 330, 340);
    field(t.issued, issued, f, 410, 320); field(t.expires, expiry, f + 350, 410, 320);
    text(t.banner, 40, 506, 24, 700, RED);
    c.fillStyle = "#ffffff"; c.fillRect(0, 540, W, 120); c.fillStyle = INK; c.font = '600 27px "Courier New", monospace'; c.direction = "ltr"; c.textAlign = "left";
    c.fillText("SAMPLE<<NOT<A<REAL<DOCUMENT<<<<<<<<<<<<<<<<<<<<", 40, 592, W - 80);
    c.fillText(`XXXXX${digits(d.customerId + d.code, 4)}<0XXX8001010X${(d.expires ?? "").replaceAll("-", "").slice(2) || "000000"}<<<<<<<<<<<<<<`, 40, 634, W - 80);
    c.direction = rtl ? "rtl" : "ltr"; c.textAlign = rtl ? "right" : "left";
    text(t.foot, 40, 697, 17, 400, SOFT);
  } else {
    if (kind === "certificate") { c.strokeStyle = GREEN; c.lineWidth = 6; c.strokeRect(24, 24, W - 48, H - 48); c.lineWidth = 1.5; c.strokeRect(36, 36, W - 72, H - 72); }
    else box(0, 0, W, 14, GREEN);
    text(t.banner, M, 92, 19, 700, RED);
    font(36, 700); c.fillStyle = GREEN; let y = wrap(c, d.docName, x(M), 148, W - 2 * M, 44) + 34;
    text(business, M, y, 24, 600); y += 24;
    c.strokeStyle = LINE; c.lineWidth = 2; c.beginPath(); c.moveTo(M, y); c.lineTo(W - M, y); c.stroke(); y += 48;
    const pair = (a: [string, string], b?: [string, string]) => { field(a[0], a[1], M, y, 300); if (b) field(b[0], b[1], M + 345, y, 310); y += 82; };
    if (kind === "certificate") {
      pair([t.number, ltr(number)], [t.country, ltr(d.country || "AE")]);
      pair([t.manager, person], [t.activity, t.activityV]);
      pair([t.issued, issued], [t.expires, expiry]);
      for (let i = 0; i < 4; i++) box(M, y + i * 34, i === 3 ? 340 : W - 2 * M, 10, "#e9efec");
    } else if (kind === "tenancy") {
      pair([t.landlord, rtl ? "شركة عقارات نموذجية" : "Sample Properties LLC"], [t.tenant, business]);
      field(t.premises, t.premisesV, M, y, W - 2 * M); y += 82;
      pair([t.start, issued], [t.end, expiry]);
      pair([t.rent, rtl ? "108,000 درهم" : "AED 108,000"], [t.number, ltr(number)]);
      for (let i = 0; i < 5; i++) box(M, y + i * 34, i === 4 ? 280 : W - 2 * M, 10, "#e9efec");
    } else if (kind === "table") {
      pair([t.issued, issued], [t.number, ltr(number)]);
      const rows = t[d.code as "BNK" | "SHR" | "FIN"], cols = rows[0]!.length, cw = (W - 2 * M) / cols;
      rows.forEach((r, ri) => {
        box(M, y - 4, W - 2 * M, 52, ri === 0 ? GREEN : ri % 2 ? "#f5f8f6" : "#ffffff");
        r.forEach((v, ci) => text(/^-?[\d,.]+%?$/.test(v) ? ltr(v) : fill(v), M + 14 + ci * cw, y + 30, 19, ri === 0 ? 700 : 400, ri === 0 ? "#ffffff" : INK, cw - 20));
        y += 52;
      });
    } else {
      pair([t.issued, issued], [t.number, ltr(number)]);
      for (const line of t.letter[d.code] ?? t.letter["RES"] ?? []) { font(22); c.fillStyle = INK; y = wrap(c, fill(line), x(M), y, W - 2 * M, 32) + 46; }
    }
    // Signature and stamp
    const by = H - 230;
    c.strokeStyle = INK; c.lineWidth = 2.5; c.beginPath(); const sx = rtl ? W - M - 190 : M;
    c.moveTo(sx, by + 20); c.bezierCurveTo(sx + 40, by - 40, sx + 60, by + 60, sx + 100, by); c.bezierCurveTo(sx + 130, by - 30, sx + 150, by + 30, sx + 190, by - 6); c.stroke();
    c.strokeStyle = LINE; c.beginPath(); c.moveTo(sx, by + 42); c.lineTo(sx + 230, by + 42); c.stroke();
    text(`${t.signed}: ${person}`, M, by + 70, 17, 400, SOFT, 320);
    const cx = rtl ? M + 80 : W - M - 80; c.save(); c.translate(cx, by + 10); c.rotate(-0.2); c.strokeStyle = "rgba(31,77,58,.65)"; c.lineWidth = 4; c.beginPath(); c.arc(0, 0, 70, 0, Math.PI * 2); c.stroke(); c.lineWidth = 1.5; c.beginPath(); c.arc(0, 0, 58, 0, Math.PI * 2); c.stroke();
    font(17, 700); c.textAlign = "center"; c.fillStyle = "rgba(31,77,58,.8)"; c.fillText(t.seal, 0, 6, 106); c.restore(); c.textAlign = rtl ? "right" : "left";
    text(`${t.foot} ${t.page}`, M, H - 62, 16, 400, SOFT);
  }
  if (d.blurred) { // shrink and stretch: works in every browser, unlike canvas filters
    const s = document.createElement("canvas"); s.width = Math.round(W / 11); s.height = Math.round(H / 11);
    s.getContext("2d")?.drawImage(canvas, 0, 0, s.width, s.height); c.imageSmoothingEnabled = true; c.drawImage(s, 0, 0, W, H);
  }
  c.save(); c.translate(W / 2, H / 2 + (card ? 0 : 90)); c.rotate(-Math.PI / 7); c.textAlign = "center"; c.fillStyle = "rgba(180, 35, 24, 0.13)"; font(card ? 150 : 140, 800); c.fillText(t.mark, 0, 40); c.restore();
  return canvas;
}

/** The sample page as a PNG, or null where there is no canvas. */
export function sampleDocumentBlob(d: SampleDocument): Promise<Blob | null> {
  const canvas = drawSampleDocument(d);
  return canvas ? new Promise((done) => canvas.toBlob((b) => done(b), "image/png")) : Promise.resolve(null);
}

/** Writes words over as many lines as needed; returns the y of the last line. */
function wrap(c: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, lh: number): number {
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (line && c.measureText(next).width > max) { c.fillText(line, x, y); line = word; y += lh; } else line = next;
  }
  if (line) c.fillText(line, x, y);
  return y;
}
