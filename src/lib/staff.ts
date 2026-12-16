import { z } from 'zod';
import { customerIdSchema } from './accounts';

export const STAFF_ACTORS = [
  { id: 'SO-01', role: 'service_officer', landingTab: 'my_work' },
  { id: 'CO-01', role: 'compliance_officer', landingTab: 'approvals' },
  { id: 'SCO-01', role: 'senior_compliance_officer', landingTab: 'exceptions' },
] as const;

export type StaffRole = (typeof STAFF_ACTORS)[number]['role'];
/** Any staff user ID: the three demo IDs plus IDs a senior compliance officer creates (SO-02, CO-03, ...). */
export type StaffActorId = string;
export interface StaffActor { id: StaffActorId; role: StaffRole; landingTab: 'my_work' | 'approvals' | 'exceptions' }
const LANDING: Record<StaffRole, StaffActor['landingTab']> = { service_officer: 'my_work', compliance_officer: 'approvals', senior_compliance_officer: 'exceptions' };
/** The signed-in staff member, from their own account ID and role (never a fixed list). */
export function actorFromViewer(viewer: { accountId: string; role: string } | null | undefined): StaffActor | null {
  if (!viewer || !(viewer.role in LANDING)) return null;
  const role = viewer.role as StaffRole;
  return { id: viewer.accountId, role, landingTab: LANDING[role] };
}
/** Who can use the assign dropdown on a ticket (Doc07 s7: people decide; CO and SCO share out the work). */
export function canAssign(actor: { role: StaffRole }): boolean {
  return actor.role === 'compliance_officer' || actor.role === 'senior_compliance_officer';
}
/** The role a ticket can be assigned to, from where it is in the flow. Closed tickets are not assigned; a call belongs to whoever confirms it. */
export function assigneeRoleFor(ticket: Pick<TicketRow, 'ticket_type' | 'status'>): StaffRole | null {
  if (ticket.status === 'closed' || ticket.ticket_type === 'callback') return null;
  if (ticket.ticket_type === 'exception' || ticket.status === 'awaiting_senior') return 'senior_compliance_officer';
  if (ticket.status === 'awaiting_compliance') return 'compliance_officer';
  return 'service_officer';
}
export type TicketType = 'document_check' | 'person_review' | 'exception' | 'callback';
export type TicketStatus =
  | 'new'
  | 'in_progress'
  | 'waiting_on_customer'
  | 'awaiting_compliance'
  | 'awaiting_senior'
  | 'returned'
  | 'closed';

export const FIVE_CHECK_KEYS = [
  'right_type',
  'readable',
  'valid_and_current',
  'matches_application',
  'language',
] as const;
export type FiveCheckKey = (typeof FIVE_CHECK_KEYS)[number];
export type FiveChecks = Record<FiveCheckKey, boolean>;

export interface TicketRow {
  id: string;
  ticket_code: string;
  customer_id: string;
  document_code: string | null;
  ticket_type: TicketType;
  status: TicketStatus;
  possible_alteration: boolean;
  assigned_to: string | null;
  taken_by: string | null;
  decided_by: string | null;
  decided_at: string | null;
  checks: FiveChecks;
  origin: 'event' | 'seed';
  registered_at: string;
  updated_at: string;
  callback_slot?: string | null;
  callback_language?: string | null;
  progress_snapshot?: string | null;
  current_submission_key?: string | null;
}

export interface TicketHistoryRow {
  id: string;
  ticket_id: string;
  ticket_code: string;
  actor_id: string;
  actor_role: string;
  action: string;
  from_status: string | null;
  to_status: string;
  detail: string | null;
  created_at: string;
}

export type TicketAction =
  | 'take'
  | 'update_checks'
  | 'send_for_approval'
  | 'ask_customer'
  | 'possible_alteration'
  | 'approve'
  | 'return';

export const checksSchema = z.object({
  right_type: z.boolean(),
  readable: z.boolean(),
  valid_and_current: z.boolean(),
  matches_application: z.boolean(),
  language: z.boolean(),
}).strict();

export const staffActorIdSchema = z.string().regex(/^(SO|CO|SCO)-\d{2}$/);

export const ticketActionSchema = z.object({
  actorId: staffActorIdSchema,
  ticketId: z.uuid(),
  action: z.enum(['take', 'update_checks', 'send_for_approval', 'ask_customer', 'possible_alteration', 'approve', 'return']),
  checks: checksSchema.optional(),
}).strict();

export const customerLookupSchema = z.object({
  customerId: customerIdSchema,
}).strict();

export const closeReviewSchema = z.object({
  actorId: staffActorIdSchema,
  customerId: customerIdSchema,
}).strict();

export function getActor(id: StaffActorId): StaffActor {
  const found = STAFF_ACTORS.find((a) => a.id === id) ?? STAFF_ACTORS[0];
  return { id: found.id, role: found.role, landingTab: found.landingTab };
}

export function normalizeChecks(raw: unknown): FiveChecks {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    right_type: Boolean(obj['right_type']),
    readable: Boolean(obj['readable']),
    valid_and_current: Boolean(obj['valid_and_current']),
    matches_application: Boolean(obj['matches_application']),
    language: Boolean(obj['language']),
  };
}

