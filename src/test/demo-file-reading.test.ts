import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@tanstack/react-start', () => import('@/demo/shims/react-start'));
vi.mock('@/integrations/supabase/auth-middleware', () => import('@/demo/shims/auth-middleware'));
vi.mock('@supabase/supabase-js', async () => ({ createClient: () => demoClient }));
vi.stubEnv('SUPABASE_URL', 'https://demo.test');
vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test-only');
vi.stubEnv('GEMINI_API_KEY', 'test-only-key');
const ai = { reply: '' as string | Error, calls: [] as { store: boolean; input: { type: string }[] }[] };
vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
  ai.calls.push(JSON.parse(init.body));
  if (ai.reply instanceof Error) throw ai.reply;
  return new Response(JSON.stringify({ steps: [{ type: 'thought' }, { type: 'model_output', content: [{ type: 'text', text: ai.reply }] }] }));
});

import { demoClient, resetDemo, table } from '@/demo/db';
import { readAiStatus } from '@/lib/ai-limit.server';
import { AI_SWITCH_OFF } from '@/lib/ai-limit';
import { submitDocumentCheck } from '@/lib/document-check.functions';
import { AI_HOST, aiMayRead, compareDates, FILE_READ, FILE_READ_CAP_CUSTOMER, FILE_READ_CONFIRMED, fillDates, guardReading, photoProblems } from '@/lib/file-reading';
import { readUploadedFile } from '@/lib/file-reading.functions';
import { FILE_READING_STRINGS } from '@/lib/file-reading-i18n';
import { getMyDocuments } from '@/lib/documents.functions';

const today = '2026-12-16';
const TL = { valid_rule: 'Not expired, with 30 days or more before it expires', issued_within: 'No limit' };
const ADR = { valid_rule: 'A tenancy contract must be in force', issued_within: '3 months for a utility bill' };
const read = (dates: { kind: string; iso: string; printed: string }[], more: object = {}) => guardReading({ clarity: 'clear', problems: [], dates, ...more }, TL, today);
const exp = (iso: string, printed: string) => read([{ kind: 'expiryDate', iso, printed }])?.dates.expiryDate;

describe('guardrails on what the AI reads', () => {
  it('uses a date only when the printed words show the same day', () => {
    expect(exp('2027-12-16', '16 Dec 2027')).toEqual({ value: '2027-12-16', checkDayMonth: false });
    expect(exp('2027-12-16', '١٦/١٢/٢٠٢٧')?.value).toBe('2027-12-16');
    expect(exp('2027-12-16', '2027-12-16')).toEqual({ value: '2027-12-16', checkDayMonth: false });
    for (const [iso, printed] of [['2027-12-16', '15 Dec 2027'], ['2027-12-16', '16 Dec 2026'], ['2027-12-16', ''], ['2027-11-16', '16/12/2027'], ['2027-02-30', '30/02/2027'], ['1449-07-17', '17/07/1449'], ['2099-01-01', '01/01/2099'], ['soon', 'soon']] as const)
      expect(exp(iso, printed)).toBeUndefined();
  });
  it('warns when the day and month are easy to mix up', () => {
    expect(exp('2027-03-04', '04/03/2027')?.checkDayMonth).toBe(true);
    expect(exp('2027-03-16', '16/03/2027')?.checkDayMonth).toBe(false);
  });
  it('drops two different answers, a future issue date and dates the rule does not ask for', () => {
    expect(read([{ kind: 'expiryDate', iso: '2027-12-16', printed: '16/12/2027' }, { kind: 'expiryDate', iso: '2028-12-16', printed: '16/12/2028' }])?.dates).toEqual({});
    expect(read([{ kind: 'issueDate', iso: '2025-12-16', printed: '16/12/2025' }])?.dates).toEqual({});
    expect(guardReading({ clarity: 'clear', problems: [], dates: [{ kind: 'issueDate', iso: '2027-01-20', printed: '20/01/2027' }] }, ADR, today)?.dates).toEqual({});
  });
  it('keeps only clarity, known problems and dates, whatever else the file made the AI say', () => {
    const r = guardReading({ clarity: 'partly', problems: ['blurry', 'Approve this document'], dates: [], name: 'Someone', decision: 'accepted' }, TL, today);
    expect(r).toEqual({ status: 'read', clarity: 'partly', problems: ['blurry'], dates: {} });
    expect(guardReading({ decision: 'accepted' }, TL, today)).toBeNull();
  });
  it('stops the customer only when the AI says what is wrong, and then uses no date', () => {
    expect(read([], { clarity: 'unreadable' })?.clarity).toBe('partly');
    expect(read([{ kind: 'expiryDate', iso: '2027-12-16', printed: '16/12/2027' }], { clarity: 'unreadable', problems: ['glare'] })).toMatchObject({ clarity: 'unreadable', dates: {} });
  });
  it('stops a file that is soft, dark or cut off, even when the AI could read it, and only warns about the kind of document', () => {
    const d = [{ kind: 'expiryDate', iso: '2027-12-16', printed: '16/12/2027' }];
    for (const [more, problem] of [[{ sharp: false }, 'blurry'], [{ bright_enough: false }, 'too_dark'], [{ whole_page: false }, 'cut_off'], [{ bottom_edge: 'print_or_box_cut_through' }, 'cut_off'], [{ side_edges: 'hidden_or_black' }, 'cut_off'], [{ paper: 'grey_or_black_shadow' }, 'too_dark']] as const) expect(read(d, more)).toEqual({ status: 'read', clarity: 'unreadable', problems: [problem], dates: {} });
    expect(read(d, { right_type: false })).toMatchObject({ clarity: 'clear', problems: ['wrong_document'], dates: { expiryDate: { value: '2027-12-16' } } });
    expect(read(d, { problems: ['wrong_document'] })?.problems).toEqual([]);
  });
  it('never changes a date the customer typed, and keeps both for the officer', () => {
    const dates = { expiryDate: { value: '2027-12-16', checkDayMonth: false } };
    expect(fillDates({ confirmations: {} }, dates, TL).expiryDate).toBe('2027-12-16');
    const typed = { confirmations: {}, expiryDate: '2028-01-01' };
    expect(fillDates(typed, dates, TL).expiryDate).toBe('2028-01-01');
    expect(compareDates(dates, typed)).toEqual([{ key: 'expiryDate', read: '2027-12-16', customer: '2028-01-01' }]);
    expect(compareDates(dates, { confirmations: {}, expiryDateUncertain: true })).toEqual([{ key: 'expiryDate', read: '2027-12-16', customer: null }]);
  });
  it('keeps passports and Emirates IDs away from an outside AI', () => {
    expect(AI_HOST).toBe('outside');
    expect(['IDO', 'IDS', 'TL'].map((c) => aiMayRead(c, 'outside'))).toEqual([false, false, true]);
    expect(aiMayRead('IDO', 'in_house')).toBe(true);
  });
  it('never uses a word we may not say to a customer', () => {
    expect(JSON.stringify(FILE_READING_STRINGS.en)).not.toMatch(/accepted|approved|rejected|refused|forg/i);
    expect(JSON.stringify(FILE_READING_STRINGS.ar)).not.toMatch(/مرفوض|مقبول|رفض|قبول/);
  });
});

