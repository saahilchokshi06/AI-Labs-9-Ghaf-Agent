import { z } from 'zod';
import type { AppRole } from './accounts';

// Client-safe Activity log rules. Rows are written and read only on the server.
export const ACTIVITY_ACTIONS = ['open_ticket', 'run_checks', 'ask_ai', 'take', 'send_for_approval', 'ask_customer', 'approve', 'return', 'view_log_denied', 'download_csv', 'assign', 'add_document_type', 'undo_document_type', 'create_user', 'confirm_call', 'suggest_call_time', 'add_note', 'draft_email', 'log_call', 'switch_ai'] as const;
export type ActivityAction = (typeof ACTIVITY_ACTIONS)[number];

/** Only compliance and senior compliance officers may open the Activity log. */
export function canViewActivityLog(role: AppRole | null | undefined): boolean {
  return role === 'compliance_officer' || role === 'senior_compliance_officer';
}

/** Which log action a ticket button or outcome counts as; null means it is not logged. */
export function ticketActivityAction(action: string): ActivityAction | null {
  const map: Record<string, ActivityAction> = {
    take: 'take', update_checks: 'run_checks', send_for_approval: 'send_for_approval', pass_to_compliance: 'send_for_approval', hand_to_compliance: 'send_for_approval',
    ask_customer: 'ask_customer', ask_new_file: 'ask_customer', approve: 'approve', accept_document: 'approve', allow_exception: 'approve',
    return: 'return', return_to_officer: 'return', deny_exception: 'return',
  };
  return map[action] ?? null;
}

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const activityFilterSchema = z.object({
  from: isoDay.optional(), to: isoDay.optional(),
  user: z.string().max(80).default(''),
  role: z.enum(['', 'service_officer', 'compliance_officer', 'senior_compliance_officer']).default(''),
  action: z.enum(['', ...ACTIVITY_ACTIONS]).default(''),
}).strict();
export type ActivityFilters = z.input<typeof activityFilterSchema>;

export interface ActivityRow { id: string; created_at: string; user_id: string; user_email: string; role: string; action: string; inputs: string; result_summary: string; ticket_code: string | null; customer_id: string | null }

function cell(v: string): string { const s = /^[=+\-@]/.test(v) ? `'${v}` : v; return `"${s.replace(/"/g, '""')}"`; }
export function activityCsv(rows: ActivityRow[]): string {
  const head = ['time', 'user_id', 'user_email', 'role', 'action', 'inputs', 'result_summary', 'ticket', 'customer'];
  return [head.join(','), ...rows.map(r => [r.created_at, r.user_id, r.user_email, r.role, r.action, r.inputs, r.result_summary, r.ticket_code ?? '', r.customer_id ?? ''].map(cell).join(','))].join('\n');
}
