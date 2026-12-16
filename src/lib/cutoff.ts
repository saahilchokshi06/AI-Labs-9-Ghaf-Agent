import { addDays, parseISO, subMonths } from "date-fns";
import type { Lang } from "./i18n";
import { dubaiToday } from "./review-dates";

/** A document rule as stored in document_rules (Doc07 s3). */
export interface CutoffRule { valid_rule: string | null; issued_within: string | null }

export interface Cutoff { lead: string; date: string; extra?: string }

const WORDS = {
  en: { issued: "Send one issued on or after", bill: "Send a utility bill issued on or after", tenancy: "or a tenancy contract that is in force", expires: "Send one that expires on or after", valid: "Send one that is still valid on", left: "30 days or more left" },
  ar: { issued: "أرسل مستنداً صادراً في أو بعد", bill: "أرسل فاتورة خدمات صادرة في أو بعد", tenancy: "أو عقد إيجار ساري المفعول", expires: "أرسل مستنداً ينتهي في أو بعد", valid: "أرسل مستنداً ساري المفعول في", left: "30 يوماً أو أكثر قبل الانتهاء" },
} as const;

/** Western digits in both languages (Doc06 Part B). */
export function formatCutoffDate(date: Date, lang: Lang): string {
  return date.toLocaleDateString(lang === "ar" ? "ar-AE-u-nu-latn" : "en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/**
 * Turns a rule into the exact date a document must meet when it is sent today, on the Dubai calendar.
 * Same rule reading as evaluateDocument in document-check.ts; null when the rule has no date limit.
 */
export function cutoffFor(rule: CutoffRule | null | undefined, lang: Lang, now: Date = new Date()): Cutoff | null {
  if (!rule) return null;
  const w = WORDS[lang];
  const valid = rule.valid_rule ?? "";
  const issued = rule.issued_within ?? "";
  const months = Number(issued.match(/^(\d+) months/)?.[1] ?? 0);
  const day = parseISO(dubaiToday(now));
  if (valid === "A tenancy contract must be in force" && months > 0) return { lead: w.bill, date: formatCutoffDate(subMonths(day, months), lang), extra: w.tenancy };
  if (months > 0) return { lead: w.issued, date: formatCutoffDate(subMonths(day, months), lang) };
  if (valid.includes("30 days or more")) return { lead: w.expires, date: formatCutoffDate(addDays(day, 30), lang), extra: w.left };
  if (valid === "Not expired") return { lead: w.valid, date: formatCutoffDate(day, lang) };
  return null;
}

/** One sentence, for lists: "Send one issued on or after 15 Dec 2025." */
export function cutoffText(rule: CutoffRule | null | undefined, lang: Lang, now?: Date): string | null {
  const c = cutoffFor(rule, lang, now);
  if (!c) return null;
  return `${c.lead} ${c.date}${c.extra ? (lang === "ar" ? `، ${c.extra}` : `, ${c.extra}`) : ""}.`;
}
