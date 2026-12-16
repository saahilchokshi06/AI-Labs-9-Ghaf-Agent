import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { redirect } from '@tanstack/react-router';
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { canRelease, canResolve, OUTCOME_STATUS, resolutionProblem, resolveSchema, asksCustomer } from './resolution';
import { actorFromViewer, normalizeChecks, type TicketHistoryRow, type TicketRow } from './staff';
import type { DocumentSlot } from './documents';
import { ticketActivityAction } from './activity';
import { FILE_READ_CONFIRMED, savedConfirmationSchema, type SavedConfirmation } from './file-reading';

export interface TicketUpload { id: string; slot: number; fileName: string; mimeType: string; uploadedAt: string; pageCount: number | null; isLatest: boolean }
export type PreMark = 'pass' | 'fail' | 'unknown';
export interface PreCheck {
  rightType: PreMark; readable: PreMark; valid: PreMark; matches: PreMark; language: PreMark;
  outcome: string | null; ruleFailed: string | null; cutoffDate: string | null; evaluatedOn: string | null;
  rule: { valid_rule: string | null; issued_within: string | null } | null; onChecklist: boolean;
}
export interface TicketDetail {
  ticket: TicketRow;
  businessName: string | null;
  history: (TicketHistoryRow & { outcome: string | null; reason_key: string | null; customer_message: string | null; internal_note: string | null })[];
  slots: DocumentSlot[];
  uploads: TicketUpload[];
  precheck: PreCheck | null;
  /** What the AI read in the file, next to what the customer confirmed. Null when the AI did not read it. */
  fileReading: SavedConfirmation | null;
  exception: { words: string | null; checked: string | null; detail: string | null } | null;
  profile: null | { businessType: string | null; country: string | null; licensed: boolean | null; sectors: string[]; higherRisk: boolean; preferredLanguage: 'en' | 'ar' };
  contact: { reminders: number; lastReminder: string | null; lastMessage: { body: string; createdAt: string } | null };
  step: number;
  inReview: boolean;
}

const ALL_CHECKS = { right_type: true, readable: true, valid_and_current: true, matches_application: true, language: true };
const NO_CHECKS = { right_type: false, readable: false, valid_and_current: false, matches_application: false, language: false };

function mapTicket(r: Record<string, unknown>): TicketRow {
  return { ...(r as unknown as TicketRow), checks: normalizeChecks(r['checks']) };
}

async function actorFor(context: Parameters<typeof import('./viewer.server').requireStaff>[0]) {
  const { requireStaff } = await import('./viewer.server');
  const actor = actorFromViewer(await requireStaff(context));
  if (!actor) throw new Error('Unauthorized');
  return actor;
}

