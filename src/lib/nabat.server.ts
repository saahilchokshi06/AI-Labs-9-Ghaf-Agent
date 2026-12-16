// Nabat's AI answers: facts about this customer only, Gemini, the checks in nabat.ts, then the log.
import { supabaseAdmin } from '@/integrations/supabase/client.server';
import { askGemini, GeminiError, geminiModel } from '@/lib/gemini.server';
import type { Viewer } from './accounts';
import { stopRule } from './ai-assist';
import { customerAiBlock } from './ai-limit.server';
import { AUTH_STRINGS } from './auth-i18n';
import { mentionsOtherCustomer } from './chat';
import { cutoffText } from './cutoff';
import { docName } from './documents-i18n';
import { buildDocumentSlots } from './documents.server';
import { STRINGS, type Lang } from './i18n';
import { countQuestions, guardNabat, maskPersonal, NABAT, NABAT_CAP, NABAT_CAP_CUSTOMER, NABAT_INSTRUCTIONS, NABAT_SCHEMA, NABAT_STRINGS, QUESTIONS_A_MINUTE, QUESTIONS_AT_ONCE, STARTING_PRICES, wantsHandover, wantsPerson, type NabatAnswer, type NabatInput } from './nabat';
import { buildCustomerReview } from './review.server';
import { splitReview } from './review';
import { formatCutoffDate } from './cutoff';
import { dubaiToday } from './review-dates';
import { ruleText } from './rule-text';

/** Only what the customer sees on their own screen. No name, ID, risk, score or officer note. */
async function buildFacts(customerId: string, lang: Lang) {
  const [review, docs] = await Promise.all([buildCustomerReview(customerId), buildDocumentSlots(customerId)]);
  if (!review.unlocked || review.referral) return null;
  const { held, toSend } = splitReview(review.rows);
  const list = toSend.map((r) => {
    const slots = docs.slots.filter((s) => s.documentCode === r.document_code);
    const again = slots.some((s) => s.latest && (s.latest.outcome === 'fix' || s.latest.reviewStatus === 'requested'));
    const sent = slots.length > 0 && slots.every((s) => s.latest);
    const own = lang === 'ar' ? r.ruleTextAr : r.ruleTextEn;
    return {
      code: r.document_code, name: docName(r.document_code, r.document_type, lang),
      status: again ? 'send again' : sent ? 'sent, waiting for a person' : 'not sent yet',
      reason: r.extraRequest ? (lang === 'ar' ? r.extraRequest.reasonAr : r.extraRequest.reasonEn) : ruleText(r.why_not_valid_or_current ?? '', lang),
      rule: own ?? ruleText(r.rule?.valid_rule ?? '', lang), issued_within: ruleText(r.rule?.issued_within ?? '', lang), what_to_send: cutoffText(r.rule, lang),
      ...((r.slots ?? 1) > 1 ? { copies: r.slots } : {}),
    };
  });
  const askable = list.filter((d) => d.status !== 'sent, waiting for a person');
  return {
    askable: askable.map((d) => d.code),
    facts: {
      today: formatCutoffDate(new Date(`${dubaiToday()}T12:00:00Z`), lang),
      counts: { still_to_send: askable.length, sent_and_waiting: list.length - askable.length, already_held: held.length },
      to_send: list, already_held: held.map((r) => docName(r.document_code, r.document_type, lang)),
      every_document: 'Every page, the whole page, every word and number clear. In Arabic or English, or with a certified translation. It must show the legal name of the business, except a passport or an Emirates ID.',
      who_decides: STRINGS[lang].whoDecides, prices: STARTING_PRICES,
    },
  };
}

/** Counted from the log. If it can't be read, customerAiBlock stops the AI anyway. */
async function askedTooFast(customerId: string): Promise<boolean> {
  const { count } = await supabaseAdmin.from('ai_activity_log').select('id', { count: 'exact', head: true })
    .eq('answer_kind', NABAT).eq('customer_id', customerId).gte('time', new Date(Date.now() - 60_000).toISOString());
  return (count ?? 0) >= QUESTIONS_A_MINUTE;
}

const fixed = (text: string, more: Partial<NabatAnswer> = {}): NabatAnswer => ({ text, ai: false, sources: [], handover: false, ...more });
const NO_ANSWER: NabatAnswer = { text: null, ai: false, sources: [], handover: false };

export async function askNabatAI(viewer: Viewer, input: NabatInput, ownBusiness: string | null): Promise<NabatAnswer> {
  const { lang, customerId } = input, t = STRINGS[lang];
  // Rules first, in code: these never depend on the AI.
  if (mentionsOtherCustomer(input.text, customerId, ownBusiness)) return fixed(AUTH_STRINGS[lang].ownOnly);
  if (wantsPerson(input.text)) return fixed(t.handoverReply, { handover: true });
  const stop = stopRule(input.text);
  if (stop === 'senior_decision') return fixed(t.handoverReply, { handover: true });
  // After the handovers: a request for a person is never lost in a long message.
  if (countQuestions(input.text) > QUESTIONS_AT_ONCE) return fixed(NABAT_STRINGS[lang].tooMany, { slowDown: true });
  if (stop === 'person') return fixed(t.first);
  if (stop === 'decision') return fixed(t.whoDecides, { sources: ['who_decides'] });

  if (await askedTooFast(customerId)) return fixed(NABAT_STRINGS[lang].tooFast, { slowDown: true });
  const built = await buildFacts(customerId, lang);
  if (!built || await customerAiBlock(NABAT, customerId, NABAT_CAP, NABAT_CAP_CUSTOMER)) return NO_ANSWER;
  const facts = JSON.stringify(built.facts), question = maskPersonal(input.text);
  const recent = input.recent.map((r) => ({ question: maskPersonal(r.question), answer: maskPersonal(r.answer) }));
  let model = geminiModel(), handover = false;
  let checked: ReturnType<typeof guardNabat> = null, why = 'Blocked by a guardrail';
  try {
    const reply = await askGemini({ instructions: NABAT_INSTRUCTIONS, schema: NABAT_SCHEMA, timeoutMs: 15_000,
      parts: [{ type: 'text', text: `Language: ${lang === 'ar' ? 'Arabic' : 'English'}\nFACTS:\n${facts}\n\nEARLIER MESSAGES:\n${JSON.stringify(recent)}\n\nQUESTION:\n${question}` }] });
    model = reply.model;
    handover = wantsHandover(reply.answer);
    checked = guardNabat(reply.answer, facts, built.askable);
  } catch (e) {
    why = e instanceof GeminiError ? `No answer (${e.code})` : 'No answer';
    console.error('Nabat AI failed', e instanceof GeminiError ? e.code : 'parse or timeout');
  }
  // Log first, then answer: no log, no answer. A failed or blocked try counts towards the limit too.
  const { error } = await supabaseAdmin.from('ai_activity_log').insert({
    user_account_id: viewer.accountId, role: viewer.role, customer_id: customerId, question, answer: handover ? 'Handed over to a person' : checked?.answer ?? `${why}. Fixed reply shown.`,
    answer_kind: NABAT, sources: checked?.sources ?? [], model,
  });
  // A handover gets the one fixed sentence (Doc07 s7), whatever the AI wrote.
  if (handover) return fixed(t.handoverReply, { handover: true });
  if (error || !checked) return NO_ANSWER;
  return { text: checked.answer, ai: true, sources: checked.sources, handover: false };
}
