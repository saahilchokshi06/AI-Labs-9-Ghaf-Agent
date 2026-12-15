import { REVIEW_CUSTOMER_IDS as REVIEW_IDS } from './review';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { createServerFn } from '@tanstack/react-start';
import type { TablesUpdate } from '@/integrations/supabase/types';
import {
  canCloseReview,
  canPerformAction,
  closeReviewSchema,
  customerLookupSchema,
  getActor,
  normalizeChecks,
  ticketActionSchema,
  type TicketHistoryRow,
  type TicketRow,
} from './staff';
import type { ReviewRow } from './review';
import { ticketActivityAction } from './activity';
import { addWorkingHours, workingHoursBetween } from './working-hours';

function mapTicket(r: Record<string, unknown>): TicketRow {
  return {
    id: String(r['id']),
    ticket_code: String(r['ticket_code']),
    customer_id: String(r['customer_id']),
    document_code: (r['document_code'] as string | null) ?? null,
    ticket_type: r['ticket_type'] as TicketRow['ticket_type'],
    status: r['status'] as TicketRow['status'],
    possible_alteration: Boolean(r['possible_alteration']),
    assigned_to: (r['assigned_to'] as string | null) ?? null,
    taken_by: (r['taken_by'] as string | null) ?? null,
    decided_by: (r['decided_by'] as string | null) ?? null,
    decided_at: (r['decided_at'] as string | null) ?? null,
    checks: normalizeChecks(r['checks']),
    origin: r['origin'] as 'event' | 'seed',
    registered_at: String(r['registered_at']),
    updated_at: String(r['updated_at']),
    callback_slot: (r['callback_slot'] as string | null) ?? null,
    callback_language: (r['callback_language'] as string | null) ?? null,
    progress_snapshot: (r['progress_snapshot'] as string | null) ?? null,
  };
}

export interface DueSoonItem {
  customer_id: string;
  business_name: string;
  completed_at: string;
  due_at: string;
  hours_left: number;
}

export interface ReminderSummary {
  total: number;
  lastSentAt: string | null;
}

export const getStaffData = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).handler(
  async ({ context }): Promise<{
    tickets: TicketRow[];
    history: TicketHistoryRow[];
    remindersByCustomer: Record<string, ReminderSummary>;
    dueSoon: DueSoonItem[];
    customerNames: Record<string, string>;
    customerIds: string[];
    docTypes: Record<string, string>;
  }> => {
    const { requireStaff } = await import('./viewer.server'); await requireStaff(context);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const [
      { data: tickets, error: tErr },
      { data: history, error: hErr },
      { data: remRows },
      { data: reviews },
      { data: demos },
      { data: accounts },
      { data: profiles },
      { data: rules },
    ] = await Promise.all([
      supabaseAdmin.from('tickets').select('*').is('merged_into',null).order('registered_at', { ascending: true }),
      supabaseAdmin.from('ticket_history').select('*').order('created_at', { ascending: false }).limit(200),
      supabaseAdmin.from('reminder_log').select('customer_id, sent_at').order('sent_at', { ascending: false }).limit(500),
      supabaseAdmin.from('customer_reviews').select('customer_id, status, completed_at').not('completed_at', 'is', null),
      supabaseAdmin.from('demo_customers').select('customer_id, business_name'),
      supabaseAdmin.from('account_links').select('account_id').like('account_id', 'CU-%'),
      supabaseAdmin.from('customer_profiles').select('customer_id, legal_name, trading_name'),
      supabaseAdmin.from('document_rules').select('document_code, document_type'),
    ]);
    if (tErr || hErr) throw new Error('Could not load staff tickets.');

    const customerNames: Record<string, string> = {};
    // Business names only (never a person's name): legal name from the profile, sample name for demo customers.
    for (const p of profiles ?? []) { const n = p.trading_name || p.legal_name; if (n) customerNames[p.customer_id] = n; }
    for (const d of demos ?? []) customerNames[d.customer_id] = d.business_name;
    const docTypes: Record<string, string> = {};
    for (const r of rules ?? []) if (r.document_type) docTypes[r.document_code] = r.document_type;

    const remindersByCustomer: Record<string, ReminderSummary> = {};
    for (const r of remRows ?? []) {
      const cur = remindersByCustomer[r.customer_id];
      if (!cur) remindersByCustomer[r.customer_id] = { total: 1, lastSentAt: r.sent_at };
      else cur.total += 1;
    }

    const now = new Date();
    const dueSoon: DueSoonItem[] = (reviews ?? [])
      .filter((rv) => rv.status !== 'closed' && rv.completed_at)
      .map((rv) => {
        const due = addWorkingHours(new Date(rv.completed_at!), 72);
        return {
          customer_id: rv.customer_id,
          business_name: customerNames[rv.customer_id] ?? rv.customer_id,
          completed_at: rv.completed_at!,
          due_at: due.toISOString(),
          hours_left: workingHoursBetween(now, due),
        };
      })
      .sort((a, b) => a.hours_left - b.hours_left);

    return {
      tickets: (tickets ?? []).map((r) => mapTicket(r as unknown as Record<string, unknown>)),
      history: (history ?? []) as unknown as TicketHistoryRow[],
      remindersByCustomer,
      dueSoon,
      customerNames,
      docTypes,
      // Every customer: review customers, signed-up accounts and anyone with a ticket.
      customerIds: [...new Set([...REVIEW_IDS, ...(accounts ?? []).map((a) => a.account_id), ...(tickets ?? []).map((tk) => tk.customer_id as string)])].sort(),
    };
  },
);

