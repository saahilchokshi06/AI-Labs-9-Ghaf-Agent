// Ticket resolution rules (Doc07 s7) and customer message templates. Pure and client-safe; the server re-checks everything.
import { format, parseISO, subMonths } from 'date-fns';
import { z } from 'zod';
import type { StaffRole, TicketRow, TicketStatus } from './staff';

export const OUTCOMES = [
  'pass_to_compliance', 'ask_new_file', 'hand_to_compliance',
  'accept_document', 'return_to_officer',
  'allow_exception', 'deny_exception',
] as const;
export type Outcome = (typeof OUTCOMES)[number];

export const REASONS = ['unreadable', 'pages_missing', 'issued_too_long_ago', 'expired', 'wrong_document', 'name_differs', 'language', 'other'] as const;
export type ReasonKey = (typeof REASONS)[number];

export const ROLE_OUTCOMES: Record<StaffRole, Outcome[]> = {
  service_officer: ['pass_to_compliance', 'ask_new_file', 'hand_to_compliance'],
  compliance_officer: ['accept_document', 'ask_new_file', 'return_to_officer'],
  senior_compliance_officer: ['allow_exception', 'deny_exception'],
};

export const OUTCOME_STATUS: Record<Outcome, TicketStatus> = {
  pass_to_compliance: 'awaiting_compliance',
  ask_new_file: 'waiting_on_customer',
  hand_to_compliance: 'awaiting_compliance',
  accept_document: 'closed',
  return_to_officer: 'returned',
  allow_exception: 'closed',
  deny_exception: 'closed',
};

/** The officer must pick a reason (and a message goes to the customer). */
export const asksCustomer = (o: Outcome) => o === 'ask_new_file';
/** A written reason is required. */
export const needsNote = (o: Outcome) => o === 'allow_exception' || o === 'deny_exception';

type TicketLike = Pick<TicketRow, 'ticket_type' | 'status' | 'assigned_to' | 'taken_by'> & { document_code?: string | null };

export function outcomesFor(actor: { id: string; role: StaffRole }, ticket: TicketLike): Outcome[] {
  return ROLE_OUTCOMES[actor.role].filter((o) => canResolve(actor, ticket, o).allowed);
}

export function canResolve(actor: { id: string; role: StaffRole }, ticket: TicketLike, outcome: Outcome): { allowed: true } | { allowed: false; reason: string } {
  if (!ROLE_OUTCOMES[actor.role].includes(outcome)) return { allowed: false, reason: 'Your role cannot use this outcome (Doc07 s7).' };
  if (ticket.ticket_type === 'callback') return { allowed: false, reason: 'A call is confirmed, moved or marked as done. It has no document outcome.' };
  if (outcome === 'ask_new_file' && ticket.document_code === null) return { allowed: false, reason: 'This ticket is not about a document.' };
  if (actor.role === 'service_officer') {
    if (ticket.ticket_type === 'exception') return { allowed: false, reason: 'Exceptions go to a senior compliance officer.' };
    if (ticket.assigned_to !== actor.id) return { allowed: false, reason: 'Take the ticket before acting on it.' };
    if (ticket.status !== 'in_progress' && ticket.status !== 'returned') return { allowed: false, reason: 'Ticket is not open for service officer action.' };
    return { allowed: true };
  }
  if (actor.role === 'compliance_officer') {
    if (ticket.status !== 'awaiting_compliance') return { allowed: false, reason: 'Ticket is not with compliance.' };
    if (outcome === 'accept_document' && ticket.taken_by === actor.id) return { allowed: false, reason: 'Second-person rule: whoever took a ticket cannot approve it.' };
    return { allowed: true };
  }
  if (ticket.status !== 'awaiting_senior' && !(ticket.ticket_type === 'exception' && ticket.status === 'new')) {
    return { allowed: false, reason: 'Ticket is not with senior compliance.' };
  }
  if (ticket.taken_by === actor.id) return { allowed: false, reason: 'Second-person rule: whoever took a ticket cannot approve it.' };
  return { allowed: true };
}

export function canRelease(actor: { id: string; role: StaffRole }, ticket: TicketLike): boolean {
  return actor.role === 'service_officer' && ticket.ticket_type !== 'callback' && ticket.assigned_to === actor.id && (ticket.status === 'in_progress' || ticket.status === 'returned');
}

export const resolveSchema = z.object({
  ticketId: z.uuid(),
  outcome: z.enum(OUTCOMES),
  reasonKey: z.enum(REASONS).nullable(),
  message: z.string().trim().max(2000).nullable(),
  note: z.string().trim().max(2000).nullable(),
  lang: z.enum(['en', 'ar']),
}).strict();
export type ResolveInput = z.infer<typeof resolveSchema>;