export const getTicketDetail = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ ticketCode: z.string().regex(/^[A-Z]{2}-\d{4,6}$/) }).strict().parse(d))
  .handler(async ({ data, context }): Promise<TicketDetail> => {
    const opener = await actorFor(context);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: raw } = await supabaseAdmin.from('tickets').select('*').eq('ticket_code', data.ticketCode).maybeSingle();
    if (!raw) throw new Error('Ticket not found.');
    if (raw.merged_into) {
      const { data: canonical } = await supabaseAdmin.from('tickets').select('ticket_code').eq('id',raw.merged_into).single();
      if (!canonical) throw new Error('Ticket not found.');
      throw redirect({to:'/staff/tickets/$ticketId',params:{ticketId:canonical.ticket_code}});
    }
    const ticket = mapTicket(raw as unknown as Record<string, unknown>);
    const cid = ticket.customer_id;
    const [{ data: hist }, { data: demo }, { data: rem }, { data: msgs }, { data: uploads }, { data: rev }] = await Promise.all([
      supabaseAdmin.from('ticket_history').select('*').eq('ticket_id', ticket.id).order('created_at', { ascending: true }),
      supabaseAdmin.from('demo_customers').select('business_name').eq('customer_id', cid).maybeSingle(),
      supabaseAdmin.from('reminder_log').select('sent_at').eq('customer_id', cid).order('sent_at', { ascending: false }),
      supabaseAdmin.from('ticket_messages').select('body, created_at').eq('customer_id', cid).order('created_at', { ascending: false }).limit(1),
      supabaseAdmin.from('document_uploads').select('id, slot, file_name, mime_type, uploaded_at, page_count, submission_key, document_code')
        .eq('customer_id', cid).order('uploaded_at', { ascending: false }),
      supabaseAdmin.from('customer_reviews').select('status').eq('customer_id', cid).maybeSingle(),
    ]);

    const { loadProfile, evaluateProfile, buildCustomerReview } = await import('./review.server');
    const { buildDocumentSlots } = await import('./documents.server');
    const profileRow = await loadProfile(cid);
    let profile: TicketDetail['profile'] = null;
    let slots: DocumentSlot[] = [];
    let inReview = false;
    if (profileRow) {
      const elig = await evaluateProfile(profileRow).catch(() => null);
      const { data: country } = profileRow.country_incorporated
        ? await supabaseAdmin.from('eligibility_countries').select('country').eq('code', profileRow.country_incorporated).maybeSingle()
        : { data: null };
      profile = {
        businessType: profileRow.business_type, country: country?.country ?? profileRow.country_incorporated,
        licensed: profileRow.holds_financial_licence, sectors: profileRow.sectors ?? [],
        higherRisk: elig?.kind === 'checklist' && elig.higherRisk,
        preferredLanguage: profileRow.preferred_language === 'ar' ? 'ar' : 'en',
      };
      const review = await buildCustomerReview(cid).catch(() => null);
      inReview = review?.inReview ?? false;
      slots = (await buildDocumentSlots(cid).catch(() => ({ slots: [] as DocumentSlot[] }))).slots;
    }

    const docUploads = (uploads ?? []).filter((u) => u.document_code === ticket.document_code);
    const latestIds = new Set(slots.map((s) => s.latest?.id).filter(Boolean));
    let precheck: PreCheck | null = null;
    const key = ticket.current_submission_key ?? null;
    if (ticket.document_code) {
      const [{ data: chk }, { data: rule }] = await Promise.all([
        key ? supabaseAdmin.from('document_check_log').select('outcome, rule_failed, cutoff_date, evaluated_on, response_language, rule_snapshot').eq('submission_key', key).maybeSingle() : Promise.resolve({ data: null }),
        import('./document-setup.server').then(async ({liveSetupRules}) => ({ data: (await liveSetupRules()).find(r => r.document_code === ticket.document_code) ?? null })),
      ]);
      const onChecklist = slots.some((s) => s.documentCode === ticket.document_code);
      const o = chk?.outcome ?? null;
      const rf = chk?.rule_failed ?? '';
      precheck = {
        // Right type: the customer chose this checklist item; a person confirms the file is that document.
        rightType: onChecklist ? 'pass' : 'fail',
        readable: 'unknown',
        valid: o === 'passed' ? 'pass' : o === 'fix' && !/language/i.test(rf) ? 'fail' : 'unknown',
        matches: 'unknown',
        language: o === 'passed' ? 'pass' : o === 'fix' && /language/i.test(rf) ? 'fail' : 'unknown',
        outcome: o, ruleFailed: chk?.rule_failed ?? null, cutoffDate: chk?.cutoff_date ?? null, evaluatedOn: chk?.evaluated_on ?? null,
        rule: (chk?.rule_snapshot as unknown as PreCheck["rule"]) ?? rule ?? null, onChecklist,
      };
    }

    let fileReading: SavedConfirmation | null = null;
    if (key && ticket.document_code) {
      const { data: read } = await supabaseAdmin.from('ai_activity_log').select('answer, customer_id, answer_kind').eq('id', key).maybeSingle();
      if (read?.answer_kind === FILE_READ_CONFIRMED && read.customer_id === cid) {
        try { fileReading = savedConfirmationSchema.parse(JSON.parse(read.answer)); } catch { fileReading = null; }
      }
    }

    let exception: TicketDetail['exception'] = null;
    if (ticket.ticket_type === 'exception' || !ticket.document_code) {
      const ev = (raw as { source_event_key?: string | null }).source_event_key ?? '';
      let words: string | null = null; let checked: string | null = null;
      if (ev.startsWith('handover:')) {
        const { data: h } = await supabaseAdmin.from('handover_log').select('user_words, app_checked').eq('event_key', ev.slice(9)).maybeSingle();
        words = h?.user_words ?? null; checked = h?.app_checked ?? null;
      }
      exception = { words, checked, detail: (hist ?? [])[0]?.detail ?? null };
    }

    const sendSlots = slots.filter((s) => !s.held);
    const step = !profileRow?.confirmed_at && !profileRow?.completed_at ? 0
      : rev?.status === 'closed' ? 4
      : sendSlots.some((s) => !s.latest || s.latest.reviewStatus === 'requested') ? 1
      : sendSlots.some((s) => s.latest?.reviewStatus === 'waiting') ? 2 : 3;

    {
      const { logActivity } = await import('./activity.server');
      const pre = precheck ? ` · checks: ${precheck.outcome ?? 'not run'}${precheck.ruleFailed ? ` (${precheck.ruleFailed})` : ''}` : '';
      await logActivity(context, { accountId: opener.id, role: opener.role }, { action: 'open_ticket', inputs: { ticketCode: data.ticketCode },
        summary: `${ticket.ticket_type} · ${ticket.status} · ${docUploads.length} uploads${pre}`, ticketCode: ticket.ticket_code, customerId: cid });
    }
    return {
      ticket, businessName: demo?.business_name ?? null,
      history: (hist ?? []) as TicketDetail['history'],
      slots,
      uploads: docUploads.map((u) => ({ id: u.id, slot: u.slot, fileName: u.file_name, mimeType: u.mime_type, uploadedAt: u.uploaded_at, pageCount: u.page_count, isLatest: latestIds.has(u.id) })),
      precheck, fileReading, exception, profile,
      contact: { reminders: Math.min(3, rem?.length ?? 0), lastReminder: rem?.[0]?.sent_at ?? null, lastMessage: msgs?.[0] ? { body: msgs[0].body, createdAt: msgs[0].created_at } : null },
      step, inReview,
    };
  });

