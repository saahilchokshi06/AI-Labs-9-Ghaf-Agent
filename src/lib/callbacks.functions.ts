import { maskIdNumbers } from './chat';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { customerIdSchema } from './accounts';
import { callState, fullSlots, holdsSlot, isBookableSlot, newCallCode, placeAt, slotParts, slotSchema, type CallState } from './callback-slots';
import type { TicketRow } from './staff';

/**
 * Book a call from Nabat. The customer picks a time on a calendar; it waits until a staff
 * member confirms it or suggests another time (Doc07 s7: a person handles the call).
 * A call holds its time while it is new, confirmed (in_progress) or waiting_on_customer.
 */

type CallRow = Pick<TicketRow, 'id' | 'ticket_code' | 'customer_id' | 'ticket_type' | 'status' | 'assigned_to' | 'callback_slot' | 'callback_language' | 'progress_snapshot' | 'registered_at' | 'updated_at'>;
const CALL_COLUMNS = 'id, ticket_code, customer_id, ticket_type, status, assigned_to, callback_slot, callback_language, progress_snapshot, registered_at, updated_at';

/** The customer's own call, by code (CB-1234; older calls may carry another prefix). */
const ticketCodeSchema = z.string().regex(/^[A-Z]{2,4}-\d{3,6}$/);

async function db() { return (await import('@/integrations/supabase/client.server')).supabaseAdmin; }

async function openCalls(): Promise<CallRow[]> {
  const { data, error } = await (await db()).from('tickets').select(CALL_COLUMNS).eq('ticket_type', 'callback').neq('status', 'closed').is('merged_into', null);
  if (error) throw new Error('Could not load calls.');
  // One spelling per time (older rows may carry +04:00), so times compare as plain strings.
  return ((data ?? []) as unknown as CallRow[]).map((c) => (slotParts(c.callback_slot) ? { ...c, callback_slot: new Date(Date.parse(c.callback_slot!)).toISOString() } : c));
}

/** Every staff member can take a call, so a time is full when each of them already has one then. */
async function staffCount(): Promise<number> {
  const { readStaffAccounts } = await import('./staff.functions');
  return (await readStaffAccounts()).length;
}

async function history(row: CallRow, actor: { id: string; role: string }, action: string, toStatus: string, detail: string) {
  await (await db()).from('ticket_history').insert({
    ticket_id: row.id, ticket_code: row.ticket_code, actor_id: actor.id, actor_role: actor.role,
    action, from_status: row.status, to_status: toStatus, detail,
  });
}

const TAKEN = 'That time was just taken. Please pick another.';

async function ensureFree(slot: string, ignoreTicketId?: string, customerId?: string) {
  if (!isBookableSlot(slot, new Date())) throw new Error('Pick a time from the calendar.');
  const calls = (await openCalls()).filter((c) => c.id !== ignoreTicketId);
  if (fullSlots(calls, await staffCount()).includes(new Date(Date.parse(slot)).toISOString())) throw new Error(TAKEN);
  if (customerId && calls.some((c) => c.customer_id === customerId && holdsSlot(c) && Date.parse(c.callback_slot!) === Date.parse(slot))) throw new Error('You already have a call at that time.');
}

/** Checked again after the save. Too many calls at this time: the caller undoes its own save and the customer picks again. */
async function tooManyAt(slot: string, id: string): Promise<boolean> {
  const place = async () => placeAt(slot, id, await openCalls(), await staffCount());
  let now = await place();
  if (now === 'wait') { await new Promise((r) => setTimeout(r, 500)); now = await place(); }
  return now !== 'fits';
}

/** Puts a call back as it was before a save that overbooked its time. */
async function putBack(row: CallRow, savedSlot: string) {
  const { error } = await (await db()).from('tickets').update({ callback_slot: row.callback_slot ?? null, callback_language: row.callback_language ?? null, status: row.status, ...(row.status === 'new' ? { taken_by: null } : {}),
    assigned_to: row.assigned_to, updated_at: new Date().toISOString() }).eq('id', row.id).eq('callback_slot', savedSlot);
  if (error) console.error('Could not put a call back', row.ticket_code);
}

// ---------- Customer ----------

/** Times that are full, for the customer's calendar. Only times: never who booked them. */
export const getCallAvailability = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ customerId: customerIdSchema }).strict().parse(d))
  .handler(async ({ data, context }): Promise<{ full: string[] }> => {
    const { requireCustomer } = await import('./viewer.server'); await requireCustomer(context, data.customerId);
    return { full: fullSlots(await openCalls(), await staffCount()) };
  });

