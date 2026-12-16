import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { saysDecision } from '@/lib/ai-assist';
import { getReply } from '@/lib/chat';
import { documentMessage } from '@/lib/i18n';
import type { DocumentSlot } from '@/lib/documents';
import { answersComplete, evaluateDocument, type DocumentRule } from '@/lib/document-check';
import { buildReminderEmail, canEmailReminder, stillToSend, type ReminderEmailInput } from '@/lib/reminder-email';
import { sampleIsTooOld, sampleUpload } from '@/lib/sample-upload';
import { judgeVaultTry, randomVaultCode, VAULT_MAX_TRIES } from '@/lib/vault-code';
import { DEMO_VAULT_PIN } from '@/lib/vault-pin';

describe('vault code', () => {
  it('locks after 5 wrong tries, even for the right code afterwards', () => {
    expect([1, 2, 3, 4].map((n) => judgeVaultTry(n, false))).toEqual([4, 3, 2, 1].map((triesLeft) => ({ status: 'wrong', triesLeft })));
    expect(judgeVaultTry(VAULT_MAX_TRIES, false)).toEqual({ status: 'locked' });
    expect(judgeVaultTry(VAULT_MAX_TRIES, true)).toEqual({ status: 'open' });
    expect(judgeVaultTry(VAULT_MAX_TRIES + 1, true)).toEqual({ status: 'locked' });
  });
  it('always has 6 digits and draws again when a value would favour some codes', () => {
    expect(randomVaultCode(() => 42)).toBe('000042');
    const draws = [4_294_967_295, 1_234_567];
    expect(randomVaultCode(() => draws.shift()!)).toBe('234567');
    expect(randomVaultCode()).toMatch(/^\d{6}$/);
  });
  it('has no fixed PIN outside the demo build', () => {
    expect(DEMO_VAULT_PIN).toBeNull();
    expect(readFileSync('src/lib/vault.functions.ts', 'utf8')).not.toContain('1234');
    expect(readFileSync('vite.demo.config.ts', 'utf8')).toContain('demo/shims/vault-pin.ts');
    expect(readFileSync('vite.config.ts', 'utf8')).not.toContain('vault-pin');
  });
});

describe('customer wording', () => {
  it('gives no document codes in chat replies', () => {
    for (const lang of ['en', 'ar'] as const) {
      expect(getReply('what_to_send', '', { audience: 'public', lang } as Parameters<typeof getReply>[2])).not.toMatch(/Doc0\d/);
      const result = { submissionKey: 'k', documentCode: 'TL', documentType: 'Trade license', outcome: 'passed', ruleFailed: null, cutoffDate: null, evaluatedOn: '2026-12-16', rule: null } as const;
      expect(getReply('document_result', '', { lang, toSend: 2, sent: 1, result } as Parameters<typeof getReply>[2])).not.toMatch(/Doc0\d|undefined/);
    }
  });
});

describe('fix message', () => {
  it('says an expired document has expired, not "Not expired"', () => {
    const r = { submissionKey: 'k', documentCode: 'IDS', documentType: 'Passport', outcome: 'fix', ruleFailed: 'expired', cutoffDate: '2026-12-16', evaluatedOn: '2026-12-16', rule: { valid_rule: 'Not expired', issued_within: 'No limit' } } as const;
    expect(documentMessage(r, 'en')).toBe('Fix needed. This document has expired. Please send one that expires on or after 16 Dec 2026.');
    expect(documentMessage(r, 'ar')).not.toMatch(/[A-Za-z]/);
    expect(documentMessage({ ...r, outcome: 'passed', ruleFailed: null }, 'ar')).not.toMatch(/[A-Za-z]/);
  });
});

const today = '2026-12-16';
const rule = (valid_rule: string, issued_within = 'No limit'): DocumentRule => ({ valid_rule, issued_within });
const RULES = {
  TL: rule('Not expired, with 30 days or more before it expires'), IDS: rule('Not expired'), ADR: rule('A tenancy contract must be in force', '3 months for a utility bill'),
  RES: rule('Signed, and names each person who may operate the account', '12 months'), BNK: rule('All pages of each month', '2 months'), MOA: rule('The latest version with all amendments'),
};
const finish = (r: DocumentRule, a: ReturnType<typeof sampleUpload>) => {
  const yes = { board: 'yes', pages: 'yes', register: 'yes', auditor: 'yes', latest: 'yes', amendments: 'yes', signed: 'yes', operators: 'yes', owners: 'yes', ownerSignature: 'yes' } as const;
  const keys = { RES: ['signed', 'operators'], BNK: ['pages'], MOA: ['latest', 'amendments'] }[Object.entries(RULES).find(([, v]) => v === r)![0]] ?? [];
  return { ...a!.answers, language: 'en' as const, confirmations: Object.fromEntries(keys.map((k) => [k, yes[k as keyof typeof yes]])) };
};

