import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { customerIdSchema } from './accounts';
import { actorFromViewer } from './staff';

/**
 * Staff-only notes and contact records, kept on a ticket in ticket_history (internal_note is
 * "staff only; never shown to the customer"). Add-only: nothing here edits or deletes a row,
 * so a correction is a new note. No new table, so the schema stays as Lovable manages it.
 */

export type NoteKind = 'note' | 'email' | 'call' | 'decision';
const ACTIONS = { note: 'staff_note', email: 'contact_email_draft', call: 'contact_call' } as const;
const ACTIVITY = { note: 'add_note', email: 'draft_email', call: 'log_call' } as const;
const KIND_OF: Record<string, NoteKind> = { staff_note: 'note', contact_email_draft: 'email', contact_call: 'call' };

export interface StaffNote {
  id: string;
  ticketCode: string;
  kind: NoteKind;
  /** For a decision note: the decision's history action. */
  action: string;
  actorId: string;
  createdAt: string;
  body: string;
  to: string | null;
  subject: string | null;
}

const EMAIL_DETAIL = /To: (.*?) · Subject: (.*)$/;

async function staffActor(context: Parameters<typeof import('./viewer.server').requireStaff>[0]) {
  const { requireStaff } = await import('./viewer.server');
  const actor = actorFromViewer(await requireStaff(context));
  if (!actor) throw new Error('Unauthorized');
  return actor;
}

export const addStaffNote = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('note'), ticketId: z.uuid(), body: z.string().trim().min(1).max(2000) }).strict(),
    z.object({ kind: z.literal('call'), ticketId: z.uuid(), body: z.string().trim().min(1).max(2000) }).strict(),
    z.object({ kind: z.literal('email'), ticketId: z.uuid(), body: z.string().trim().min(1).max(4000), subject: z.string().trim().min(1).max(150), to: z.email().max(200) }).strict(),
  ]).parse(d))
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    const actor = await staffActor(context);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: tk } = await supabaseAdmin.from('tickets').select('id, ticket_code, status, customer_id').eq('id', data.ticketId).maybeSingle();
    if (!tk) throw new Error('Ticket not found.');
    const detail = data.kind === 'email'
      ? `Email draft · not sent (email is not connected yet) · To: ${data.to} · Subject: ${data.subject}`
      : data.kind === 'call' ? 'Call logged · staff only' : 'Staff note · staff only';
    const { error } = await supabaseAdmin.from('ticket_history').insert({
      ticket_id: tk.id, ticket_code: tk.ticket_code, actor_id: actor.id, actor_role: actor.role,
      action: ACTIONS[data.kind], from_status: tk.status, to_status: tk.status, detail,
      internal_note: data.kind === 'email' ? null : data.body,
      customer_message: data.kind === 'email' ? data.body : null,
    });
    if (error) throw new Error('Could not save. Please try again.');
    const { logActivity } = await import('./activity.server');
    // The note text stays on the ticket; the audit log records only that it was written.
    await logActivity(context, { accountId: actor.id, role: actor.role }, {
      action: ACTIVITY[data.kind], inputs: data.kind === 'email' ? { to: data.to, subject: data.subject } : {},
      summary: data.kind === 'email' ? 'Email draft saved (not sent)' : data.kind === 'call' ? 'Call logged' : 'Staff note added',
      ticketCode: tk.ticket_code, customerId: tk.customer_id,
    });
    return { ok: true };
  });

/** Every note and contact record for a customer, across all their tickets, newest first. */
export const getStaffNotes = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ customerId: customerIdSchema }).strict().parse(d))
  .handler(async ({ data, context }): Promise<StaffNote[]> => {
    await staffActor(context);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: tickets } = await supabaseAdmin.from('tickets').select('id').eq('customer_id', data.customerId);
    const ids = (tickets ?? []).map((t) => t.id);
    if (!ids.length) return [];
    const { data: rows, error } = await supabaseAdmin.from('ticket_history')
      .select('id, ticket_code, action, actor_id, created_at, detail, internal_note, customer_message').in('ticket_id', ids);
    if (error) throw new Error('Could not load notes.');
    return (rows ?? [])
      .filter((r) => KIND_OF[r.action] || r.internal_note)
      .map((r): StaffNote => {
        const kind = KIND_OF[r.action] ?? 'decision';
        const m = kind === 'email' ? EMAIL_DETAIL.exec(r.detail ?? '') : null;
        return {
          id: r.id, ticketCode: r.ticket_code, kind, action: r.action, actorId: r.actor_id, createdAt: r.created_at,
          body: (kind === 'email' ? r.customer_message : r.internal_note) ?? '', to: m?.[1] ?? null, subject: m?.[2] ?? null,
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  });
