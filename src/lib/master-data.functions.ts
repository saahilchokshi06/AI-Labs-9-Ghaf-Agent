import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { z } from 'zod';
import {
  audienceIds,
  canAddDocumentType,
  canManageTeam,
  canOpenMasterData,
  newDocumentTypeSchema,
  newStaffSchema,
  nextStaffId,
  UNDO_MINUTES,
} from './master-data';
import type { SetupRule } from './document-setup';

export interface DocumentTypeRow extends SetupRule { addedHere: boolean; openRequests: number }

/** The live document types, with how many customers are still asked for each. CO and SCO only. */
export const getDocumentTypes = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ types: DocumentTypeRow[]; undo: { batchId: string; code: string; effectiveAt: string; count: number } | null }> => {
    const { requireStaff } = await import('./viewer.server');
    const viewer = await requireStaff(context);
    if (!canOpenMasterData(viewer.role)) throw new Error('Unauthorized');
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { liveSetupRules } = await import('./document-setup.server');
    const [rules, { data: rows }, { data: requests }, { data: undone }, { data: pending }] = await Promise.all([
      liveSetupRules(),
      supabaseAdmin.from('document_rules').select('document_code, source_file'),
      supabaseAdmin.from('customer_document_requests').select('document_code, batch_id').is('sent_at', null).is('retired_at', null),
      supabaseAdmin.from('document_setup_batches').select('id').not('undone_at', 'is', null),
      supabaseAdmin.from('document_setup_batches').select('id, effective_at, proposal_ids').eq('actor_id', viewer.accountId).eq('reason', 'master_data:add_document_type')
        .is('undone_at', null).gt('effective_at', new Date().toISOString()).order('created_at', { ascending: false }).limit(1),
    ]);
    const undoneIds = new Set((undone ?? []).map((b) => b.id));
    const added = new Set((rows ?? []).filter((r) => r.source_file === 'master_data').map((r) => r.document_code));
    const count = new Map<string, number>();
    for (const r of requests ?? []) if (!undoneIds.has(r.batch_id)) count.set(r.document_code, (count.get(r.document_code) ?? 0) + 1);
    let undo = null;
    const b = pending?.[0];
    if (b) {
      const { data: p } = await supabaseAdmin.from('document_setup_proposals').select('document_code').eq('batch_id', b.id).limit(1);
      undo = { batchId: b.id, code: p?.[0]?.document_code ?? '', effectiveAt: b.effective_at, count: b.proposal_ids.length };
    }
    return {
      types: rules.map((r) => ({ ...r, addedHere: added.has(r.document_code), openRequests: count.get(r.document_code) ?? 0 })),
      undo,
    };
  });

/**
 * A senior compliance officer adds a new document type and asks the chosen customers for it. No IT change:
 * a rule row, one request per customer, and one batch that goes live after the undo window (Doc07 s6: Ghaf holds
 * no copy of a brand-new type, so nothing held is asked for again).
 */
export const addDocumentType = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => newDocumentTypeSchema.parse(d))
  .handler(async ({ data, context }): Promise<{ code: string; batchId: string; effectiveAt: string; count: number }> => {
    const { requireStaff } = await import('./viewer.server');
    const viewer = await requireStaff(context);
    if (!canAddDocumentType(viewer.role)) throw new Error('Only a senior compliance officer can add a document type.');
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: existing } = await supabaseAdmin.from('document_rules').select('document_code').eq('document_code', data.code).maybeSingle();
    if (existing) throw new Error(`The code ${data.code} is already used. Pick another.`);
    const { loadCustomerDirectory } = await import('./customer-directory.server');
    const ids = audienceIds(await loadCustomerDirectory(), data.audience);
    if (ids.length === 0) throw new Error('No customer in periodic review matches. Choose who must send it.');

    const now = Date.now();
    const effectiveAt = new Date(now + UNDO_MINUTES * 60_000).toISOString();
    const batchId = crypto.randomUUID();
    const proposals = ids.map((customerId) => ({ id: crypto.randomUUID(), customerId }));
    const who = data.audience.kind === 'all' ? 'All customers in periodic review' : data.audience.kind === 'customers' ? `${ids.length} chosen customers` : data.audience.categories.join(', ');

    const { error: ruleErr } = await supabaseAdmin.from('document_rules').insert({
      document_code: data.code, document_type: data.name, who_sends_it: who, valid_rule: data.validRule, issued_within: data.issuedWithin,
      source: data.source, source_file: 'master_data',
    });
    if (ruleErr) throw new Error('Could not save the document type.');
    const undoRule = async () => { await supabaseAdmin.from('document_rules').delete().eq('document_code', data.code).eq('source_file', 'master_data'); };

    const { error: batchErr } = await supabaseAdmin.from('document_setup_batches').insert({
      id: batchId, actor_id: viewer.accountId, decision: 'approved', mode: 'bulk', reason: 'master_data:add_document_type',
      proposal_ids: proposals.map((p) => p.id), effective_at: effectiveAt,
    });
    if (batchErr) { await undoRule(); throw new Error('Could not save the document type.'); }
    for (let i = 0; i < proposals.length; i += 500) {
      const chunk = proposals.slice(i, i + 500);
      const { error: pErr } = await supabaseAdmin.from('document_setup_proposals').insert(chunk.map((p) => ({
        id: p.id, kind: 'extra', document_code: data.code, customer_id: p.customerId, proposed_by: viewer.accountId, proposed_role: viewer.role,
        base_version: 0, changes: {}, reason: `New document type ${data.code}: ${data.name}`, reason_en: data.whyEn, reason_ar: data.whyAr,
        source: data.source, status: 'approved', batch_id: batchId,
      })));
      const { error: rErr } = pErr ? { error: pErr } : await supabaseAdmin.from('customer_document_requests').insert(chunk.map((p) => ({
        batch_id: batchId, customer_id: p.customerId, document_code: data.code, proposal_id: p.id, reason_en: data.whyEn, reason_ar: data.whyAr,
      })));
      if (pErr || rErr) {
        await supabaseAdmin.from('document_setup_batches').update({ undone_at: new Date().toISOString() }).eq('id', batchId);
        await supabaseAdmin.from('customer_document_requests').update({ retired_at: new Date().toISOString() }).eq('batch_id', batchId);
        await undoRule();
        throw new Error('Could not ask the customers. Nothing was changed.');
      }
    }
    const { logActivity } = await import('./activity.server');
    await logActivity(context, viewer, { action: 'add_document_type', inputs: { code: data.code, name: data.name, validRule: data.validRule, issuedWithin: data.issuedWithin, audience: data.audience, source: data.source },
      summary: `${data.code} · ${data.name} · ${ids.length} customers asked from ${new Date(Date.parse(effectiveAt) + 4 * 3_600_000).toISOString().slice(11, 16)} Dubai time` });
    return { code: data.code, batchId, effectiveAt, count: ids.length };
  });

