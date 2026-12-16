// Client-safe rules for staff "Ask the AI" (project instructions: AI in our app).
import { format, parseISO, subMonths } from 'date-fns';
import { z } from 'zod';

export const AI_DECIDES = 'A compliance officer decides this.';
export const AI_SENIOR_DECIDES = 'A senior compliance officer decides this.';
export const AI_PERSON = 'I am an AI assistant. A person at Ghaf Bank decides on every document.';
export const AI_NOT_IN_DATA = "I don't have that in our data.";

export const askInputSchema = z.object({
  question: z.string().trim().min(2).max(500),
  customerId: z.string().regex(/^CU-\d{5}$/).optional(),
  lang: z.enum(['en', 'ar']).default('en'),
});
export type AskInput = z.infer<typeof askInputSchema>;
export type AnswerKind = 'draft' | 'explain' | 'decision' | 'senior_decision' | 'person' | 'not_in_data';
export interface AskAnswer { kind: AnswerKind; answer: string; sources: string[] }

/** "Are you a person?", "Is this a bot?", "Am I talking to a human?" in English and Arabic. */
function asksWhoAnswers(q: string): boolean {
  const who = "(?:an? )?(?:real |actual |live )?(?:person|human|real|bot|chatbot|ai|robot|machine)\\b(?![ -]+(?:review|draft|request|ticket|decision|check|who|of))";
  return new RegExp(`\\b(?:are|r) (?:you|u) ${who}|\\b(?:is|was) (?:this|that|it|there) ${who}|\\b(?:talking|speaking|chatting|writing) (?:to|with) ${who}`).test(q)
    || /(هل ([أا]نت|هذا|هذه|هو)|[أا]ت(حدث|كلم) (مع|[إا]لى)|[أا]كلم) (شخص|[إا]نسان|بشر|روبوت|بوت|[آا]لي|ذكاء)ا?(?![\u0621-\u064A])/.test(q.replace(/[\u064B-\u0652]/g, ''));
}

/** Phrases that use these words but decide nothing: a rule in Doc07 s3, and "certified translation" in Arabic. */
const NOT_A_DECISION = /approved by (the |its )?(firm['’]s |company['’]s )?board|(ال)?ترجم(ة|ات) (ال)?معتمدة|معتمدة من مجلس/gi;
/** Words only a person may use about a document, a customer or a price (Doc07 s5, s7). */
export function saysDecision(answer: string): boolean {
  const text = answer.replace(/[\u064B-\u0652\u0640]/g, '').replace(NOT_A_DECISION, ' ');
  return /\b(un|pre-?)?(approv(e|es|ed|al|als|ing)|accept(s|ed|ance|able|ing)?|reject(s|ed|ion|ing)?|refus(e|es|ed|al|ing)|discount(s|ed)?)\b/i.test(text)
    || /قبول|(?<![\u0621-\u064A])[وف]?س?[نيأ]قبل(?![\u0621-\u064A])|قبلنا|(?<!ت)وافق|اعتماد|معتمد|رفض|رفوض|خصم|خصوم|تخفيض/.test(text);
}

/** Rule: exception or more time → senior; any other decision → compliance officer; else null (ask the model). */
export function stopRule(question: string): AnswerKind | null {
  const q = question.toLowerCase();
  if (asksWhoAnswers(q)) return 'person';
  if (/\b(exception|exempt|waive|more time|extension|extend|postpone|delay)\b|استثناء|مهلة|وقت إضافي|تمديد|تأجيل/.test(q)) return 'senior_decision';
  if (/\b(accept|refuse|reject|approve|return the|return ticket|close (the |this )?(file|ticket|case)|change (a |the |this )?rule|decide|should (we|i) (accept|approve|pass))/.test(q)
    || /قبول|رفض|موافقة|اعتماد|إغلاق الملف|تغيير القاعدة/.test(q)) return 'decision';
  return null;
}

export function customerIdIn(question: string): string | undefined {
  return question.toUpperCase().match(/\bCU-\d{5}\b/)?.[0];
}

/** Cutoff counted from today: issued on or after today minus "N months". "No limit" → null. */
export function cutoffFrom(issuedWithin: string | null, today: string): string | null {
  const n = issuedWithin?.match(/^(\d+)\s*months?/i)?.[1];
  return n ? format(subMonths(parseISO(today), Number(n)), 'yyyy-MM-dd') : null;
}

/**
 * Server check on a model answer: it may only use document codes, dates and numbers present in the facts,
 * never a held-valid code, never industry risk or the review cycle, never a decision or a discount. Otherwise the answer becomes AI_NOT_IN_DATA.
 */
export function checkAnswer(answer: string, facts: string, allowedCodes: string[], allDocCodes: string[], heldCodes: string[]): boolean {
  if (!answer.trim() || saysDecision(answer)) return false;
  if (/industry[_ ]risk|risk rating|review cycle|review_cycle|مخاطر القطاع|دورة المراجعة/i.test(answer)) return false;
  for (const m of answer.matchAll(/\b[A-Z]{2,3}\b/g)) {
    if (heldCodes.includes(m[0])) return false;
    if (allDocCodes.includes(m[0]) && !allowedCodes.includes(m[0])) return false;
  }
  for (const m of answer.matchAll(/\d[\d,.\-]*/g)) {
    const raw = m[0].replace(/[.,\-]+$/, '');
    if (!facts.includes(raw) && !facts.includes(raw.replace(/,/g, ''))) return false;
  }
  return true;
}

/** Answers stay under the word limit: cut at the last full sentence that fits. */
export function capWords(text: string, max: number): string {
  const words = text.split(/\s+/);
  if (words.length < max) return text;
  const cut = words.slice(0, max - 1).join(' ');
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('.\n'));
  return end > 0 ? cut.slice(0, end + 1) : cut;
}