/** Words a customer message must never contain (Doc07 "Never"). */
const BANNED = /\b(rejected|refused|reject|refuse|declined|alteration|forg(ed|ery)|fraud)\b|مرفوض|رفض/i;
export function messageProblem(body: string): string | null {
  if (!body.trim()) return 'Write a message to the customer.';
  if (BANNED.test(body)) return 'The message cannot say rejected or refused, or mention internal flags.';
  return null;
}

/** Validate a resolution request beyond the schema; returns an error or null. */
export function resolutionProblem(i: Pick<ResolveInput, 'outcome' | 'reasonKey' | 'message' | 'note'>): string | null {
  if (asksCustomer(i.outcome)) {
    if (!i.reasonKey) return 'Pick a reason.';
    const m = messageProblem(i.message ?? '');
    if (m) return m;
  }
  if (needsNote(i.outcome) && !(i.note ?? '').trim()) return 'A reason is required.';
  return null;
}

function fmtDate(iso: string, lang: 'en' | 'ar'): string {
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));
}

/** Issue-date cut-off counted back from today (Doc07 s3): "3 months" → today minus 3 months. */
export function issuedCutoff(issuedWithin: string | null | undefined, today: string): string | null {
  const m = (issuedWithin ?? '').match(/^(\d+) months/);
  if (!m) return null;
  // Same month maths as the document check: 31 May minus 3 months is 28 Feb, not 3 Mar.
  return format(subMonths(parseISO(today), Number(m[1])), 'yyyy-MM-dd');
}

const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);

/** Short service message pre-filled from the reason (one or two sentences). The officer can edit it. */
export function messageTemplate(reason: ReasonKey, lang: 'en' | 'ar', ctx: { doc: string; cutoffDate?: string | null; issuedWithin?: string | null; today?: string }): string {
  const d = ctx.doc;
  const cutIso = reason === 'issued_too_long_ago' ? (ctx.today ? issuedCutoff(ctx.issuedWithin, ctx.today) : null) ?? ctx.cutoffDate ?? null : ctx.cutoffDate ?? null;
  const cut = cutIso ? fmtDate(cutIso, lang) : null;
  if (lang === 'ar') {
    switch (reason) {
      case 'unreadable': return `${d} غير واضح. أرسل نسخة واضحة.`;
      case 'pages_missing': return `صفحات من ${d} ناقصة. أرسل كل الصفحات.`;
      case 'issued_too_long_ago': return cut ? `${d} قديم جدًا. أرسل نسخة مؤرخة في ${cut} أو بعده.` : `${d} قديم جدًا. أرسل نسخة أحدث.`;
      case 'expired': return `انتهت صلاحية ${d}. أرسل النسخة المجددة.`;
      case 'wrong_document': return `هذا ليس ${d}. أرسل ${d}.`;
      case 'name_differs': return `الاسم في ${d} يختلف عن الاسم القانوني. أرسل نسخة بالاسم القانوني.`;
      case 'language': return `${d} ليس بالعربية أو الإنجليزية. أرسل ترجمة معتمدة.`;
      default: return `أرسل نسخة جديدة من ${d}.`;
    }
  }
  const D = cap(d);
  switch (reason) {
    case 'unreadable': return `${D} is not clear. Send a clear copy.`;
    case 'pages_missing': return `${D} has missing pages. Send all pages.`;
    case 'issued_too_long_ago': return cut ? `${D} too old. Send one dated ${cut} or later.` : `${D} too old. Send a newer one.`;
    case 'expired': return `${D} expired. Send the renewed one.`;
    case 'wrong_document': return `This is not your ${d}. Send your ${d}.`;
    case 'name_differs': return `Name on ${d} differs from your legal name. Send one with the legal name.`;
    case 'language': return `${D} is not in Arabic or English. Send a certified translation.`;
    default: return `Send a new copy of your ${d}.`;
  }
}

/** Working days (Mon–Fri) between two instants, Dubai calendar (Doc07 s4). */
export function workingDaysBetween(fromIso: string, nowMs = Date.now()): number {
  const toDay = (ms: number) => new Date(ms + 4 * 3_600_000).toISOString().slice(0, 10);
  let day = new Date(`${toDay(new Date(fromIso).getTime())}T00:00:00Z`);
  const end = new Date(`${toDay(nowMs)}T00:00:00Z`);
  let n = 0;
  while (day < end) {
    day = new Date(day.getTime() + 86_400_000);
    const wd = day.getUTCDay();
    if (wd !== 0 && wd !== 6) n++;
  }
  return n;
}
export function waitingTone(days: number): 'normal' | 'amber' | 'red' {
  return days >= 5 ? 'red' : days >= 3 ? 'amber' : 'normal';
}
