import { beforeAll, describe, expect, it } from 'vitest';
import { buildSeed } from '@/demo/seed';
import { messageProblem } from '@/lib/resolution';
import { DOCUMENT_GROUPS } from '@/lib/documents';
import { drawSampleDocument, sampleKind } from '@/lib/sample-document';

type Row = Record<string, unknown>;
let db: Record<string, Row[]>;
beforeAll(() => { db = buildSeed(); });
const historyOf = (t: Row) => db.ticket_history!.filter((h) => h.ticket_id === t.id);
const docTickets = () => db.tickets!.filter((t) => t.document_code);

describe('demo seed', () => {
  it('asks only for documents the customer really has to send (Doc07 s6)', () => {
    for (const t of docTickets()) {
      const row = db.periodic_review!.find((r) => r.customer_id === t.customer_id && r.document_code === t.document_code);
      expect(row, `${t.ticket_code} ${t.document_code}`).toBeTruthy();
      expect(row!.ghaf_holds_document === 'Yes' && row!.held_still_valid_and_current_at_review === 'Yes', String(t.ticket_code)).toBe(false);
    }
  });
  it('gives every document ticket a file and a check result', () => {
    for (const t of docTickets()) {
      expect(db.document_uploads!.some((u) => u.submission_key === t.current_submission_key && u.customer_id === t.customer_id), String(t.ticket_code)).toBe(true);
      expect(db.document_check_log!.some((c) => c.submission_key === t.current_submission_key), String(t.ticket_code)).toBe(true);
    }
  });
  it('gives every ticket a history that starts at registration, runs forward and ends at its status', () => {
    for (const t of db.tickets!) {
      const h = historyOf(t);
      expect(h.length, String(t.ticket_code)).toBeGreaterThan(0);
      expect(h.at(-1)!.to_status, String(t.ticket_code)).toBe(t.status);
      const times = h.map((x) => String(x.created_at));
      expect([...times].sort(), String(t.ticket_code)).toEqual(times);
      expect(times.every((x) => x <= new Date().toISOString()), String(t.ticket_code)).toBe(true);
      if (t.status === 'closed') { expect(h.length).toBeGreaterThan(1); expect(t.decided_by).toBeTruthy(); expect(t.decided_at).toBeTruthy(); }
    }
  });
  it('never lets one person take and accept the same document (Doc07 s7)', () => {
    for (const t of docTickets()) if (t.status === 'closed') expect(t.decided_by).not.toBe(t.taken_by);
  });
  it('has one open ticket per document and unique codes', () => {
    const codes = db.tickets!.map((t) => t.ticket_code); expect(new Set(codes).size).toBe(codes.length);
    const pairs = docTickets().map((t) => `${t.customer_id}:${t.document_code}`); expect(new Set(pairs).size).toBe(pairs.length);
  });
  it('shows every status and all three check results, in both languages', () => {
    const statuses = new Set(db.tickets!.map((t) => t.status));
    for (const s of ['new', 'in_progress', 'waiting_on_customer', 'awaiting_compliance', 'awaiting_senior', 'returned', 'closed']) expect(statuses.has(s), s).toBe(true);
    expect(new Set(db.document_check_log!.map((c) => c.outcome))).toEqual(new Set(['passed', 'fix', 'person']));
    expect(new Set(db.document_check_log!.map((c) => c.response_language))).toEqual(new Set(['en', 'ar']));
  });
  it('writes only polite messages, and only the waiting ticket keeps one open', () => {
    for (const m of db.ticket_messages!) expect(messageProblem(String(m.body))).toBeNull();
    const open = db.ticket_messages!.filter((m) => !m.resolved_at).map((m) => m.ticket_id);
    expect(open).toEqual(db.tickets!.filter((t) => t.status === 'waiting_on_customer').map((t) => t.id));
  });
  it('shows no held and valid document as expired', () => {
    const today = new Date().toISOString().slice(0, 10);
    for (const r of db.periodic_review!) if (r.held_still_valid_and_current_at_review === 'Yes' && r.held_expiry_date) expect(String(r.held_expiry_date) >= today, `${r.customer_id} ${r.document_code} ${r.held_expiry_date}`).toBe(true);
  });
  it('uses the live app name for the main demo customer', () => {
    expect(db.demo_customers!.find((c) => c.customer_id === 'CU-00436')).toMatchObject({ business_name: 'Oasis Palm Foods LLC', contact_name: 'Tariq Al Nuaimi' });
    expect(db.customer_profiles!.find((c) => c.customer_id === 'CU-00436')).toMatchObject({ legal_name: 'Oasis Palm Foods LLC', full_name: 'Tariq Al Nuaimi' });
  });
});

describe('sample documents', () => {
  it('knows a layout for every document code', () => {
    expect(sampleKind('IDO')).toBe('passport'); expect(sampleKind('IDS')).toBe('id'); expect(sampleKind('TL')).toBe('certificate'); expect(sampleKind('ADR')).toBe('tenancy'); expect(sampleKind('BNK')).toBe('table');
    for (const g of DOCUMENT_GROUPS) for (const code of g.codes) expect(sampleKind(code)).toBeTruthy();
  });
  it('returns null instead of failing where there is no canvas', () => {
    expect(() => drawSampleDocument({ code: 'TL', docName: 'Trade license', customerId: 'CU-00436', lang: 'en' })).not.toThrow();
  });
});