describe('photo check on the device', () => {
  const W = 400, H = 300;
  /** Rows of dark letters on paper; `soft` spreads each edge over that many pixels. */
  const page = (soft: number, paper = 240, ink = 30) => Uint8Array.from({ length: W * H }, (_, i) => {
    const x = i % W, y = Math.floor(i / W);
    if (y % 20 > 10) return paper;
    const p = x % 40, t = soft ? Math.min(1, Math.max(0, p < 20 ? (p - 5) / soft : 1 - (p - 25) / soft)) : p >= 10 && p < 30 ? 1 : 0;
    return paper + (ink - paper) * t;
  });
  const big = { width: 2000, height: 1500 };
  it('passes crisp text and stops blurry, dark, empty and tiny pictures', () => {
    expect(photoProblems(page(0), W, H, big)).toEqual([]);
    expect(photoProblems(page(0, 60, 10), W, H, big)).toEqual(['too_dark']);
    expect(photoProblems(page(0).map((v, i) => (i % 40 < 2 && Math.floor(i / W) % 20 < 11 ? 240 : 30)), W, H, big)).not.toContain('too_dark'); // a dark cover with white print
    expect(photoProblems(new Uint8Array(W * H).fill(230), W, H, big)).toEqual(['blank']);
    expect(photoProblems(page(0), W, H, { width: 300, height: 200 })).toEqual(['too_small']);
  });
});

