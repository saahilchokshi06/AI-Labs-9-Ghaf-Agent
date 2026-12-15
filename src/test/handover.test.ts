import { describe, expect, it } from 'vitest';
import { getReply } from '@/lib/chat';
import { handoverSchema, safeHandoverWords, sameHandoverEvent } from '@/lib/handover';
import { reviewProgress } from '@/lib/review-progress';
import type { CheckResult } from '@/lib/document-check';
const input = { customerId: 'CU-00442' as const, eventKey: '758d7699-ec29-45d0-bd83-ea43b37b2a99', source: 'chat' as const, lang: 'en' as const, text: 'Talk to a person' };
const ctx = { lang: 'en' as const, sent: 1, toSend: 3, held: 4 };
describe('review progress and status rules', () => {
  it('CU-00442 has no sent-count percentage and is at the officer step', () => {
    expect(reviewProgress(0, 0)).toEqual({ nothingRequested: true, percentage: null, officerStep: true });
  });
  it('requested documents retain their sent progress', () => {
    expect(reviewProgress(3, 1)).toEqual({ nothingRequested: false, percentage: 33, officerStep: false });
  });
  it('status states the actual sent and requested counts and who checks', () => {
    expect(getReply('status', '', ctx)).toBe('You have sent 1 of 3. A service officer checks each document you send.');
  });
  it('zero requests goes to human review rather than 0 of 0', () => {
    expect(getReply('status', '', { ...ctx, sent: 0, toSend: 0 })).toBe('Nothing to send. A service officer and a compliance officer now do the review.');
  });
  it('a person outcome returns only the handover reply', () => {
    const result: CheckResult = { submissionKey: input.eventKey, documentCode: 'IDS', documentType: 'ID', outcome: 'person', ruleFailed: 'not_sure', cutoffDate: null, evaluatedOn: '2026-12-09', rule: null };
    expect(getReply('document_result', '', { ...ctx, result })).toBe('A person will review it.');
  });
});
describe('handover validation, privacy and retry identity', () => {
  it('retains safe fixed button words', () => {
    expect(safeHandoverWords('Talk to a person')).toBe('Talk to a person');
  });
  it('withholds unstructured text including names, emails and phone numbers', () => {
    expect(safeHandoverWords('I am Example Person, contact example@example.invalid, +971501234567, can I have more time?')).toBe('[Free text withheld for privacy]');
  });
  it('accepts only well-formed customer IDs (ownership is checked against the session on the server)', () => {
    expect(handoverSchema.safeParse({ ...input, customerId: 'CU-9999' }).success).toBe(false);
  });
  it('does not accept browser-supplied check summaries or outcomes', () => {
    expect(handoverSchema.safeParse({ ...input, appChecked: 'all passed' }).success).toBe(false);
  });
  it('recognizes a matching retry but rejects another customer or source', () => {
    const prior = { customer_id: input.customerId, event_source: input.source, user_words: input.text, app_told_user: 'A person will review it.' };
    expect(sameHandoverEvent(prior, input)).toBe(true);
    expect(sameHandoverEvent(prior, { ...input, customerId: 'CU-00436' })).toBe(false);
    expect(sameHandoverEvent(prior, { ...input, source: 'page' })).toBe(false);
  });
});