export const performTicketAction = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => ticketActionSchema.parse(input))
  .handler(async ({ data, context }): Promise<{ ticket: TicketRow }> => {
    const { requireStaff } = await import('./viewer.server'); await requireStaff(context, data.actorId);
    const actor = getActor(data.actorId);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: raw, error: loadErr } = await supabaseAdmin
      .from('tickets')
      .select('*')
      .eq('id', data.ticketId)
      .single();
    if (loadErr || !raw) throw new Error('Ticket not found.');

    if (raw.merged_into) throw new Error('Open the canonical ticket.');
    const ticket = mapTicket(raw as unknown as Record<string, unknown>);
    const check = canPerformAction(actor, ticket, data.action);
    if (!check.allowed) throw new Error(check.reason);

    const now = new Date().toISOString();
    const patch: TablesUpdate<'tickets'> = { updated_at: now };
    let toStatus: TicketRow['status'] = ticket.status;
    let detail = 'Doc07 s7';

    if (data.action === 'take') {
      toStatus = 'in_progress';
      patch.status = toStatus;
      patch.assigned_to = actor.id;
      patch.taken_by = actor.id;
      detail = `Taken by ${actor.id}; Doc07 s7`;
    } else if (data.action === 'update_checks') {
      if (!data.checks) throw new Error('Checks payload required.');
      patch.checks = data.checks;
      const passed = Object.values(data.checks).filter(Boolean).length;
      detail = `5 checks updated (${passed}/5); Doc07 s3`;
    } else if (data.action === 'send_for_approval') {
      toStatus = ticket.ticket_type === 'exception' ? 'awaiting_senior' : 'awaiting_compliance';
      patch.status = toStatus;
      if (data.checks) patch.checks = data.checks;
      detail = 'Sent for compliance approval; Doc07 s7';
    } else if (data.action === 'ask_customer') {
      toStatus = 'waiting_on_customer';
      patch.status = toStatus;
      detail = 'Asked customer to send document again; Doc07 s3';
    } else if (data.action === 'possible_alteration') {
      toStatus = 'awaiting_compliance';
      patch.status = toStatus;
      patch.possible_alteration = true;
      detail = 'Flagged possible alteration for compliance; Doc07 s7';
    } else if (data.action === 'approve') {
      toStatus = 'closed';
      patch.status = toStatus;
      patch.decided_by = actor.id;
      patch.decided_at = now;
      detail = `Approved by ${actor.id}; Doc07 s7`;
    } else if (data.action === 'return') {
      toStatus = 'returned';
      patch.status = toStatus;
      detail = `Returned by ${actor.id}; Doc07 s7`;
    }

    const { data: updated, error: updErr } = await supabaseAdmin
      .from('tickets')
      .update(patch)
      .eq('id', ticket.id)
      .select('*')
      .single();
    if (updErr || !updated) throw new Error('Could not update ticket.');

    await supabaseAdmin.from('ticket_history').insert({
      ticket_id: ticket.id,
      ticket_code: ticket.ticket_code,
      actor_id: actor.id,
      actor_role: actor.role,
      action: data.action,
      from_status: ticket.status,
      to_status: toStatus,
      detail,
    });

    const logged = ticketActivityAction(data.action);
    if (logged) {
      const { logActivity } = await import('./activity.server');
      const passed = data.checks ? Object.values(data.checks).filter(Boolean).length : null;
      await logActivity(context, { accountId: actor.id, role: actor.role }, { action: logged, inputs: { button: data.action, ...(data.checks ? { checks: data.checks } : {}) },
        summary: `${ticket.status} → ${toStatus}${passed !== null ? ` · ${passed}/5 checks ticked` : ''}`, ticketCode: ticket.ticket_code, customerId: ticket.customer_id });
    }
    return { ticket: mapTicket(updated as unknown as Record<string, unknown>) };
  });

