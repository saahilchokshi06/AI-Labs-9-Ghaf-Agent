import { describe, expect, it } from 'vitest';
import {
  canCloseReview,
  canPerformAction,
  getActor,
  getRoleQueue,
  getRoleTiles,
  ticketsToCsv,
  type TicketRow,
} from '@/lib/staff';

const EMPTY_CHECKS = {
  right_type: false,
  readable: false,
  valid_and_current: false,
  matches_application: false,
  language: false,
};

function makeTicket(overrides: Partial<TicketRow> = {}): TicketRow {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    ticket_code: 'TK-0001',
    customer_id: 'CU-00436',
    document_code: 'IDS',
    ticket_type: 'document_check',
    status: 'new',
    possible_alteration: false,
    assigned_to: null,
    taken_by: null,
    decided_by: null,
    decided_at: null,
    checks: EMPTY_CHECKS,
    origin: 'seed',
    registered_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
    ...overrides,
  };
}

describe('Staff role rules and second-person rule (Doc07 s7)', () => {
  const so = getActor('SO-01');
  const co = getActor('CO-01');
  const sco = getActor('SCO-01');

  it('enforces the second-person rule: whoever took a ticket cannot approve it', () => {
    const awaitingBySameCo = makeTicket({ status: 'awaiting_compliance', taken_by: 'CO-01', assigned_to: 'CO-01' });
    const res1 = canPerformAction(co, awaitingBySameCo, 'approve');
    expect(res1.allowed).toBe(false);
    if (!res1.allowed) expect(res1.reason).toContain('Second-person rule');

    const exceptionBySameSco = makeTicket({ ticket_type: 'exception', status: 'awaiting_senior', taken_by: 'SCO-01' });
    const res2 = canPerformAction(sco, exceptionBySameSco, 'approve');
    expect(res2.allowed).toBe(false);
    if (!res2.allowed) expect(res2.reason).toContain('Second-person rule');

    const awaitingBySo = makeTicket({ status: 'awaiting_compliance', taken_by: 'SO-01', assigned_to: 'SO-01' });
    expect(canPerformAction(co, awaitingBySo, 'approve').allowed).toBe(true);
  });

  it('service officer can take new non-exception tickets and work own tickets, never approve or close review', () => {
    const newDoc = makeTicket({ status: 'new' });
    expect(canPerformAction(so, newDoc, 'take').allowed).toBe(true);
    expect(canPerformAction(co, newDoc, 'take').allowed).toBe(false);
    expect(canPerformAction(sco, newDoc, 'take').allowed).toBe(false);

    const ownOpen = makeTicket({ status: 'in_progress', assigned_to: 'SO-01', taken_by: 'SO-01' });
    expect(canPerformAction(so, ownOpen, 'update_checks').allowed).toBe(true);
    expect(canPerformAction(so, ownOpen, 'send_for_approval').allowed).toBe(true);
    expect(canPerformAction(so, ownOpen, 'ask_customer').allowed).toBe(true);
    expect(canPerformAction(so, ownOpen, 'possible_alteration').allowed).toBe(true);
    expect(canPerformAction(so, ownOpen, 'approve').allowed).toBe(false);
    expect(canCloseReview(so)).toBe(false);
  });

  it('compliance officer approves/returns awaiting_compliance and closes reviews, not exceptions', () => {
    const awaiting = makeTicket({ status: 'awaiting_compliance', taken_by: 'SO-01' });
    expect(canPerformAction(co, awaiting, 'approve').allowed).toBe(true);
    expect(canPerformAction(co, awaiting, 'return').allowed).toBe(true);
    expect(canCloseReview(co)).toBe(true);

    const exception = makeTicket({ ticket_type: 'exception', status: 'awaiting_senior' });
    expect(canPerformAction(co, exception, 'approve').allowed).toBe(false);
  });

  it('senior compliance officer approves/returns exceptions only and cannot close reviews', () => {
    const exception = makeTicket({ ticket_type: 'exception', status: 'awaiting_senior' });
    expect(canPerformAction(sco, exception, 'approve').allowed).toBe(true);
    expect(canPerformAction(sco, exception, 'return').allowed).toBe(true);

    const regular = makeTicket({ status: 'awaiting_compliance', taken_by: 'SO-01' });
    expect(canPerformAction(sco, regular, 'approve').allowed).toBe(false);
    expect(canCloseReview(sco)).toBe(false);
  });

  it('orders each role landing queue oldest first and computes role tiles', () => {
    const now = Date.parse('2026-12-09T12:00:00Z');
    const list: TicketRow[] = [
      makeTicket({ ticket_code: 'TK-2', status: 'new', registered_at: '2026-12-05T10:00:00Z' }),
      makeTicket({ ticket_code: 'TK-1', status: 'in_progress', assigned_to: 'SO-01', taken_by: 'SO-01', registered_at: '2026-12-02T10:00:00Z' }),
      makeTicket({ ticket_code: 'TK-3', status: 'waiting_on_customer', assigned_to: 'SO-01', taken_by: 'SO-01', registered_at: '2026-12-04T10:00:00Z' }),
      makeTicket({ ticket_code: 'TK-4', status: 'awaiting_compliance', possible_alteration: true, taken_by: 'SO-01', registered_at: '2026-12-03T10:00:00Z' }),
      makeTicket({ ticket_code: 'TK-5', ticket_type: 'exception', status: 'awaiting_senior', registered_at: '2026-12-01T10:00:00Z' }),
      makeTicket({ ticket_code: 'TK-6', status: 'closed', decided_by: 'CO-01', decided_at: '2026-12-08T10:00:00Z', registered_at: '2026-12-01T08:00:00Z' }),
    ];

    expect(getRoleQueue(so, list).map((t) => t.ticket_code)).toEqual(['TK-1', 'TK-2']);
    expect(getRoleQueue(co, list).map((t) => t.ticket_code)).toEqual(['TK-4']);
    expect(getRoleQueue(sco, list).map((t) => t.ticket_code)).toEqual(['TK-5']);

    expect(getRoleTiles(so, list, now)).toEqual({ newCount: 1, myTickets: 1, waitingOnCustomer: 1 });
    expect(getRoleTiles(co, list, now)).toEqual({ awaitingApproval: 1, possibleAlteration: 1, closedThisWeek: 1 });
    expect(getRoleTiles(sco, list, now)).toEqual({ exceptionsAwaiting: 1, closedThisWeek: 0 });
  });

  it('exports CSV without industry_risk or personal identifiers', () => {
    const csv = ticketsToCsv([makeTicket({ ticket_code: 'TK-0001', registered_at: '2026-12-05T00:00:00Z' })], Date.parse('2026-12-09T00:00:00Z'));
    expect(csv).toContain('ticket_code,status,registered_at,days_open,customer_id');
    expect(csv).toContain('TK-0001,new,2026-12-05,4,CU-00436');
    expect(csv).not.toContain('industry_risk');
  });
});