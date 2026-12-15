import type { Lang } from "./i18n";

const DOCS: Record<string, { en: string; ar: string }> = {
  "7": { en: "Ghaf Bank's document policy", ar: "سياسة المستندات في بنك الغاف" },
  "6": { en: "Ghaf Bank's customer service guide", ar: "دليل خدمة العملاء في بنك الغاف" },
  "2": { en: "Ghaf Bank's price list", ar: "قائمة أسعار بنك الغاف" },
};
const TABLES: Record<string, { en: string; ar: string }> = {
  periodic_review: { en: "your review record", ar: "سجل مراجعتك" },
  document_rules: { en: "our document rules", ar: "قواعد المستندات لدينا" },
};

/**
 * Turns a citation such as "Source: Doc07 s6, s7; periodic_review" into words a customer understands:
 * "Ghaf Bank's document policy, sections 6 and 7 · your review record". The citation itself is kept, only renamed.
 * Returns "" for "Not provided", so no empty source is shown.
 */
export function plainSource(source: string, lang: Lang): string {
  const body = source.replace(/^\s*(Source|المصدر)\s*:\s*/i, "").trim();
  if (!body || /not provided|لم يُقدَّم/i.test(body)) return "";
  const parts = body.split(/[;؛]/).map((p) => p.trim()).filter(Boolean).map((part) => {
    const doc = part.match(/Doc0?(\d+)/i);
    if (doc) {
      const name = DOCS[doc[1]!]?.[lang] ?? (lang === "ar" ? "سياسة بنك الغاف" : "Ghaf Bank policy");
      const secs = [...part.replace(/Doc0?\d+/i, "").matchAll(/(?:s|القسم\s*)(\d+(?:\.\d+)?)/g)].map((m) => m[1]);
      if (!secs.length) return name;
      const list = secs.length === 1 ? secs[0] : `${secs.slice(0, -1).join(", ")} ${lang === "ar" ? "و" : "and"} ${secs[secs.length - 1]}`;
      return lang === "ar" ? `${name}، ${secs.length === 1 ? "القسم" : "الأقسام"} ${list}` : `${name}, ${secs.length === 1 ? "section" : "sections"} ${list}`;
    }
    const table = part.match(/^([a-z_]+)(?:\.csv)?\b/);
    if (table) return TABLES[table[1]!]?.[lang] ?? (lang === "ar" ? "سجلاتنا" : "our records");
    return part;
  });
  const text = [...new Set(parts)].join(" · ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}