describe('sample files', () => {
  it.each(Object.keys(RULES) as (keyof typeof RULES)[])('%s: the clear sample goes to an officer, the old one needs a fix', (code) => {
    const r = RULES[code];
    const clear = finish(r, sampleUpload(r, 'clear', today));
    expect(answersComplete(r, clear)).toBe(true);
    expect(evaluateDocument(r, clear, today).outcome).toBe('passed');
    const old = sampleUpload(r, 'expired', today);
    if (code === 'MOA') expect(old).toBeNull(); // no date rule, so it cannot be out of date
    else expect(evaluateDocument(r, finish(r, old), today).outcome).toBe('fix');
  });
  it('the blurry sample is blurred and has the same dates as the clear one: the app does not judge blur', () => {
    expect(sampleUpload(RULES.TL, 'blurry', today)).toEqual({ ...sampleUpload(RULES.TL, 'clear', today), blurred: true });
  });
  it('says "expired" only for a document with an end date', () => {
    expect([RULES.TL, RULES.ADR, RULES.RES].map(sampleIsTooOld)).toEqual([false, false, true]);
  });
});

describe('reminder email', () => {
  const input: ReminderEmailInput = { name: 'Tariq Al Nuaimi', business: 'Oasis Palm Foods LLC', customerId: 'CU-00436', sent: 1, total: 3, inReview: true,
    documents: [{ name: 'Board resolution', rule: 'Send one issued on or after 16 Dec 2025.' }, { name: 'Passport', rule: null }] };
  it.each([['friendly', 'en'], ['formal', 'en'], ['friendly', 'ar'], ['formal', 'ar']] as const)('%s, %s: says what, how far, how to return and how to stop, and promises nothing', (tone, lang) => {
    const { subject, body } = buildReminderEmail(input, tone, lang);
    for (const part of ['Oasis Palm Foods LLC', 'CU-00436', 'Board resolution', '16 Dec 2025', 'Passport']) expect(body).toContain(part);
    expect(body).toMatch(lang === 'en' ? /open your Vault/ : /الخزنة/);
    expect(body).toMatch(lang === 'en' ? /To stop reminder emails/ : /لإيقاف رسائل التذكير/);
    expect(saysDecision(`${subject}\n${body}`)).toBe(false);
    expect(body).not.toMatch(/Doc0\d|undefined|null/);
  });
  it('asks for missing, requested and fix-needed files, never for held or passed ones', () => {
    const slot = (held: boolean, outcome?: 'passed' | 'fix' | 'person', reviewStatus = 'waiting') => ({ documentCode: 'TL', documentType: 'Trade license', slot: 1, slots: 1, held, latest: outcome ? { outcome, reviewStatus } : null }) as unknown as DocumentSlot;
    expect([slot(false), slot(false, 'fix'), slot(false, 'passed', 'requested')].map(stillToSend)).toEqual([true, true, true]);
    expect([slot(true), slot(false, 'passed'), slot(false, 'person'), slot(false, 'fix', 'decided')].map(stillToSend)).toEqual([false, false, false, false]);
  });
  it('the two tones differ', () => expect(buildReminderEmail(input, 'friendly', 'en').body).not.toBe(buildReminderEmail(input, 'formal', 'en').body));

  const now = Date.parse('2026-12-16T08:00:00Z');
  const row = (daysAgo: number, channel = 'email_preview', kind = 'review_outstanding') => ({ document_code: 'RES', channel, kind, sent_at: new Date(now - daysAgo * 86_400_000).toISOString() });
  it('allows one email a week and three in all (Doc06 A2), whichever document they named', () => {
    expect(canEmailReminder([], now).allowed).toBe(true);
    expect(canEmailReminder([row(6)], now).reason).toBe('one_per_week');
    expect(canEmailReminder([row(8)], now).allowed).toBe(true);
    expect(canEmailReminder([row(8), row(16), row(24)], now).reason).toBe('max_three');
  });
  it('does not count notices inside the app', () => expect(canEmailReminder([row(0, 'in_app'), row(1, 'in_app', 'vault_expiry_90d')], now)).toMatchObject({ allowed: true, totalSent: 0 }));
});
