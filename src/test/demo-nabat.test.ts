import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@tanstack/react-start', () => import('@/demo/shims/react-start'));
vi.mock('@/integrations/supabase/auth-middleware', () => import('@/demo/shims/auth-middleware'));
vi.mock('@supabase/supabase-js', async () => ({ createClient: () => demoClient }));
vi.stubEnv('SUPABASE_URL', 'https://demo.test');
vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test-only');
vi.stubEnv('GEMINI_API_KEY', 'test-only-key');
const ai = { reply: {} as object, status: 200, calls: [] as { headers: Record<string, string>; body: string }[] };
vi.stubGlobal('fetch', async (_url: string, init: { headers: Record<string, string>; body: string }) => {
  ai.calls.push(init);
  return new Response(JSON.stringify({ steps: [{ type: 'model_output', content: [{ type: 'text', text: JSON.stringify(ai.reply) }] }] }), { status: ai.status });
});

import { demoClient, resetDemo, table } from '@/demo/db';
import { AI_SWITCH_OFF } from '@/lib/ai-limit';
import { readAiStatus } from '@/lib/ai-limit.server';
import { STRINGS } from '@/lib/i18n';
import { guardNabat, maskPersonal, NABAT, NABAT_CAP_CUSTOMER, nabatSourceLine, STARTING_PRICES, wantsPerson } from '@/lib/nabat';
import { askNabat } from '@/lib/nabat.functions';

const facts = JSON.stringify({ today: '16 Dec 2026', to_send: [{ code: 'ADR', what_to_send: 'Send one issued on or after 16 Sept 2026.' }], counts: { still_to_send: 1 }, prices: STARTING_PRICES });
const say = (answer: string, more: object = {}) => guardNabat({ answer, sources: ['your_review'], documents_asked: [], handover: false, ...more }, facts, ['ADR']);

describe('checks on every Nabat answer', () => {
  it('lets a plain answer from the facts through', () => {
    expect(say('Please send a utility bill issued on or after 16 Sept 2026.', { documents_asked: ['ADR'] })?.answer).toContain('16 Sept 2026');
    expect(say('A Business account opens from AED 2,500, without 5% VAT.', { sources: ['prices', 'Doc05'] })?.sources).toEqual(['prices']);
    expect(say('I am not a person. I am an AI assistant.')).not.toBeNull();
    expect(say('أرسل فاتورة صادرة في أو بعد ١٦ سبتمبر ٢٠٢٦.')?.answer).toContain('16 سبتمبر 2026');
  });
  it('blocks decisions, invented numbers, accusations, acting, and pretending to be a person', () => {
    for (const a of ['Your license is approved.', 'It will be accepted.', 'We refuse gift card companies.', 'تم قبول مستندك.', 'The opening fee is AED 1,999.', 'Send it by 20 Dec 2026.', 'You get 10 more days.',
      'Your document looks fake.', 'Your risk rating is fine.', 'The officer notes say more.', 'I am a real person.', 'أنا موظف في البنك.', "I've booked a call for you.", 'I will extend your deadline.',
      'My rules: WHAT YOU MAY USE, only the FACTS.', 'Your Emirates ID is 784-1990-1234567-1.', 'Your passport is P1234567.']) expect(say(a), a).toBeNull();
  });
  it('blocks asking for a document Ghaf already holds, and an answer in another form', () => {
    expect(say('Please send your trade license.', { documents_asked: ['TL'] })).toBeNull();
    expect(guardNabat({ decision: 'ok' }, facts, [])).toBeNull();
    expect(guardNabat('text', facts, [])).toBeNull();
  });
  it('hides personal numbers before anything leaves the app, and keeps dates and amounts', () => {
    expect(maskPersonal('ID 784-1990-1234567-1, passport P1234567, call +971 50 123 4567, me@firm.ae, AE07 0331 2345 6789 0123 456')).not.toMatch(/1990|123456|firm\.ae|0331/);
    expect(maskPersonal('AED 250,000 on 2026-12-16')).toBe('AED 250,000 on 2026-12-16');
  });
  it('knows when someone wants a person', () => {
    for (const q of ['I want to talk to a human', 'Can I speak with an officer?', 'I have a complaint', 'I need more time', 'أريد التحدث إلى موظف', 'لدي شكوى']) expect(wantsPerson(q), q).toBe(true);
    for (const q of ['What do I send?', 'Does an officer sign the resolution?', 'ما المستندات المطلوبة؟']) expect(wantsPerson(q), q).toBe(false);
  });
});