export const resolveTicket = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => resolveSchema.parse(d))
  .handler(async ({ data, context }): Promise<{ status: string }> => {
    const actor = await actorFor(context);
    const problem = resolutionProblem(data);
    if (problem) throw new Error(problem);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: raw } = await supabaseAdmin.from('tickets').select('*').eq('id', data.ticketId).maybeSingle();
    if (!raw) throw new Error('Ticket not found.');
    if (raw.merged_into) throw new Error('Open the canonical ticket.');
    const ticket = mapTicket(raw as unknown as Record<string, unknown>);
    const ok = canResolve(actor, ticket, data.outcome);
    if (!ok.allowed) throw new Error(ok.reason);
    const passesDocument = Boolean(ticket.document_code) && (data.outcome === 'pass_to_compliance' || data.outcome === 'accept_document');
    if (passesDocument) {
      const { count } = await supabaseAdmin.from('document_uploads').select('id', { count: 'exact', head: true }).eq('customer_id', ticket.customer_id).eq('document_code', ticket.document_code!);
      if (!count) throw new Error('There is no file yet. Ask the customer for it.');
    }
    const toStatus = OUTCOME_STATUS[data.outcome];
    const now = new Date().toISOString();
    const closing = toStatus === 'closed';
    // Optimistic concurrency: only update if the status has not changed since we read it.
    const { data: upd, error } = await supabaseAdmin.from('tickets').update({
      status: toStatus, updated_at: now,
      ...(closing ? { decided_by: actor.id, decided_at: now } : {}),
      // Passing a document on means the officer did all five checks; a new file or a return starts them again.
      ...(passesDocument ? { checks: ALL_CHECKS } : data.outcome === 'ask_new_file' || data.outcome === 'return_to_officer' ? { checks: NO_CHECKS } : {}),
    }).eq('id', ticket.id).eq('status', ticket.status).select('id').maybeSingle();
    if (error || !upd) throw new Error('This ticket changed. Please reload it.');
    const message = asksCustomer(data.outcome) ? (data.message ?? '').trim() : null;
    if (message) {
      await supabaseAdmin.from('ticket_messages').update({ resolved_at: now }).eq('ticket_id', ticket.id).is('resolved_at', null);
      const { error: mErr } = await supabaseAdmin.from('ticket_messages').insert({
        ticket_id: ticket.id, customer_id: ticket.customer_id, document_code: ticket.document_code,
        reason_key: data.reasonKey ?? 'other', body: message, lang: data.lang, sent_by: actor.id,
      });
      if (mErr) throw new Error('Could not save the message.');
    }
    await supabaseAdmin.from('ticket_history').insert({
      ticket_id: ticket.id, ticket_code: ticket.ticket_code, actor_id: actor.id, actor_role: actor.role,
      action: data.outcome, from_status: ticket.status, to_status: toStatus, detail: 'Doc07 s7',
      outcome: data.outcome, reason_key: data.reasonKey, customer_message: message, internal_note: data.note?.trim() || null,
    });
    const logged = ticketActivityAction(data.outcome);
    if (logged) {
      const { logActivity } = await import('./activity.server');
      await logActivity(context, { accountId: actor.id, role: actor.role }, { action: logged, inputs: { outcome: data.outcome, reasonKey: data.reasonKey },
        summary: `${ticket.status} → ${toStatus}${message ? ' · message to customer saved' : ''}`, ticketCode: ticket.ticket_code, customerId: ticket.customer_id });
    }
    return { status: toStatus };
  });