export interface MyCall { code: string; slot: string; language: 'en' | 'ar'; state: CallState }

/** The customer's own calls that still hold a time. */
export const getMyCalls = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ customerId: customerIdSchema }).strict().parse(d))
  .handler(async ({ data, context }): Promise<MyCall[]> => {
    const { requireCustomer } = await import('./viewer.server'); await requireCustomer(context, data.customerId);
    return (await openCalls()).filter((c) => c.customer_id === data.customerId && holdsSlot(c))
      .sort((a, b) => a.callback_slot!.localeCompare(b.callback_slot!))
      .map((c) => ({ code: c.ticket_code, slot: c.callback_slot!, language: c.callback_language === 'ar' ? 'ar' : 'en', state: callState(c.status)! }));
  });

export const bookCall = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    customerId: customerIdSchema, slot: slotSchema, language: z.enum(['en', 'ar']),
    progressSummary: z.string().min(1).max(200), question: z.string().max(300).optional(),
  }).strict().parse(d))
  .handler(async ({ data, context }): Promise<{ ticketCode: string }> => {
    const { requireCustomer } = await import('./viewer.server'); await requireCustomer(context, data.customerId);
    await ensureFree(data.slot, undefined, data.customerId);
    const supabaseAdmin = await db();
    const now = new Date().toISOString();
    const save = (ticketCode: string) => supabaseAdmin.from('tickets').insert({
      ticket_code: ticketCode, customer_id: data.customerId, document_code: null, ticket_type: 'callback', status: 'new', origin: 'event',
      source_event_key: `callback:${crypto.randomUUID()}`, callback_slot: new Date(Date.parse(data.slot)).toISOString(), callback_language: data.language,
      progress_snapshot: data.progressSummary, registered_at: now, updated_at: now,
    }).select(CALL_COLUMNS).single();
    // The code is random, so it can be one already in use (23505): try again with a new one.
    let { data: created, error } = await save(newCallCode(0));
    for (let attempt = 1; error?.code === '23505' && attempt < 6; attempt++) ({ data: created, error } = await save(newCallCode(attempt)));
    if (error || !created) throw new Error('Could not book the call.');
    if (await tooManyAt(data.slot, created.id)) {
      const undone = await supabaseAdmin.from('tickets').delete().eq('id', created.id);
      if (undone.error) throw new Error('Could not book the call.');
      throw new Error(TAKEN);
    }
    const q = maskIdNumbers(data.question?.trim() ?? '');
    await history(created as unknown as CallRow, { id: 'CUSTOMER', role: 'customer' }, 'callback_booked', 'new',
      `${data.slot} (${data.language.toUpperCase()}) · ${data.progressSummary}${q ? ` · Question: ${q}` : ''}`);
    return { ticketCode: created.ticket_code };
  });

async function ownCall(customerId: string, code: string): Promise<CallRow> {
  const { data } = await (await db()).from('tickets').select(CALL_COLUMNS).eq('ticket_code', code).eq('customer_id', customerId).eq('ticket_type', 'callback').maybeSingle();
  const row = data as unknown as CallRow | null;
  if (!row || row.status === 'closed') throw new Error('This call is no longer booked.');
  return row;
}

/** Customer picks another time: the call waits for a staff member again. */
export const changeMyCall = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ customerId: customerIdSchema, code: ticketCodeSchema, slot: slotSchema, language: z.enum(['en', 'ar']) }).strict().parse(d))
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    const { requireCustomer } = await import('./viewer.server'); await requireCustomer(context, data.customerId);
    const row = await ownCall(data.customerId, data.code);
    await ensureFree(data.slot, row.id, data.customerId);
    const slot = new Date(Date.parse(data.slot)).toISOString();
    const { data: saved, error } = await (await db()).from('tickets').update({ callback_slot: slot, callback_language: data.language, status: 'new', assigned_to: null, updated_at: new Date().toISOString() })
      .eq('id', row.id).eq('status', row.status).select('id').maybeSingle();
    if (error) throw new Error('Could not change the call.');
    if (!saved) throw new Error('This call has changed. Please reload.');
    if (await tooManyAt(slot, row.id)) { await putBack(row, slot); throw new Error(TAKEN); }
    await history(row, { id: 'CUSTOMER', role: 'customer' }, 'callback_changed', 'new', `New time ${slot} (${data.language.toUpperCase()})`);
    return { ok: true };
  });