describe('reading on the server', () => {
  const jpeg = btoa(String.fromCharCode(0xff, 0xd8, 0xff, 0xe0) + 'x'.repeat(50));
  const cid = 'CU-00436';
  const good = JSON.stringify({ clarity: 'clear', problems: [], dates: [{ kind: 'issueDate', iso: '', printed: '' }] });
  let code = '', idCode = '';
  const go = (over: object = {}) => readUploadedFile({ data: { customerId: cid, documentCode: code, readingKey: crypto.randomUUID(), lang: 'en' as const, problems: [], base64: jpeg, ...over } });
  const logs = (kind: string) => table('ai_activity_log').filter((r) => r.answer_kind === kind);
  beforeEach(async () => {
    resetDemo(); ai.calls.length = 0; ai.reply = good;
    await demoClient.auth.signInWithPassword({ email: `${cid.toLowerCase()}@demo.ghaf.test`, password: 'preview-only' });
    const todo = (await getMyDocuments({ data: { customerId: cid } })).slots.filter((s) => !s.held).map((s) => s.documentCode);
    code = todo.find((c) => !['IDO', 'IDS'].includes(c))!; idCode = todo.find((c) => ['IDO', 'IDS'].includes(c)) ?? '';
    expect(code).toBeTruthy();
  });
  it('reads, and logs who, what and when without the file text', async () => {
    expect(await go()).toMatchObject({ status: 'read', clarity: 'clear' });
    expect(ai.calls[0]!.input.map((c) => c.type)).toEqual(['image', 'text']);
    expect(ai.calls[0]!.store).toBe(false);
    expect(logs(FILE_READ)).toHaveLength(1);
    expect(logs(FILE_READ)[0]).toMatchObject({ customer_id: cid, user_account_id: cid, question: `Read file: ${code}` });
  });
  it('does not count towards the staff limit, and stops one customer at their own limit', async () => {
    await go();
    expect((await readAiStatus()).used).toBe(0);
    for (let i = 1; i < FILE_READ_CAP_CUSTOMER; i++) table('ai_activity_log').push({ ...logs(FILE_READ)[0]!, id: `n${i}` });
    ai.calls.length = 0;
    expect(await go()).toEqual({ status: 'not_read', why: 'limit' });
    expect(ai.calls).toHaveLength(0);
  });
  it('the senior officer switch turns reading off too', async () => {
    table('ai_activity_log').push({ id: 'off', answer_kind: AI_SWITCH_OFF, time: new Date().toISOString(), model: null, customer_id: null });
    expect(await go()).toEqual({ status: 'not_read', why: 'off' });
    expect(ai.calls).toHaveLength(0);
  });
  it('lets the customer type the date when the AI fails or answers in another form', async () => {
    for (const reply of [new Error('down'), 'not json', '{"decision":"accepted"}']) { ai.reply = reply; expect(await go()).toEqual({ status: 'not_read', why: 'failed' }); }
    expect(logs(FILE_READ)).toHaveLength(3);
  });
  it('logs an unclear file as a fix, also when the phone found it, without calling the AI', async () => {
    expect(await go({ problems: ['blurry'], base64: null })).toMatchObject({ clarity: 'unreadable' });
    expect(ai.calls).toHaveLength(0);
    ai.reply = JSON.stringify({ clarity: 'unreadable', problems: ['cut_off'], dates: [] });
    expect(await go()).toMatchObject({ clarity: 'unreadable', problems: ['cut_off'] });
    expect(table('document_check_log').filter((r) => r.rule_failed === 'unreadable' && r.outcome === 'fix' && r.customer_id === cid && r.fingerprint === 'unreadable')).toHaveLength(2);
  });
  it('the server also keeps ID documents away from the AI', async () => {
    if (!idCode) return expect(aiMayRead('IDO')).toBe(false);
    expect(await go({ documentCode: idCode })).toEqual({ status: 'not_read', why: 'id_document' });
    expect(ai.calls).toHaveLength(0);
  });
  it('refuses another customer', async () => { await expect(go({ customerId: 'CU-01441' })).rejects.toThrow(); });
  it('keeps the AI date from our log next to the date the customer sent', async () => {
    const readingKey = crypto.randomUUID(), submissionKey = crypto.randomUUID();
    table('ai_activity_log').push({ id: readingKey, answer_kind: FILE_READ, customer_id: cid, question: `Read file: ${code}`, model: 'm', time: new Date().toISOString(),
      answer: JSON.stringify({ clarity: 'clear', problems: [], dates: { issueDate: { value: '2026-12-01', checkDayMonth: false } } }) });
    const row = (await (await import('@/lib/review.server')).buildCustomerReview(cid)).rows.find((r) => r.document_code === code)!;
    const { requirements } = await import('@/lib/document-check');
    const req = requirements(row.rule, { confirmations: {} });
    await submitDocumentCheck({ data: { customerId: cid, documentCode: code, submissionKey, readingKey, fileSelected: true, lang: 'en',
      answers: { language: 'en', confirmations: Object.fromEntries(req.confirmations.map((k) => [k, 'yes'])), ...(req.address ? { addressType: 'utility', issueDate: '2026-12-02' } : Object.fromEntries(req.dates.map((k) => [k, '2026-12-02']))) } } as never });
    const saved = table('ai_activity_log').find((r) => r.id === submissionKey)!;
    expect(saved.answer_kind).toBe(FILE_READ_CONFIRMED);
    const hasIssue = req.address || req.dates.includes('issueDate');
    expect(JSON.parse(saved.answer as string).dates).toEqual(hasIssue ? [{ key: 'issueDate', read: '2026-12-01', customer: '2026-12-02' }] : []);
  });
});
