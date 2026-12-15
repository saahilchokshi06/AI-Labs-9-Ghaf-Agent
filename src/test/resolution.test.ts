import { describe, expect, it } from 'vitest';
import { canResolve, outcomesFor, OUTCOME_STATUS, resolutionProblem, waitingTone } from '@/lib/resolution';

const so = { id: 'SO-01', role: 'service_officer' as const };
const co = { id: 'CO-01', role: 'compliance_officer' as const };
const sco = { id: 'SCO-01', role: 'senior_compliance_officer' as const };
const doc = { ticket_type: 'document_check' as const, assigned_to: 'SO-01', taken_by: 'SO-01' };

describe('ticket resolution (Doc07 s7)', () => {
  it('service officer sees only their three outcomes on a ticket they took', () => {
    expect(outcomesFor(so, { ...doc, status: 'in_progress' })).toEqual(['pass_to_compliance', 'ask_new_file', 'hand_to_compliance']);
  });
  it('compliance officer who took the ticket cannot accept it', () => {
    expect(canResolve({ id: 'SO-01', role: 'compliance_officer' }, { ...doc, status: 'awaiting_compliance' }, 'accept_document').allowed).toBe(false);
    expect(canResolve(co, { ...doc, status: 'awaiting_compliance' }, 'accept_document').allowed).toBe(true);
  });
  it('senior compliance decides exceptions only, with a reason', () => {
    expect(outcomesFor(sco, { ticket_type: 'exception', status: 'awaiting_senior', assigned_to: null, taken_by: null })).toEqual(['allow_exception', 'deny_exception']);
    expect(resolutionProblem({ outcome: 'deny_exception', reasonKey: null, message: null, note: '' })).not.toBeNull();
  });
  it('asking for a new file sets Waiting on customer and needs a polite message', () => {
    expect(OUTCOME_STATUS.ask_new_file).toBe('waiting_on_customer');
    expect(resolutionProblem({ outcome: 'ask_new_file', reasonKey: 'expired', message: 'Your file was rejected.', note: null })).not.toBeNull();
    expect(resolutionProblem({ outcome: 'ask_new_file', reasonKey: 'expired', message: 'Please send a valid one.', note: null })).toBeNull();
  });
  it('waiting turns amber at 3 and red at 5 working days', () => {
    expect(waitingTone(2)).toBe('normal'); expect(waitingTone(3)).toBe('amber'); expect(waitingTone(5)).toBe('red');
  });
});