export const releaseTicket = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ ticketId: z.uuid() }).strict().parse(d))
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    const actor = await actorFor(context);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: raw } = await supabaseAdmin.from('tickets').select('*').eq('id', data.ticketId).maybeSingle();
    if (!raw) throw new Error('Ticket not found.');
    if (raw.merged_into) throw new Error('Open the canonical ticket.');
    const ticket = mapTicket(raw as unknown as Record<string, unknown>);
    if (!canRelease(actor, ticket)) throw new Error('You can only release a ticket you have taken.');
    const now = new Date().toISOString();
    const { data: upd } = await supabaseAdmin.from('tickets').update({ status: 'new', assigned_to: null, taken_by: null, updated_at: now })
      .eq('id', ticket.id).eq('status', ticket.status).select('id').maybeSingle();
    if (!upd) throw new Error('This ticket changed. Please reload it.');
    await supabaseAdmin.from('ticket_history').insert({ ticket_id: ticket.id, ticket_code: ticket.ticket_code, actor_id: actor.id, actor_role: actor.role,
      action: 'release', from_status: ticket.status, to_status: 'new', detail: 'Released; Doc07 s7' });
    return { ok: true };
  });

/** Customer: open officer messages about their documents. */
export const getMyMessages = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ customerId: z.string().regex(/^CU-\d{5}$/) }).strict().parse(d))
  .handler(async ({ data, context }): Promise<{ documentCode: string | null; body: string; createdAt: string }[]> => {
    const { requireCustomer } = await import('./viewer.server');
    await requireCustomer(context, data.customerId);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: rows } = await supabaseAdmin.from('ticket_messages').select('document_code, body, created_at')
      .eq('customer_id', data.customerId).is('resolved_at', null).order('created_at', { ascending: false });
    // Only the officer's message: never notes, flags or check results.
    return (rows ?? []).map((r) => ({ documentCode: r.document_code, body: r.body, createdAt: r.created_at }));
  });