/** Undo a new document type inside the undo window: no customer is asked, and the type is removed. */
export const undoDocumentType = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ batchId: z.uuid() }).strict().parse(d))
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    const { requireStaff } = await import('./viewer.server');
    const viewer = await requireStaff(context);
    if (!canAddDocumentType(viewer.role)) throw new Error('Unauthorized');
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: batch } = await supabaseAdmin.from('document_setup_batches').select('id, actor_id, effective_at, undone_at, reason, proposal_ids').eq('id', data.batchId).maybeSingle();
    if (!batch || batch.actor_id !== viewer.accountId || batch.reason !== 'master_data:add_document_type') throw new Error('Unauthorized');
    if (batch.undone_at || Date.parse(batch.effective_at) <= Date.now()) throw new Error('The undo window has closed.');
    // Read the code first: the undo clears each proposal's batch link.
    const { data: props } = await supabaseAdmin.from('document_setup_proposals').select('document_code').in('id', batch.proposal_ids.slice(0, 1));
    const { error } = await context.supabase.rpc('undo_document_setup', { p_batch: data.batchId });
    if (error) throw new Error('The undo window has closed.');
    // The undo returns proposals to pending; these were never meant for the approvals queue.
    await supabaseAdmin.from('document_setup_proposals').update({ status: 'returned' }).in('id', batch.proposal_ids);
    const code = props?.[0]?.document_code;
    if (code) await supabaseAdmin.from('document_rules').delete().eq('document_code', code).eq('source_file', 'master_data');
    const { logActivity } = await import('./activity.server');
    await logActivity(context, viewer, { action: 'undo_document_type', inputs: { batchId: data.batchId, code: code ?? null }, summary: `${code ?? 'Document type'} removed before it went live` });
    return { ok: true };
  });

/** Staff user IDs for the Team list. Senior compliance officer only. */
export const getTeam = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { requireStaff } = await import('./viewer.server');
    const viewer = await requireStaff(context);
    if (!canManageTeam(viewer.role)) throw new Error('Unauthorized');
    const { readStaffAccounts } = await import('./staff.functions');
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const [staff, { data: tickets }] = await Promise.all([
      readStaffAccounts(),
      supabaseAdmin.from('tickets').select('assigned_to, status').is('merged_into', null).neq('status', 'closed'),
    ]);
    return staff.map((s) => ({ ...s, openTickets: (tickets ?? []).filter((t) => t.assigned_to === s.id).length }));
  });

function temporaryPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(14));
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

/**
 * A senior compliance officer creates a user ID for a new service officer or compliance officer. The server picks
 * the next free ID and a one-time password, shown once to the senior compliance officer to hand over in person.
 */
export const createStaffUser = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => newStaffSchema.parse(d))
  .handler(async ({ data, context }): Promise<{ id: string; password: string }> => {
    const { requireStaff } = await import('./viewer.server');
    const viewer = await requireStaff(context);
    if (!canManageTeam(viewer.role)) throw new Error('Only a senior compliance officer can create user IDs.');
    const { readStaffAccounts } = await import('./staff.functions');
    const { accountEmail } = await import('./accounts');
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const id = nextStaffId((await readStaffAccounts()).map((s) => s.id), data.role);
    const password = temporaryPassword();
    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({ email: accountEmail(id), password, email_confirm: true });
    if (error || !created.user) throw new Error('Could not create the user ID. Please try again.');
    const userId = created.user.id;
    const [{ error: lErr }, { error: rErr }] = await Promise.all([
      supabaseAdmin.from('account_links').insert({ user_id: userId, account_id: id }),
      supabaseAdmin.from('user_roles').insert({ user_id: userId, role: data.role }),
    ]);
    if (lErr || rErr) {
      await supabaseAdmin.from('account_links').delete().eq('user_id', userId);
      await supabaseAdmin.from('user_roles').delete().eq('user_id', userId);
      await supabaseAdmin.auth.admin.deleteUser(userId);
      throw new Error('Could not create the user ID. Please try again.');
    }
    const { logActivity } = await import('./activity.server');
    await logActivity(context, viewer, { action: 'create_user', inputs: { id, role: data.role }, summary: `${id} · ${data.role}` });
    return { id, password };
  });
