import { describe, expect, it } from 'vitest';
import { answersComplete, answersSchema, countSent, evaluateDocument, requirements, type CheckAnswers, type CheckResult, type DocumentRule } from '@/lib/document-check';
import { getReply } from '@/lib/chat';
const today = '2026-12-09';
const rule = (valid_rule: string, issued_within = 'No limit'): DocumentRule => ({ valid_rule, issued_within });
const answers = (extra: Partial<CheckAnswers> = {}): CheckAnswers => ({ confirmations: {}, language: 'en', ...extra });
const expiry = rule('Not expired');
const issued = rule('Signed by the auditor', '18 months');
const signed = answers({ confirmations: { auditor: 'yes' } });
describe('document-check first-match rules', () => {
  it('hands over uncertainty before an expired-date fix', () => {
    expect(evaluateDocument(expiry, answers({ expiryDate: '2025-01-01', language: 'unsure' }), today)).toEqual({ outcome: 'person', ruleFailed: 'not_sure', cutoffDate: null });
  });
  it('hands over future issue dates before a No fix', () => {
    expect(evaluateDocument(issued, answers({ issueDate: '2026-12-10', confirmations: { auditor: 'no' } }), today).ruleFailed).toBe('future_date');
  });
  it('passes a document that has not expired (Doc07 s3), such as a passport to 2030', () => {
    expect(evaluateDocument(expiry, answers({ expiryDate: '2026-12-10' }), today).outcome).toBe('passed');
    expect(evaluateDocument(expiry, answers({ expiryDate: '2030-05-01' }), today).outcome).toBe('passed');
  });
  it('does not hand over a future tenancy end', () => {
    expect(evaluateDocument(rule('A tenancy contract must be in force', '3 months for a utility bill'), answers({ addressType: 'tenancy', tenancyEnd: '2027-01-01' }), today).outcome).toBe('passed');
  });
  it('flags an expired document with today as cutoff', () => {
    expect(evaluateDocument(expiry, answers({ expiryDate: '2026-12-08' }), today)).toEqual({ outcome: 'fix', ruleFailed: 'expired', cutoffDate: today });
  });
  it('does not consider expiry today expired', () => {
    expect(evaluateDocument(expiry, answers({ expiryDate: today }), today).outcome).toBe('passed');
  });
  it('trade license: 29 days left needs a fix, 30 days left passes', () => {
    const tl = rule('Not expired, with 30 days or more before it expires');
    expect(evaluateDocument(tl, answers({ expiryDate: '2027-01-07' }), today)).toEqual({ outcome: 'fix', ruleFailed: 'minimum_validity', cutoffDate: '2027-01-08' });
    expect(evaluateDocument(tl, answers({ expiryDate: '2027-01-08' }), today).outcome).toBe('passed');
  });
  it('uses 18 calendar months and includes the cutoff day', () => {
    expect(evaluateDocument(issued, { ...signed, issueDate: '2025-06-08' }, today)).toEqual({ outcome: 'fix', ruleFailed: 'issued_within', cutoffDate: '2025-06-09' });
    expect(evaluateDocument(issued, { ...signed, issueDate: '2025-06-09' }, today).outcome).toBe('passed');
  });
  it('clamps month subtraction at leap-month end', () => {
    expect(evaluateDocument(rule('Signed by the auditor', '12 months'), { ...signed, issueDate: '2023-02-27' }, '2024-02-29').cutoffDate).toBe('2023-02-28');
  });
  it('requires an in-force tenancy but no utility issue date', () => {
    const tenancy = rule('A tenancy contract must be in force', '3 months for a utility bill');
    const a = answers({ addressType: 'tenancy', tenancyEnd: '2026-12-08' });
    expect(requirements(tenancy, a).dates).toEqual(['tenancyEnd']);
    expect(evaluateDocument(tenancy, a, today).ruleFailed).toBe('tenancy_ended');
    expect(evaluateDocument(tenancy, { ...a, tenancyEnd: today }, today).outcome).toBe('passed');
  });
  it('applies the 3-month rule to utility bills only', () => {
    const adr = rule('A tenancy contract must be in force', '3 months for a utility bill');
    expect(evaluateDocument(adr, answers({ addressType: 'utility', issueDate: '2026-09-08' }), today).cutoffDate).toBe('2026-09-09');
  });
  it.each([
    ['Approved by the firm\'s board', 'board'], ['All pages of each month', 'pages'], ['Issued by the company register', 'register'],
    ['Signed by the auditor', 'auditor'], ['The latest version', 'latest'], ['The latest version with all amendments', 'amendments'],
    ['Signed, and names each person who may operate the account', 'signed'], ['Signed, and names each person who may operate the account', 'operators'],
    ['Shows every owner of 25% or more', 'owners'], ['Signed by an owner or director', 'ownerSignature'],
  ])('flags No for %s (%s)', (valid, key) => {
    const r = rule(valid);
    const confirmations: CheckAnswers['confirmations'] = Object.fromEntries(requirements(r, answers()).confirmations.map((k) => [k, k === key ? 'no' as const : 'yes' as const]));
    expect(evaluateDocument(r, answers({ confirmations }), today).ruleFailed).toBe(key);
  });
  it('requires a certified translation for other languages', () => {
    const r = rule('The latest version');
    const a = answers({ confirmations: { latest: 'yes' }, language: 'other', translation: 'no' });
    expect(evaluateDocument(r, a, today).ruleFailed).toBe('translation');
    expect(evaluateDocument(r, { ...a, translation: 'yes' }, today).outcome).toBe('passed');
  });
  it('refuses incomplete or impossible dates', () => {
    expect(answersComplete(expiry, answers())).toBe(false);
    expect(() => evaluateDocument(expiry, answers(), today)).toThrow('INCOMPLETE_ANSWERS');
    expect(answersSchema.safeParse(answers({ expiryDate: '2026-02-30' })).success).toBe(false);
  });
  it('never passes an unknown rule', () => {
    expect(evaluateDocument(rule('Unrecognised'), answers(), today).outcome).toBe('person');
  });
  it('does not let an irrelevant confirmation forge a passed result', () => {
    expect(() => evaluateDocument(expiry, answers({ expiryDate: today, confirmations: { invented: 'yes' } }), today)).toThrow('UNEXPECTED_ANSWER');
  });
});
const saved = (outcome: CheckResult['outcome']): CheckResult => ({ submissionKey: 'test', documentCode: 'RES', documentType: 'Resolution', outcome, ruleFailed: null, cutoffDate: null, evaluatedOn: today, rule: null });
describe('shared document results', () => {
  it('counts only requested, passed-to-officer items', () => {
    expect(countSent({ RES: saved('passed'), ADR: saved('fix'), IDS: saved('person'), TL: saved('passed') }, ['RES', 'ADR', 'IDS'])).toBe(1);
  });
  it('replacement fix removes the sent count', () => {
    expect(countSent({ RES: saved('passed') }, ['RES'])).toBe(1);
    expect(countSent({ RES: saved('fix') }, ['RES'])).toBe(0);
  });
  it('routes document outcomes through the chat seam and preserves handover requests', () => {
    const ctx = { lang: 'en' as const, toSend: 3, sent: 1, held: 4, result: saved('passed') };
    expect(getReply('document_result', '', ctx)).toContain('We received your Resolution and passed it to a service officer.');
    expect(getReply('person', '', ctx)).toBe('A person will review it.');
  });
});
