import { addDays, format, isValid, parseISO, subMonths } from 'date-fns';
import { z } from 'zod';

export const answerSchema = z.enum(['yes', 'no', 'unsure']);
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((s) => isValid(parseISO(s)) && format(parseISO(s), 'yyyy-MM-dd') === s);
export const answersSchema = z.object({
  expiryDate: dateSchema.optional(), issueDate: dateSchema.optional(), tenancyEnd: dateSchema.optional(),
  expiryDateUncertain: z.boolean().optional(), issueDateUncertain: z.boolean().optional(), tenancyEndUncertain: z.boolean().optional(),
  confirmations: z.record(z.string().max(40), answerSchema).refine((r) => Object.keys(r).length <= 10),
  language: z.enum(['ar', 'en', 'other', 'unsure']).optional(), translation: answerSchema.optional(),
  addressType: z.enum(['utility', 'tenancy', 'unsure']).optional(),
}).strict();
export type CheckAnswers = z.infer<typeof answersSchema>;
export type DateKey = 'expiryDate' | 'issueDate' | 'tenancyEnd';
export type ConfirmationKey = 'board' | 'pages' | 'register' | 'auditor' | 'latest' | 'amendments' | 'signed' | 'operators' | 'owners' | 'ownerSignature';
export interface DocumentRule { valid_rule: string | null; issued_within: string | null }
const conditions: Record<string, ConfirmationKey[]> = {
  "Approved by the firm's board": ['board'],
  'All pages of each month': ['pages'],
  'Issued by the company register': ['register'],
  'Signed by the auditor': ['auditor'],
  'The latest version': ['latest'],
  'The latest version with all amendments': ['latest', 'amendments'],
  'Signed, and names each person who may operate the account': ['signed', 'operators'],
  'Shows every owner of 25% or more': ['owners'],
  'Signed by an owner or director': ['ownerSignature'],
};
export function requirements(rule: DocumentRule | null, answers: CheckAnswers) {
  const valid = rule?.valid_rule ?? '';
  const issued = rule?.issued_within ?? '';
  const address = valid === 'A tenancy contract must be in force';
  const monthMatch = issued.match(/^(\d+) months(?: for a utility bill)?$/);
  const months = monthMatch ? Number(monthMatch[1]) : null;
  const expiry = valid === 'Not expired' || valid === 'Not expired, with 30 days or more before it expires';
  const confirmations = conditions[valid] ?? [];
  const supported = (expiry || address || Object.hasOwn(conditions, valid)) && (issued === 'No limit' || (months !== null && months > 0));
  const dates: DateKey[] = [];
  if (expiry) dates.push('expiryDate');
  if (address && answers.addressType === 'tenancy') dates.push('tenancyEnd');
  if (months !== null && (!address || answers.addressType === 'utility')) dates.push('issueDate');
  return { supported, address, dates, confirmations, months, minimumDays: valid.includes('30 days or more') ? 30 : 0 };
}
export function answersComplete(rule: DocumentRule | null, answers: CheckAnswers): boolean {
  const req = requirements(rule, answers);
  if (!req.supported) return true; // an unknown rule is handed to a person, never passed
  if (req.address && !answers.addressType) return false;
  if (req.dates.some((key) => !answers[key] && !answers[`${key}Uncertain`])) return false;
  if (req.confirmations.some((key) => !answers.confirmations[key])) return false;
  if (!answers.language) return false;
  return answers.language !== 'other' || Boolean(answers.translation);
}
export type CheckOutcome = 'person' | 'fix' | 'passed';
export interface CheckResult {
  submissionKey: string; documentCode: string; documentType: string; outcome: CheckOutcome;
  ruleFailed: string | null; cutoffDate: string | null; evaluatedOn: string; rule: DocumentRule | null;
}
export interface Evaluation { outcome: CheckOutcome; ruleFailed: string | null; cutoffDate: string | null }
export type FutureDateScope = 'issue-only' | 'expiry-and-issue' | 'all';
// Doc07 s3: a document must not be expired, so a future expiry date is what we want (team decision, 16 Dec 2026).
// Only an issue date in the future is unclear, and goes to a person.
export const FUTURE_DATE_SCOPE: FutureDateScope = 'issue-only';
export function evaluateDocument(rule: DocumentRule | null, answers: CheckAnswers, today: string, futureScope: FutureDateScope = FUTURE_DATE_SCOPE): Evaluation {
  const req = requirements(rule, answers);
  const result = (outcome: CheckOutcome, ruleFailed: string | null = null, cutoffDate: string | null = null): Evaluation => ({ outcome, ruleFailed, cutoffDate });
  if (!req.supported) return result('person', 'unknown_rule');
  if (!answersComplete(rule, answers)) throw new Error('INCOMPLETE_ANSWERS');
  if (Object.keys(answers.confirmations).some((key) => !req.confirmations.includes(key as ConfirmationKey))) throw new Error('UNEXPECTED_ANSWER');
  if (answers.language === 'unsure' || answers.addressType === 'unsure' || answers.translation === 'unsure' ||
      req.dates.some((key) => answers[`${key}Uncertain`]) || req.confirmations.some((key) => answers.confirmations[key] === 'unsure')) return result('person', 'not_sure');
  const futureDates = req.dates.filter((key) => (answers[key] ?? '') > today);
  if (futureDates.some((key) => futureScope === 'all' || key === 'issueDate' || (futureScope === 'expiry-and-issue' && key === 'expiryDate'))) return result('person', 'future_date');
  if (req.dates.includes('expiryDate') && (answers.expiryDate ?? '') < today) return result('fix', 'expired', today);
  const expiryCutoff = format(addDays(parseISO(today), req.minimumDays), 'yyyy-MM-dd');
  if (req.minimumDays && (answers.expiryDate ?? '') < expiryCutoff) return result('fix', 'minimum_validity', expiryCutoff);
  if (req.dates.includes('issueDate') && req.months !== null) {
    const cutoff = format(subMonths(parseISO(today), req.months), 'yyyy-MM-dd');
    if ((answers.issueDate ?? '') < cutoff) return result('fix', 'issued_within', cutoff);
  }
  if (req.dates.includes('tenancyEnd') && (answers.tenancyEnd ?? '') < today) return result('fix', 'tenancy_ended', today);
  for (const key of req.confirmations) if (answers.confirmations[key] === 'no') return result('fix', key);
  if (answers.language === 'other' && answers.translation === 'no') return result('fix', 'translation');
  return result('passed');
}
export function countSent(results: Record<string, CheckResult>, codes: string[]) {
  return codes.filter((code) => results[code]?.outcome === 'passed').length;
}