export const getCustomerLookup = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => customerLookupSchema.parse(input))
  .handler(async ({ data, context }): Promise<{
    customerId: string;
    reviewStatus: { status: 'open' | 'closed'; closed_by: string | null; closed_at: string | null };
    rows: ReviewRow[];
    tickets: TicketRow[];
  }> => {
    const { requireStaff } = await import('./viewer.server'); await requireStaff(context);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    // Never select industry_risk or why_review_is_due.
    const [{ data: reviewRows, error: rErr }, { data: revState }, { data: custTickets, error: tErr }] = await Promise.all([
      supabaseAdmin
        .from('periodic_review')
        .select('document_code, document_type, ghaf_holds_document, held_still_valid_and_current_at_review, why_not_valid_or_current')
        .eq('customer_id', data.customerId)
        .order('document_code'),
      supabaseAdmin
        .from('customer_reviews')
        .select('status, closed_by, closed_at')
        .eq('customer_id', data.customerId)
        .maybeSingle(),
      supabaseAdmin
        .from('tickets')
        .select('*')
        .is('merged_into',null)
        .eq('customer_id', data.customerId)
        .order('registered_at', { ascending: true }),
    ]);
    if (rErr || tErr) throw new Error('Could not load customer review.');
    return {
      customerId: data.customerId,
      reviewStatus: {
        status: (revState?.status === 'closed' ? 'closed' : 'open'),
        closed_by: revState?.closed_by ?? null,
        closed_at: revState?.closed_at ?? null,
      },
      rows: (reviewRows ?? []).map((r) => ({ ...r, rule: null })),
      tickets: (custTickets ?? []).map((r) => mapTicket(r as unknown as Record<string, unknown>)),
    };
  });

export const closeCustomerReview = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => closeReviewSchema.parse(input))
  .handler(async ({ data, context }): Promise<{ status: 'closed'; closed_by: string; closed_at: string }> => {
    const { requireStaff } = await import('./viewer.server'); await requireStaff(context, data.actorId);
    const actor = getActor(data.actorId);
    if (!canCloseReview(actor)) throw new Error('Only a compliance officer can close a review.');
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const now = new Date().toISOString();
    const { error } = await supabaseAdmin
      .from('customer_reviews')
      .upsert({ customer_id: data.customerId, status: 'closed', closed_by: actor.id, closed_at: now, updated_at: now });
    if (error) throw new Error('Could not close customer review.');
    return { status: 'closed', closed_by: actor.id, closed_at: now };
  });