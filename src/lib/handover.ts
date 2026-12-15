import { z } from 'zod';
import { isExceptionRequest } from './review';
import { customerIdSchema } from './accounts';
import { STRINGS, type Lang } from './i18n';

export const handoverSchema = z.object({
  customerId: customerIdSchema, eventKey: z.uuid(),
  source: z.enum(['chat', 'page']), lang: z.enum(['en', 'ar']),
  text: z.string().trim().min(1).max(1000),
}).strict();
export type HandoverInput = z.infer<typeof handoverSchema>;
export function safeHandoverWords(text: string): string {
  const fixed = [STRINGS.en.chips.person, STRINGS.ar.chips.person, STRINGS.en.helpCentre.ask, STRINGS.ar.helpCentre.ask,
    'Can I have more time?', 'Can I get more time?', 'I need an exception', 'أحتاج مهلة'];
  return fixed.includes(text) ? text : '[Free text withheld for privacy]';
}
export function isHandoverRequest(text: string): boolean {
  return text === STRINGS.en.chips.person || text === STRINGS.ar.chips.person ||
    text === STRINGS.en.helpCentre.ask || text === STRINGS.ar.helpCentre.ask || isExceptionRequest(text);
}
export function handoverReply(lang: Lang): string { return STRINGS[lang].handoverReply; }
export function sameHandoverEvent(prior: { customer_id: string; event_source: string; user_words: string; app_told_user: string }, input: HandoverInput): boolean {
  return prior.customer_id === input.customerId && prior.event_source === input.source &&
    prior.user_words === safeHandoverWords(input.text) && prior.app_told_user === handoverReply(input.lang);
}
