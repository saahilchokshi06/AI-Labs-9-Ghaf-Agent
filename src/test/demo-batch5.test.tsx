import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

// The real server functions, run on the demo database, so the race is the real one.
vi.mock('@tanstack/react-start', () => import('@/demo/shims/react-start'));
vi.mock('@/integrations/supabase/auth-middleware', () => import('@/demo/shims/auth-middleware'));
// Mocked one level down: vitest mixes up a mocked module when two calls import it at the same moment.
vi.mock('@supabase/supabase-js', async () => ({ createClient: () => demoClient }));
vi.stubEnv('SUPABASE_URL', 'https://demo.test');
vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test-only');
vi.mock('@lovable.dev/ai-gateway', () => import('@/demo/shims/ai-gateway'));
vi.mock('@tanstack/react-router', async (orig) => ({ ...(await orig<object>()), Link: ({ children }: { children: React.ReactNode }) => <a href="#x">{children}</a> }));
vi.mock('@/components/ghaf/app-state', async () => { const { STRINGS } = await import('@/lib/i18n'); return { useAppState: () => ({ t: STRINGS.en, lang: 'en', customerId: 'CU-00436' }) }; });

import { demoClient, resetDemo, table } from '@/demo/db';
import { addDays, addMonths, isWorkingDay, monthWeeks, newCallCode, placeAt, shiftWeekday, slotAt, uaeDay } from '@/lib/callback-slots';
import { bookCall, changeMyCall } from '@/lib/callbacks.functions';
import { AI_DAILY_CAP, aiBlock } from '@/lib/ai-limit';
import { askStaffAI, getStaffAiStatus, setStaffAi } from '@/lib/ai-assist.functions';
import { ISSUE_OPTIONS, VALID_RULE_OPTIONS } from '@/lib/document-setup';
import { ruleText } from '@/lib/rule-text';
import { OfficerMessages } from '@/components/ghaf/OfficerMessages';

const signIn = (id: string) => demoClient.auth.signInWithPassword({ email: `${id.toLowerCase()}@demo.ghaf.test`, password: 'preview-only' });
let day = addDays(uaeDay(new Date()), 7);
while (!isWorkingDay(day)) day = addDays(day, 1);
const slot = slotAt(day, '14:00');
const at = (s: string) => table('tickets').filter((t) => t.ticket_type === 'callback' && t.status !== 'closed' && t.callback_slot === s);
const fill = (s: string, n: number) => { for (let i = 0; i < n; i++) table('tickets').push({ id: `0-fill-${i}`, ticket_code: `CB-9${i}00`, customer_id: 'CU-00440', ticket_type: 'callback', status: 'new', assigned_to: null, merged_into: null, callback_slot: s }); };
const staff = async () => (await (await import('@/lib/staff.functions')).readStaffAccounts()).length;
const book = (s = slot) => bookCall({ data: { customerId: 'CU-00436', slot: s, language: 'en', progressSummary: '0/3 sent' } });

beforeEach(() => resetDemo());