export function canPerformAction(
  actor: { id: string; role: StaffRole },
  ticket: Pick<TicketRow, 'ticket_type' | 'status' | 'assigned_to' | 'taken_by'>,
  action: TicketAction,
): { allowed: true } | { allowed: false; reason: string } {
  if (action === 'take') {
    if (actor.role !== 'service_officer') return { allowed: false, reason: 'Only a service officer can take a ticket.' };
    if (ticket.ticket_type === 'exception') return { allowed: false, reason: 'Exception tickets go to a senior compliance officer.' };
    if (ticket.ticket_type === 'callback') return { allowed: false, reason: 'Confirm the call instead of taking it.' };
    if (ticket.status !== 'new') return { allowed: false, reason: 'Only New tickets can be taken.' };
    return { allowed: true };
  }
  if (action === 'update_checks' || action === 'send_for_approval' || action === 'ask_customer' || action === 'possible_alteration') {
    if (actor.role !== 'service_officer') return { allowed: false, reason: 'Only a service officer can work this ticket.' };
    if (ticket.assigned_to !== actor.id) return { allowed: false, reason: 'Take the ticket before acting on it.' };
    if (ticket.status !== 'in_progress' && ticket.status !== 'returned') {
      return { allowed: false, reason: 'Ticket is not open for service officer action.' };
    }
    return { allowed: true };
  }
  if (action === 'approve' || action === 'return') {
    if (action === 'approve' && ticket.taken_by && ticket.taken_by === actor.id) {
      return { allowed: false, reason: 'Second-person rule: whoever took a ticket cannot approve it.' };
    }
    if (actor.role === 'compliance_officer') {
      if (ticket.status !== 'awaiting_compliance') {
        return { allowed: false, reason: 'Ticket is not awaiting compliance officer approval.' };
      }
      return { allowed: true };
    }
    if (actor.role === 'senior_compliance_officer') {
      if (ticket.ticket_type !== 'exception' || (ticket.status !== 'awaiting_senior' && ticket.status !== 'new')) {
        return { allowed: false, reason: 'Only open exception tickets can be decided by a senior compliance officer.' };
      }
      return { allowed: true };
    }
    return { allowed: false, reason: 'Service officers cannot approve or return tickets.' };
  }
  return { allowed: false, reason: 'Unsupported action.' };
}

export function canCloseReview(actor: { role: StaffRole }): boolean {
  return actor.role === 'compliance_officer';
}

export function daysOpen(registeredAt: string, nowMs = Date.now()): number {
  const diff = nowMs - new Date(registeredAt).getTime();
  return Math.max(0, Math.floor(diff / 86_400_000));
}

export function sortOldestFirst<T extends { registered_at: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => new Date(a.registered_at).getTime() - new Date(b.registered_at).getTime());
}

export function getRoleQueue(actor: StaffActor, tickets: TicketRow[]): TicketRow[] {
  if (actor.role === 'service_officer') {
    return sortOldestFirst(
      tickets.filter(
        (t) =>
          t.ticket_type !== 'exception' &&
          (t.status === 'new' || (t.assigned_to === actor.id && (t.status === 'in_progress' || t.status === 'returned'))),
      ),
    );
  }
  if (actor.role === 'compliance_officer') {
    return sortOldestFirst(tickets.filter((t) => t.status === 'awaiting_compliance'));
  }
  return sortOldestFirst(
    tickets.filter((t) => t.ticket_type === 'exception' && (t.status === 'awaiting_senior' || t.status === 'new')),
  );
}

export function getRoleTiles(actor: StaffActor, tickets: TicketRow[], nowMs = Date.now()) {
  const weekAgo = nowMs - 7 * 86_400_000;
  const closedThisWeek = (t: TicketRow) =>
    t.status === 'closed' && Boolean(t.decided_at) && new Date(t.decided_at!).getTime() >= weekAgo;

  if (actor.role === 'service_officer') {
    return {
      newCount: tickets.filter((t) => t.ticket_type !== 'exception' && t.status === 'new').length,
      myTickets: tickets.filter((t) => t.assigned_to === actor.id && (t.status === 'in_progress' || t.status === 'returned')).length,
      waitingOnCustomer: tickets.filter((t) => t.status === 'waiting_on_customer').length,
    };
  }
  if (actor.role === 'compliance_officer') {
    return {
      awaitingApproval: tickets.filter((t) => t.status === 'awaiting_compliance').length,
      possibleAlteration: tickets.filter((t) => t.possible_alteration && t.status !== 'closed').length,
      closedThisWeek: tickets.filter((t) => closedThisWeek(t) && t.ticket_type !== 'exception').length,
    };
  }
  return {
    exceptionsAwaiting: tickets.filter((t) => t.ticket_type === 'exception' && (t.status === 'awaiting_senior' || t.status === 'new')).length,
    closedThisWeek: tickets.filter((t) => closedThisWeek(t) && t.ticket_type === 'exception').length,
  };
}

function csvCell(value: string | number | boolean | null): string {
  const s = value === null ? '' : String(value);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function ticketsToCsv(tickets: TicketRow[], nowMs = Date.now()): string {
  const header = [
    'ticket_code',
    'status',
    'registered_at',
    'days_open',
    'customer_id',
    'ticket_type',
    'document_code',
    'assigned_to',
    'taken_by',
    'decided_by',
    'possible_alteration',
    'origin',
  ];
  const lines = tickets.map((t) =>
    [
      t.ticket_code,
      t.status,
      t.registered_at.slice(0, 10),
      daysOpen(t.registered_at, nowMs),
      t.customer_id,
      t.ticket_type,
      t.document_code ?? '',
      t.assigned_to ?? '',
      t.taken_by ?? '',
      t.decided_by ?? '',
      t.possible_alteration ? 'Yes' : 'No',
      t.origin,
    ]
      .map(csvCell)
      .join(','),
  );
  return [header.join(','), ...lines].join('\n');
}