/** Customer takes the new time a staff member suggested: the call is confirmed. */
export const keepSuggestedTime = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ customerId: customerIdSchema, code: ticketCodeSchema }).strict().parse(d))
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    const { requireCustomer } = await import('./viewer.server'); await requireCustomer(context, data.customerId);
    const row = await ownCall(data.customerId, data.code);
    if (row.status !== 'waiting_on_customer') throw new Error('This call has changed. Please reload.');
    const { error } = await (await db()).from('tickets').update({ status: 'in_progress', updated_at: new Date().toISOString() }).eq('id', row.id).eq('status', 'waiting_on_customer');
    if (error) throw new Error('Could not confirm the time.');
    await history(row, { id: 'CUSTOMER', role: 'customer' }, 'callback_time_kept', 'in_progress', `Customer kept ${row.callback_slot}`);
    return { ok: true };
  });

export const cancelMyCall = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ customerId: customerIdSchema, code: ticketCodeSchema }).strict().parse(d))
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    const { requireCustomer } = await import('./viewer.server'); await requireCustomer(context, data.customerId);
    const row = await ownCall(data.customerId, data.code);
    const { error } = await (await db()).from('tickets').update({ status: 'closed', updated_at: new Date().toISOString() }).eq('id', row.id);
    if (error) throw new Error('Could not cancel the call.');
    await history(row, { id: 'CUSTOMER', role: 'customer' }, 'callback_cancelled', 'closed', 'Cancelled by the customer');
    return { ok: true };
  });

// ---------- Staff ----------

export interface StaffCall extends CallRow { business: string; question: string | null }

/** Every call that holds a time, with the customer's question, for the Calendar tab. */
export const getCallCalendar = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ calls: StaffCall[]; staff: number }> => {
    const { requireStaff } = await import('./viewer.server'); await requireStaff(context);
    const supabaseAdmin = await db();
    // Older calls booked as free text stay in the request list; only calendar times go on the week grid.
    const calls = await openCalls();
    const ids = [...new Set(calls.map((c) => c.customer_id))];
    const [{ data: demos }, { data: profiles }, { data: hist }] = await Promise.all([
      supabaseAdmin.from('demo_customers').select('customer_id, business_name').in('customer_id', ids.length ? ids : ['-']),
      supabaseAdmin.from('customer_profiles').select('customer_id, legal_name, trading_name').in('customer_id', ids.length ? ids : ['-']),
      supabaseAdmin.from('ticket_history').select('ticket_id, detail').eq('action', 'callback_booked').in('ticket_id', calls.length ? calls.map((c) => c.id) : ['00000000-0000-0000-0000-000000000000']),
    ]);
    const names: Record<string, string> = {};
    for (const p of profiles ?? []) { const n = p.trading_name || p.legal_name; if (n) names[p.customer_id] = n; }
    for (const d of demos ?? []) names[d.customer_id] = d.business_name;
    const questions = new Map((hist ?? []).map((h) => [h.ticket_id, (h.detail ?? '').split(' · Question: ')[1] ?? null]));
    return {
      calls: calls.map((c) => ({ ...c, business: names[c.customer_id] ?? c.customer_id, question: questions.get(c.id) ?? null })),
      staff: await staffCount(),
    };
  });

async function staffActor(context: Parameters<typeof import('./viewer.server').requireStaff>[0]) {
  const { requireStaff } = await import('./viewer.server');
  const viewer = await requireStaff(context);
  if (!viewer.accountId || !viewer.role) throw new Error('Unauthorized');
  return { id: viewer.accountId, role: viewer.role };
}

async function waitingCall(ticketId: string): Promise<CallRow> {
  const { data } = await (await db()).from('tickets').select(CALL_COLUMNS).eq('id', ticketId).eq('ticket_type', 'callback').maybeSingle();
  const row = data as unknown as CallRow | null;
  if (!row || row.status !== 'new') throw new Error('Someone else has already handled this call. The calendar is up to date now.');
  return row;
}

