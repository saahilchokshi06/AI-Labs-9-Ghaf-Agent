import { supabaseAdmin } from '@/integrations/supabase/client.server';
import { accountEmail } from './accounts';
import type { ActivityAction, ActivityFilters, ActivityRow } from './activity';
import { activityFilterSchema } from './activity';

type Ctx = { userId: string; claims?: { email?: unknown } };
export interface ActivityEntry { action: ActivityAction; inputs?: Record<string, unknown>; summary: string; ticketCode?: string | null; customerId?: string | null }

/** Appends one row. Never throws: a failed log write is reported on the server only. */
export async function logActivity(ctx: Ctx, actor: { accountId: string; role: string }, e: ActivityEntry): Promise<void> {
  const email = typeof ctx.claims?.email === 'string' ? ctx.claims.email : accountEmail(actor.accountId);
  const { error } = await supabaseAdmin.from('activity_log').insert({
    user_id: ctx.userId, user_email: email, role: actor.role, action: e.action,
    inputs: (e.inputs ?? {}) as never, result_summary: e.summary.slice(0, 300),
    ticket_code: e.ticketCode ?? null, customer_id: e.customerId ?? null,
  });
  if (error) console.error('activity_log insert failed', error.message);
}

export async function readActivity(input: ActivityFilters, limit: number): Promise<ActivityRow[]> {
  const f = activityFilterSchema.parse(input);
  let q = supabaseAdmin.from('activity_log').select('*').order('created_at', { ascending: false }).limit(limit);
  if (f.from) q = q.gte('created_at', `${f.from}T00:00:00+04:00`);
  if (f.to) q = q.lte('created_at', `${f.to}T23:59:59.999+04:00`);
  if (f.user) q = q.ilike('user_email', `%${f.user.replace(/[%_\\]/g, '')}%`);
  if (f.role) q = q.eq('role', f.role);
  if (f.action) q = q.eq('action', f.action);
  const { data, error } = await q;
  if (error) throw new Error('Could not load the activity log.');
  return (data ?? []).map(r => ({ id: r.id, created_at: r.created_at, user_id: r.user_id, user_email: r.user_email, role: r.role, action: r.action,
    inputs: JSON.stringify(r.inputs ?? {}), result_summary: r.result_summary, ticket_code: r.ticket_code, customer_id: r.customer_id }));
}