describe('call booking', () => {
  it('two bookings in the same second never overfill a time, and one of them gets it', async () => {
    await signIn('CU-00436');
    const room = await staff();
    fill(slot, room - 1);
    const done = await Promise.allSettled([book(), book()]);
    expect(at(slot)).toHaveLength(room);
    expect(done.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(String((done.find((r) => r.status === 'rejected') as PromiseRejectedResult).reason)).toMatch(/just taken/);
  });
  it('a move to a time that fills up puts the call back where it was', async () => {
    await signIn('CU-00436');
    const other = slotAt(day, '15:00');
    const { ticketCode } = await book(other);
    fill(slot, (await staff()) - 1);
    const done = await Promise.allSettled([book(), changeMyCall({ data: { customerId: 'CU-00436', code: ticketCode, slot, language: 'en' } })]);
    expect(at(slot)).toHaveLength(await staff());
    expect(done.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(table('tickets').find((t) => t.ticket_code === ticketCode)!.callback_slot).toBe(done[1]!.status === 'fulfilled' ? slot : other);
  });
  it('refuses a second call for the same customer at the same time', async () => {
    await signIn('CU-00436');
    await book();
    await expect(book()).rejects.toThrow(/already have a call/);
  });
  it('tries a new code when the first is already used', async () => {
    await signIn('CU-00436');
    const real = crypto.getRandomValues.bind(crypto);
    const spy = vi.spyOn(crypto, 'getRandomValues').mockImplementationOnce((a) => { (a as Uint32Array)[0] = 0; return a; }).mockImplementation(real as never);
    table('tickets').push({ id: 'used', ticket_code: 'CB-1000', customer_id: 'CU-00440', ticket_type: 'callback', status: 'closed', callback_slot: null, merged_into: null });
    const { ticketCode } = await book();
    spy.mockRestore();
    expect(ticketCode).toMatch(/^CB-\d{4}$/);
    expect(ticketCode).not.toBe('CB-1000');
  });
  it('orders two calls that see each other, and makes six-digit codes after three tries', () => {
    const t = ['a', 'b'].map((id) => ({ id, ticket_type: 'callback' as const, status: 'new' as const, callback_slot: slot }));
    expect([placeAt(slot, 'a', t, 1), placeAt(slot, 'b', t, 1), placeAt(slot, 'b', t, 2)]).toEqual(['wait', 'lost', 'fits']);
    expect(newCallCode(0)).toMatch(/^CB-\d{4}$/);
    expect(newCallCode(3)).toMatch(/^CB-\d{6}$/);
  });
});

describe('calendar views', () => {
  it('builds a month of full weeks from Monday', () => {
    const w = monthWeeks('2026-12-16');
    expect([w.length, w[0]![0], w.at(-1)![6]]).toEqual([5, '2026-11-30', '2027-01-03']);
    expect(monthWeeks('2027-02-10')).toHaveLength(4);
  });
  it('moves by month and by weekday', () => {
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonths('2026-12-16', 1)).toBe('2027-01-16');
    expect(shiftWeekday('2026-12-18', 1)).toBe('2026-12-21');
    expect(shiftWeekday('2026-12-21', -1)).toBe('2026-12-18');
  });
});

describe('staff AI limit', () => {
  const ask = () => askStaffAI({ data: { question: 'Why is a passport needed?', lang: 'en' } });
  it('stops at the daily cap, and yesterday does not count', async () => {
    await signIn('SO-01');
    const add = (n: number, time: string) => { for (let i = 0; i < n; i++) table('ai_activity_log').push({ id: `${time}-${i}`, model: 'm', answer_kind: 'explain', time }); };
    const before = (await getStaffAiStatus()).used;
    add(AI_DAILY_CAP, new Date(Date.now() - 2 * 86_400_000).toISOString());
    expect((await getStaffAiStatus()).used).toBe(before);
    await ask();
    expect((await getStaffAiStatus()).used).toBe(before + 1);
    add(AI_DAILY_CAP, new Date().toISOString());
    await expect(ask()).rejects.toThrow(/limit of 100 answers/);
  });
  it('only the senior compliance officer can switch it off, for everyone', async () => {
    await signIn('CO-01');
    await expect(setStaffAi({ data: { on: false } })).rejects.toThrow(/senior compliance officer/);
    await signIn('SCO-01');
    await setStaffAi({ data: { on: false } });
    await signIn('SO-01');
    expect(await getStaffAiStatus()).toMatchObject({ on: false, canSwitch: false });
    await expect(ask()).rejects.toThrow(/turned off/);
    await new Promise((r) => setTimeout(r, 5));
    await signIn('SCO-01');
    await setStaffAi({ data: { on: true } });
    expect((await getStaffAiStatus()).on).toBe(true);
  });
  it('lets fixed replies through at the cap, not when off', () => {
    expect(aiBlock({ on: true, used: 100, cap: 100 }, false)).toBeNull();
    expect(aiBlock({ on: false, used: 0, cap: 100 }, false)).toMatch(/turned off/);
  });
});

describe('officer messages in Nabat', () => {
  it('shows who wrote it, the document and the text, oldest first', () => {
    render(<OfficerMessages messages={[{ documentCode: 'ADR', body: 'Second', createdAt: '2026-12-15T08:00:00Z' }, { documentCode: 'IDS', body: 'First', createdAt: '2026-12-14T08:00:00Z' }]} />);
    expect(screen.getAllByText('Message from a service officer')).toHaveLength(2);
    expect(screen.getByText('First').compareDocumentPosition(screen.getByText('Second')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText(/A person wrote this/)).toBeTruthy();
  });
});

describe('Arabic rule text', () => {
  it('covers every rule option, and leaves unknown text alone', () => {
    for (const o of [...VALID_RULE_OPTIONS, ...ISSUE_OPTIONS]) expect(ruleText(o, 'ar')).not.toMatch(/[A-Za-z]/);
    expect(ruleText('A new rule', 'ar')).toBe('A new rule');
    expect(ruleText('Not expired', 'en')).toBe('Not expired');
  });
});