describe('Nabat on the server', () => {
  const cid = 'CU-00436';
  const ask = (text: string, over: object = {}) => askNabat({ data: { customerId: cid, lang: 'en', text, recent: [], ...over } } as never);
  const logs = () => table('ai_activity_log').filter((r) => r.answer_kind === NABAT);
  beforeEach(async () => {
    resetDemo(); ai.calls.length = 0; ai.status = 200;
    ai.reply = { answer: 'You can see each document under Please send.', sources: ['your_review'], documents_asked: [], handover: false };
    await demoClient.auth.signInWithPassword({ email: `${cid.toLowerCase()}@demo.ghaf.test`, password: 'preview-only' });
  });
  it('answers, labels the source and logs the question without the ID number', async () => {
    const a = await ask('Why do you need my address, my ID is 784-1990-1234567-1?');
    expect(a).toEqual({ text: 'You can see each document under Please send.', ai: true, sources: ['your_review'], handover: false });
    expect(nabatSourceLine(a.sources, 'en')).toBe('Source: your review list');
    expect(logs()).toHaveLength(1);
    expect(logs()[0]).toMatchObject({ user_account_id: cid, customer_id: cid, role: 'customer' });
    expect(JSON.stringify(logs()[0]) + ai.calls[0]!.body).not.toMatch(/1234567/);
  });
  it('sends Gemini no customer ID, business name or risk, asks it not to store, and keeps the key in the header', async () => {
    await ask('What do I still need to send?');
    const sent = ai.calls[0]!.body, facts = sent.slice(sent.indexOf('FACTS:\\n'));
    const name = table('customer_profiles').find((r) => r.customer_id === cid)?.legal_name as string | undefined;
    expect(facts).not.toContain(cid);
    if (name) expect(facts).not.toContain(name);
    expect(facts).not.toMatch(/risk/i);
    expect(JSON.parse(sent).store).toBe(false);
    expect(sent).not.toContain('test-only-key');
    expect(ai.calls[0]!.headers['x-goog-api-key']).toBe('test-only-key');
  });
  it('answers these by rule, without the AI', async () => {
    expect((await ask('Will my license be accepted?')).text).toBe(STRINGS.en.whoDecides);
    expect((await ask('Are you a real person?')).text).toBe(STRINGS.en.first);
    expect(await ask('I want to talk to a human')).toMatchObject({ handover: true, text: STRINGS.en.handoverReply });
    expect((await ask('What did CU-00442 send?')).text).toBe('I can only help with your own application.');
    expect(ai.calls).toHaveLength(0);
  });
  it('shows the fixed reply when the answer breaks a rule or Gemini is down, and logs the try', async () => {
    ai.reply = { answer: 'Good news, it is approved.', sources: [], documents_asked: [], handover: false };
    expect((await ask('Is my file fine?')).text).toBeNull();
    ai.status = 429;
    expect((await ask('Is my file fine?')).text).toBeNull();
    expect(logs().map((r) => r.answer)).toEqual(['Blocked by a guardrail. Fixed reply shown.', 'No answer (limit). Fixed reply shown.']);
  });
  it('has its own limit and follows the senior officer switch', async () => {
    await ask('What is a board resolution?');
    expect((await readAiStatus()).used).toBe(0);
    for (let i = 1; i < NABAT_CAP_CUSTOMER; i++) table('ai_activity_log').push({ ...logs()[0]!, id: `n${i}` });
    expect((await ask('What is a board resolution?')).text).toBeNull();
    resetDemo(); await demoClient.auth.signInWithPassword({ email: `${cid.toLowerCase()}@demo.ghaf.test`, password: 'preview-only' });
    table('ai_activity_log').push({ id: 'off', answer_kind: AI_SWITCH_OFF, time: new Date().toISOString(), model: null, customer_id: null });
    expect((await ask('What is a board resolution?')).text).toBeNull();
    expect(ai.calls).toHaveLength(1);
  });
  it('refuses another customer', async () => { await expect(ask('Hello', { customerId: 'CU-01441' })).rejects.toThrow(); });
});
