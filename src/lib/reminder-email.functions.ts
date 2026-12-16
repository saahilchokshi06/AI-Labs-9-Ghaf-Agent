import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { customerIdSchema } from './accounts';
import { saysDecision } from './ai-assist';
import type { DocumentRule } from './document-check';
import { canEmailReminder, stillToSend } from './reminder-email';
import { actorFromViewer } from './staff';

export interface ReminderContext {
  name: string | null; business: string; workEmail: string | null; preferredLanguage: 'en' | 'ar'; inReview: boolean;
  sent: number; total: number;
  documents: { code: string; type: string; slot: number; slots: number; rule: DocumentRule | null }[];
  /** The customer saved "In-app only" (Doc06 A4). The default, with nothing saved, is not a request to stop. */
  optedOut: boolean;
  emails: number; lastSentAt: string | null; allowed: boolean; reason: 'max_three' | 'one_per_week' | null;
}

async function loadContext(customerId: string): Promise<ReminderContext> {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { buildDocumentSlots } = await import('./documents.server');
  const { buildCustomerReview, loadProfile } = await import('./review.server');
  const [{ slots }, review, profile, { data: pref, error: prefError }, { data: log, error: logError }] = await Promise.all([
    buildDocumentSlots(customerId), buildCustomerReview(customerId), loadProfile(customerId),
    supabaseAdmin.from('reminder_preferences').select('channel_mode').eq('customer_id', customerId).maybeSingle(),
    supabaseAdmin.from('reminder_log').select('document_code, kind, channel, sent_at').eq('customer_id', customerId),
  ]);
  if (prefError || logError) throw new Error('Could not check reminder history.');
  const asked = slots.filter((s) => !s.held), left = asked.filter(stillToSend);
  const limit = canEmailReminder(log ?? []);
  return {
    name: profile?.full_name ?? null, business: profile?.legal_name ?? customerId, workEmail: profile?.work_email ?? null,
    preferredLanguage: profile?.preferred_language === 'ar' ? 'ar' : 'en', inReview: review.inReview,
    sent: asked.length - left.length, total: asked.length,
    documents: left.map((s) => ({
      code: s.documentCode, type: s.documentType, slot: s.slot, slots: s.slots,
      rule: review.rows.find((r) => r.document_code === s.documentCode)?.rule ?? null,
    })),
    optedOut: pref?.channel_mode === 'in_app_only',
    emails: limit.totalSent, lastSentAt: limit.lastSentAt, allowed: limit.allowed, reason: limit.reason ?? null,
  };
}

export const getReminderContext = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ customerId: customerIdSchema }).strict().parse(d))
  .handler(async ({ data, context }): Promise<ReminderContext> => {
    const { requireStaff } = await import('./viewer.server'); await requireStaff(context);
    return loadContext(data.customerId);
  });

/** Records a reminder email. Nothing is sent: email is not connected. The Doc06 limits are checked again here. */
export const logReminderEmail = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    customerId: customerIdSchema, tone: z.enum(['friendly', 'formal']), lang: z.enum(['en', 'ar']),
    subject: z.string().trim().min(1).max(150), body: z.string().trim().min(1).max(4000),
  }).strict().parse(d))
  .handler(async ({ data, context }): Promise<{ logged: boolean }> => {
    const { requireStaff } = await import('./viewer.server');
    const actor = actorFromViewer(await requireStaff(context));
    if (!actor) throw new Error('Unauthorized');
    const c = await loadContext(data.customerId);
    if (!c.allowed || c.optedOut || !c.documents.length || !c.workEmail || saysDecision(`${data.subject}\n${data.body}`)) return { logged: false };
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { error } = await supabaseAdmin.from('reminder_log').insert({
      customer_id: data.customerId, document_code: null, kind: 'review_outstanding', channel: 'email_preview', sent_at: new Date().toISOString(),
    });
    if (error) throw new Error('Could not log reminder.');
    // Keep the text too (Doc06 A9): on the customer's newest open ticket, beside the other notes and contact records.
    const { data: tickets } = await supabaseAdmin.from('tickets').select('id, ticket_code, status, registered_at').eq('customer_id', data.customerId).is('merged_into', null);
    const tk = [...(tickets ?? [])].sort((a, b) => Number(a.status === 'closed') - Number(b.status === 'closed') || b.registered_at.localeCompare(a.registered_at))[0];
    if (tk) {
      const { error: noteError } = await supabaseAdmin.from('ticket_history').insert({
        ticket_id: tk.id, ticket_code: tk.ticket_code, actor_id: actor.id, actor_role: actor.role, action: 'contact_email_draft',
        from_status: tk.status, to_status: tk.status, internal_note: null, customer_message: data.body,
        detail: `Reminder email · logged, not sent (email is not connected yet) · To: ${c.workEmail} · Subject: ${data.subject}`,
      });
      if (noteError) console.error('reminder text not saved', noteError.message);
    }
    const { logActivity } = await import('./activity.server');
    await logActivity(context, { accountId: actor.id, role: actor.role }, {
      action: 'draft_email', inputs: { tone: data.tone, language: data.lang, documents: c.documents.map((x) => x.code) },
      summary: 'Reminder email logged (not sent)', ticketCode: tk?.ticket_code ?? null, customerId: data.customerId,
    });
    return { logged: true };
  });
