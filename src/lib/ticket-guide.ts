// Where a ticket is, what it waits for and who acts next (Doc07 s4, s7). Pure and client-safe.
import type { TicketRow } from './staff';

type TicketLike = Pick<TicketRow, 'ticket_type' | 'status' | 'document_code'>;

/** A ticket about the customer, not about one document: a higher-risk or referred customer. */
export const isCustomerReview = (tk: Pick<TicketRow, 'ticket_type' | 'document_code'>) => tk.ticket_type === 'person_review' && !tk.document_code;

export type FlowKey = 'received' | 'officer' | 'compliance' | 'senior' | 'booked' | 'confirmed' | 'closed';

/** The ticket's own steps. `step` is the one it is on; a closed ticket is past the last one. */
export function ticketFlow(tk: TicketLike): { steps: FlowKey[]; step: number } {
  const closed = tk.status === 'closed';
  if (tk.ticket_type === 'callback') return { steps: ['booked', 'confirmed', 'closed'], step: closed ? 3 : tk.status === 'in_progress' ? 1 : 0 };
  if (tk.ticket_type === 'exception' || tk.status === 'awaiting_senior') return { steps: ['received', 'senior', 'closed'], step: closed ? 3 : 1 };
  return { steps: ['received', 'officer', 'compliance', 'closed'], step: closed ? 4 : tk.status === 'new' ? 0 : tk.status === 'awaiting_compliance' ? 2 : 1 };
}

export type GuideKey = 'callNew' | 'callSuggested' | 'callConfirmed' | 'exception' | 'customerSenior' | 'customerCompliance' | 'customerOfficer'
  | 'docNew' | 'docCheck' | 'docNoFile' | 'docCustomer' | 'docCompliance' | 'docReturned' | 'closed';
export type GuideWho = 'anyone' | 'customer' | 'service' | 'compliance' | 'senior' | 'nobody';

export function ticketGuide(tk: TicketLike, hasFile: boolean): { key: GuideKey; who: GuideWho } {
  if (tk.status === 'closed') return { key: 'closed', who: 'nobody' };
  if (tk.ticket_type === 'callback') {
    return tk.status === 'new' ? { key: 'callNew', who: 'anyone' } : tk.status === 'waiting_on_customer' ? { key: 'callSuggested', who: 'customer' } : { key: 'callConfirmed', who: 'anyone' };
  }
  if (tk.ticket_type === 'exception') return { key: 'exception', who: 'senior' };
  if (tk.status === 'waiting_on_customer') return { key: 'docCustomer', who: 'customer' };
  if (tk.status === 'awaiting_senior') return { key: 'customerSenior', who: 'senior' };
  if (isCustomerReview(tk)) return tk.status === 'awaiting_compliance' ? { key: 'customerCompliance', who: 'compliance' } : { key: 'customerOfficer', who: 'service' };
  if (tk.status === 'awaiting_compliance') return { key: 'docCompliance', who: 'compliance' };
  if (tk.status === 'returned') return { key: 'docReturned', who: 'service' };
  if (tk.status === 'new') return { key: 'docNew', who: 'service' };
  return { key: hasFile ? 'docCheck' : 'docNoFile', who: 'service' };
}