/** Any staff member confirms a waiting call: it goes in their calendar and the customer sees it confirmed in Nabat. */
export const confirmCall = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ ticketId: z.uuid() }).strict().parse(d))
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    const actor = await staffActor(context);
    const row = await waitingCall(data.ticketId);
    const mine = (await openCalls()).some((c) => c.id !== row.id && c.assigned_to === actor.id && c.status !== 'new' && c.callback_slot === row.callback_slot);
    if (mine) throw new Error('You already have a call at that time. Suggest another time instead.');
    const now = new Date().toISOString();
    const { data: updated } = await (await db()).from('tickets').update({ status: 'in_progress', assigned_to: actor.id, taken_by: actor.id, updated_at: now })
      .eq('id', row.id).eq('status', 'new').select('id').maybeSingle();
    if (!updated) throw new Error('Someone else has already handled this call. The calendar is up to date now.');
    // Two calls confirmed at once by one person (two tabs): the second goes back to waiting.
    if ((await openCalls()).some((c) => c.id !== row.id && c.assigned_to === actor.id && c.status !== 'new' && c.callback_slot === row.callback_slot)) {
      await (await db()).from('tickets').update({ status: 'new', assigned_to: null, taken_by: null }).eq('id', row.id).eq('status', 'in_progress');
      throw new Error('You already have a call at that time. Suggest another time instead.');
    }
    await history(row, actor, 'callback_confirmed', 'in_progress', `Confirmed by ${actor.id} for ${row.callback_slot}; Doc07 s7`);
    const { logActivity } = await import('./activity.server');
    await logActivity(context, { accountId: actor.id, role: actor.role }, { action: 'confirm_call', inputs: { slot: row.callback_slot },
      summary: `Call confirmed for ${row.callback_slot}`, ticketCode: row.ticket_code, customerId: row.customer_id });
    return { ok: true };
  });

/** Offer the customer another time from the staff member's own free times. The customer keeps it or picks again. */
export const suggestCallTime = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ ticketId: z.uuid(), slot: slotSchema }).strict().parse(d))
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    const actor = await staffActor(context);
    const row = await waitingCall(data.ticketId);
    await ensureFree(data.slot, row.id);
    const slot = new Date(Date.parse(data.slot)).toISOString();
    if ((await openCalls()).some((c) => c.assigned_to === actor.id && c.callback_slot === slot)) throw new Error('You already have a call at that time.');
    const { data: updated } = await (await db()).from('tickets').update({ status: 'waiting_on_customer', assigned_to: actor.id, taken_by: actor.id, callback_slot: slot, updated_at: new Date().toISOString() })
      .eq('id', row.id).eq('status', 'new').select('id').maybeSingle();
    if (!updated) throw new Error('Someone else has already handled this call. The calendar is up to date now.');
    if (await tooManyAt(slot, row.id)) { await putBack(row, slot); throw new Error('That time was just taken. Pick another of your free times.'); }
    await history(row, actor, 'callback_new_time', 'waiting_on_customer', `${actor.id} suggested ${slot} instead of ${row.callback_slot}; Doc07 s7`);
    const { logActivity } = await import('./activity.server');
    await logActivity(context, { accountId: actor.id, role: actor.role }, { action: 'suggest_call_time', inputs: { from: row.callback_slot, to: slot },
      summary: `New time suggested: ${slot}`, ticketCode: row.ticket_code, customerId: row.customer_id });
    return { ok: true };
  });

/** The staff member who confirmed the call marks it as done. The note is staff only. */
export const completeCall = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ ticketId: z.uuid(), note: z.string().trim().max(2000).nullable() }).strict().parse(d))
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    const actor = await staffActor(context);
    const supabaseAdmin = await db();
    const { data: found } = await supabaseAdmin.from('tickets').select(CALL_COLUMNS).eq('id', data.ticketId).eq('ticket_type', 'callback').maybeSingle();
    const row = found as unknown as CallRow | null;
    if (!row || row.status !== 'in_progress') throw new Error('Only a confirmed call can be marked as done.');
    if (row.assigned_to !== actor.id) throw new Error(`Only ${row.assigned_to ?? 'the person who confirmed it'} can mark this call as done.`);
    const now = new Date().toISOString();
    const { data: updated } = await supabaseAdmin.from('tickets').update({ status: 'closed', decided_by: actor.id, decided_at: now, updated_at: now })
      .eq('id', row.id).eq('status', 'in_progress').select('id').maybeSingle();
    if (!updated) throw new Error('This call has changed. Please reload.');
    await supabaseAdmin.from('ticket_history').insert({ ticket_id: row.id, ticket_code: row.ticket_code, actor_id: actor.id, actor_role: actor.role,
      action: 'callback_done', from_status: row.status, to_status: 'closed', detail: `Call done by ${actor.id}; Doc07 s7`, internal_note: data.note || null });
    const { logActivity } = await import('./activity.server');
    await logActivity(context, { accountId: actor.id, role: actor.role }, { action: 'log_call', inputs: { slot: row.callback_slot }, summary: 'Call done', ticketCode: row.ticket_code, customerId: row.customer_id });
    return { ok: true };
  });
