import { describe, expect, it } from 'vitest';
import { demoInsights } from '@/demo/insights';
import { buildSeed } from '@/demo/seed';
import { DEMO_ANSWER } from '@/demo/shims/ai-gateway';
import { checkAnswer } from '@/lib/ai-assist';
import { insightsResponseSchema, defaultInsightsDates } from '@/lib/insights';

type Row = Record<string, unknown>;
const at = (day: string, hour = '08') => `${day}T${hour}:00:00Z`;
const ticket = (id: string, over: Row): Row => ({ id, ticket_code: id, ticket_type: 'document_check', document_code: 'ADR', customer_id: 'CU-1', status: 'new', merged_into: null, taken_by: 'SO-01', decided_at: null, current_submission_key: `k-${id}`, ...over });
const h = (ticket_id: string, action: string, to_status: string, created_at: string, actor_role = 'compliance_officer', actor_id = 'CO-01'): Row => ({ ticket_id, action, to_status, created_at, actor_role, actor_id });
const check = (id: string, outcome: string, created_at: string, over: Row = {}): Row => ({ submission_key: `k-${id}`, outcome, created_at, document_code: 'ADR', rule_failed: null, response_language: 'en', ...over });

const db: Record<string, Row[]> = {
  tickets: [
    ticket('A', { status: 'closed', registered_at: at('2026-12-01'), decided_at: at('2026-12-03') }), // 2 days, agreed
    ticket('B', { status: 'closed', registered_at: at('2026-12-01'), decided_at: at('2026-12-07'), customer_id: 'CU-2' }), // 6 days, asked again first
    ticket('C', { registered_at: at('2026-12-10') }),
    ticket('D', { registered_at: at('2026-11-01') }), // open, opened before the period
    ticket('E', { ticket_type: 'callback', document_code: null, status: 'waiting_on_customer', registered_at: at('2026-12-10'), customer_id: 'CU-3' }),
  ],
  ticket_history: [
    h('A', 'accept_document', 'closed', at('2026-12-03')),
    h('B', 'ask_new_file', 'waiting_on_customer', at('2026-12-02'), 'service_officer', 'SO-01'), h('B', 'accept_document', 'closed', at('2026-12-07')),
    h('E', 'callback_suggested', 'waiting_on_customer', at('2026-12-10')),
    h('B', 'staff_note', 'waiting_on_customer', at('2026-12-03')),
  ],
  document_check_log: [check('A', 'passed', at('2026-12-01')), check('B', 'passed', at('2026-12-01')), check('C', 'fix', at('2026-12-10'), { rule_failed: 'issued_within', response_language: 'ar' })],
};
const run = (from: string, to: string, over: Row = {}) => insightsResponseSchema.omit({ filters: true }).parse(demoInsights((n) => db[n] ?? [], { p_from: from, p_to: to, p_document: '', p_type: '', ...over }, new Date('2026-12-16T08:00:00Z')));

describe('demo Insights figures', () => {
  const all = run('2026-12-01', '2026-12-16');
  it('takes the median from closed tickets, not from open ones', () => { expect(all.medianDays).toBe(4); });
  it('counts agreement only when the officers did not ask again', () => { expect(all.now.agreement).toEqual({ n: 1, d: 2 }); });
  it('counts a request once, without notes or call times', () => {
    expect(all.documents).toEqual([{ key: 'ADR', value: 1, baseline: 0 }]);
    expect(all.now.asked.n).toBe(1);
  });
  it('follows the dates everywhere', () => {
    const late = run('2026-12-09', '2026-12-16');
    expect(late.medianDays).toBeNull();
    expect(late.now.agreement).toEqual({ n: 0, d: 0 });
    expect(late.statuses.reduce((a, s) => a + s.value, 0)).toBe(2);
    expect(late.oldest).toEqual({ code: 'C', days: 6 });
    expect(late.reasons).toEqual([{ key: 'valid', value: 1 }]);
    expect(late.languages).toEqual([{ key: 'ar', total: 1, fix: 1, person: 0 }]);
  });
  it('uses the Dubai day', () => {
    const one = { tickets: [ticket('Z', { registered_at: '2026-12-15T21:00:00Z' })] } as Record<string, Row[]>; // 01:00 on 16 Dec in Dubai
    expect((demoInsights((n) => one[n] ?? [], { p_from: '2026-12-16', p_to: '2026-12-16' }).statuses as Row[]).length).toBe(1);
  });
});

describe('demo Insights on the seeded data', () => {
  const seed = buildSeed();
  const dates = defaultInsightsDates(new Date().toISOString());
  const r = insightsResponseSchema.omit({ filters: true }).parse(demoInsights((n) => seed[n] ?? [], { p_from: dates.from, p_to: dates.to }));
  it('fills every card', () => {
    expect(r.baseline).toEqual({ held: { n: 3340, d: 5529 }, asked: { n: 262, d: 874 }, agreement: { n: 6405, d: 6825 } });
    expect(r.medianDays).toBeGreaterThan(0);
    for (const list of [r.reasons, r.statuses, r.ages, r.baselineReasons]) expect(list.length).toBeGreaterThan(0);
    expect(r.documents.some((d) => d.value > 0)).toBe(true);
    expect(r.languages.map((l) => l.key)).toEqual(['ar', 'en']);
    expect(r.now.agreement.n).toBeGreaterThan(0);
    expect(r.now.agreement.n).toBeLessThan(r.now.agreement.d);
  });
});

describe('demo "Ask the AI"', () => {
  it('shows its fixed explanation: the answer check lets it through', () => expect(checkAnswer(JSON.parse(DEMO_ANSWER).answer, '{}', [], ['TL', 'ADR'], [])).toBe(true));
});
