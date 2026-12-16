import { describe, expect, it } from 'vitest';
import { canResolve, canRelease, outcomesFor } from '@/lib/resolution';
import { assigneeRoleFor, canPerformAction, type TicketStatus, type TicketType } from '@/lib/staff';
import { ticketFlow, ticketGuide } from '@/lib/ticket-guide';
import { TICKET_STRINGS } from '@/lib/ticket-i18n';

const so = { id: 'SO-01', role: 'service_officer' as const };
const co = { id: 'CO-01', role: 'compliance_officer' as const };
const sco = { id: 'SCO-01', role: 'senior_compliance_officer' as const };
const tk = (ticket_type: TicketType, status: TicketStatus, document_code: string | null, owner: string | null = null) => ({ ticket_type, status, document_code, assigned_to: owner, taken_by: owner });

describe('ticket steps and guidance', () => {
  it('puts a closed ticket past its last step, whatever the customer still has to send', () => {
    for (const type of ['document_check', 'person_review', 'exception', 'callback'] as const) {
      const f = ticketFlow(tk(type, 'closed', null));
      expect(f.step).toBe(f.steps.length);
    }
  });
  it('follows a document ticket from received to compliance', () => {
    const steps = (['new', 'in_progress', 'waiting_on_customer', 'returned', 'awaiting_compliance'] as const).map((s) => ticketFlow(tk('document_check', s, 'ADR')).step);
    expect(steps).toEqual([0, 1, 1, 1, 2]);
  });
  it('says who acts next (Doc07 s7)', () => {
    expect(ticketGuide(tk('document_check', 'awaiting_compliance', 'ADR'), true).who).toBe('compliance');
    expect(ticketGuide(tk('exception', 'new', null), false).who).toBe('senior');
    expect(ticketGuide(tk('person_review', 'awaiting_senior', null), false)).toEqual({ key: 'customerSenior', who: 'senior' });
    expect(ticketGuide(tk('document_check', 'waiting_on_customer', 'ADR'), true).who).toBe('customer');
    expect(ticketGuide(tk('document_check', 'in_progress', 'ADR'), false).key).toBe('docNoFile');
    expect(ticketGuide(tk('callback', 'new', null), false).key).toBe('callNew');
  });
  it('has the same wording keys in English and Arabic', () => {
    expect(Object.keys(TICKET_STRINGS.ar.guide.text)).toEqual(Object.keys(TICKET_STRINGS.en.guide.text));
    expect(Object.keys(TICKET_STRINGS.ar.flow)).toEqual(Object.keys(TICKET_STRINGS.en.flow));
  });
});

describe('each kind of ticket has only its own actions', () => {
  it('a call has no document outcomes, is not taken, released or assigned', () => {
    const open = tk('callback', 'in_progress', null, 'SO-01');
    expect(outcomesFor(so, open)).toEqual([]);
    expect(canPerformAction(so, tk('callback', 'new', null), 'take').allowed).toBe(false);
    expect(canRelease(so, open)).toBe(false);
    expect(assigneeRoleFor(open)).toBeNull();
  });
  it('a customer review never asks for a new file', () => {
    expect(outcomesFor(co, tk('person_review', 'awaiting_compliance', null, 'SO-01'))).toEqual(['accept_document', 'return_to_officer']);
    expect(outcomesFor(sco, tk('person_review', 'awaiting_senior', null))).toEqual(['allow_exception', 'deny_exception']);
    expect(canResolve(so, tk('person_review', 'in_progress', null, 'SO-01'), 'pass_to_compliance').allowed).toBe(true);
  });
});
