import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { customerIdSchema } from './accounts';
import { demoReviewDates, dubaiToday } from './review-dates';
import { canSendReminder } from './reminders';


export interface DemoCustomer {
  customer_id: string;
  business_name: string;
  contact_name: string;
  is_sample: boolean;
}

export interface FixGuide {
  reason_key: string;
  title_en: string;
  title_ar: string;
  body_en: string;
  body_ar: string;
  source: string;
}

export interface ReminderPrefs {
  channel_mode: 'in_app_only' | 'in_app_and_email';
  preferred_day: 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday';
}

export interface CustomerExtras {
  reviewDueDate: string | null;
  completedAt: string | null;
  reminderPrefs: ReminderPrefs;
  reminders: { id: string; document_code: string | null; kind: string; channel: string; sent_at: string }[];
}

export const getDemoCustomers = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).handler(async ({ context }): Promise<DemoCustomer[]> => {
  const { resolveViewer } = await import('./viewer.server');
  const viewer = await resolveViewer(context);
  if (!viewer) throw new Error('Unauthorized');
  if (viewer.role === 'customer' && !viewer.businessIds?.length) return [];
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  let query = supabaseAdmin
    .from('demo_customers')
    .select('customer_id, business_name, contact_name, is_sample')
    .order('customer_id');
  if (viewer.role === 'customer') query = query.in('customer_id', viewer.businessIds ?? []);
  const { data, error } = await query;
  if (error) throw new Error('Could not load demo customers.');
  return (data ?? []) as DemoCustomer[];
});

export const getFixGuides = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).handler(async (): Promise<FixGuide[]> => {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data, error } = await supabaseAdmin
    .from('fix_guides')
    .select('reason_key, title_en, title_ar, body_en, body_ar, source')
    .order('reason_key');
  if (error) throw new Error('Could not load fix guides.');
  return (data ?? []) as FixGuide[];
});

export const getCustomerExtras = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ customerId: customerIdSchema }).parse(d))
  .handler(async ({ data, context }): Promise<CustomerExtras> => {
    const { requireCustomer } = await import('./viewer.server'); await requireCustomer(context, data.customerId);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const [{ data: dueRows }, { data: revRow }, { data: prefRow }, { data: remRows }] = await Promise.all([
      supabaseAdmin.from('demo_review_dates').select('opened_offset_days, due_offset_days').eq('customer_id', data.customerId).maybeSingle(),
      supabaseAdmin
        .from('customer_reviews')
        .select('completed_at')
        .eq('customer_id', data.customerId)
        .maybeSingle(),
      supabaseAdmin
        .from('reminder_preferences')
        .select('channel_mode, preferred_day')
        .eq('customer_id', data.customerId)
        .maybeSingle(),
      supabaseAdmin
        .from('reminder_log')
        .select('id, document_code, kind, channel, sent_at')
        .eq('customer_id', data.customerId)
        .order('sent_at', { ascending: false })
        .limit(50),
    ]);
    return {
      // App-owned demo dates, relative to today; periodic_review.review_due_date stays as imported.
      reviewDueDate: demoReviewDates(dubaiToday(), dueRows?.opened_offset_days ?? -5, dueRows?.due_offset_days ?? 30).dueOn,
      completedAt: revRow?.completed_at ?? null,
      reminderPrefs: {
        channel_mode: (prefRow?.channel_mode === 'in_app_and_email' ? 'in_app_and_email' : 'in_app_only'),
        preferred_day: (prefRow?.preferred_day as ReminderPrefs['preferred_day']) ?? 'monday',
      },
      reminders: (remRows ?? []) as CustomerExtras['reminders'],
    };
  });

export const saveReminderPrefs = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({
      customerId: customerIdSchema,
      channelMode: z.enum(['in_app_only', 'in_app_and_email']),
      preferredDay: z.enum(['monday', 'tuesday', 'wednesday', 'thursday', 'friday']),
    }).strict().parse(d),
  )
  .handler(async ({ data, context }): Promise<ReminderPrefs> => {
    const { requireCustomer } = await import('./viewer.server'); await requireCustomer(context, data.customerId);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { error } = await supabaseAdmin.from('reminder_preferences').upsert({
      customer_id: data.customerId,
      channel_mode: data.channelMode,
      preferred_day: data.preferredDay,
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error('Could not save reminder preferences.');
    return { channel_mode: data.channelMode, preferred_day: data.preferredDay };
  });

export const recordReminderIfAllowed = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({
      customerId: customerIdSchema,
      documentCode: z.string().max(20).nullable(),
      kind: z.enum(['review_outstanding', 'vault_expiry_90d']),
      channel: z.enum(['in_app', 'email_preview']),
    }).strict().parse(d),
  )
  .handler(async ({ data, context }) => {
    const { requireCustomer } = await import('./viewer.server'); await requireCustomer(context, data.customerId);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: existing, error: rErr } = await supabaseAdmin
      .from('reminder_log')
      .select('document_code, sent_at')
      .eq('customer_id', data.customerId);
    if (rErr) throw new Error('Could not check reminder history.');
    const check = canSendReminder(existing ?? [], data.documentCode);
    if (!check.allowed) {
      return { logged: false, totalSent: check.totalSent, lastSentAt: check.lastSentAt, reason: check.reason ?? null };
    }
    const now = new Date().toISOString();
    const { error: insErr } = await supabaseAdmin.from('reminder_log').insert({
      customer_id: data.customerId,
      document_code: data.documentCode,
      kind: data.kind,
      channel: data.channel,
      sent_at: now,
    });
    if (insErr) throw new Error('Could not log reminder.');
    return { logged: true, totalSent: check.totalSent + 1, lastSentAt: now, reason: null };
  });

export const markReviewComplete = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ customerId: customerIdSchema }).strict().parse(d))
  .handler(async ({ data, context }): Promise<{ completedAt: string }> => {
    const { requireCustomer } = await import('./viewer.server'); await requireCustomer(context, data.customerId);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: existing } = await supabaseAdmin
      .from('customer_reviews')
      .select('completed_at')
      .eq('customer_id', data.customerId)
      .maybeSingle();
    if (existing?.completed_at) return { completedAt: existing.completed_at };
    const now = new Date().toISOString();
    const { error } = await supabaseAdmin.from('customer_reviews').upsert({
      customer_id: data.customerId,
      status: 'open',
      completed_at: now,
      updated_at: now,
    });
    if (error) throw new Error('Could not record review completion.');
    return { completedAt: now };
  });

export const saveChatFeedback = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({
      customerId: customerIdSchema,
      messageKey: z.string().min(1).max(120),
      rating: z.enum(['up', 'down']),
      lang: z.enum(['en', 'ar']),
    }).strict().parse(d),
  )
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    const { requireCustomer } = await import('./viewer.server'); await requireCustomer(context, data.customerId);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { error } = await supabaseAdmin.from('chat_feedback_log').upsert(
      {
        customer_id: data.customerId,
        message_key: data.messageKey,
        rating: data.rating,
        lang: data.lang,
      },
      { onConflict: 'customer_id,message_key' },
    );
    if (error) throw new Error('Could not save feedback.');
    return { ok: true };
  });

export const bookCallback = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({
      customerId: customerIdSchema,
      slot: z.string().min(4).max(60),
      language: z.enum(['en', 'ar']),
      progressSummary: z.string().min(1).max(200),
    }).strict().parse(d),
  )
  .handler(async ({ data, context }): Promise<{ ticketCode: string }> => {
    const { requireCustomer } = await import('./viewer.server'); await requireCustomer(context, data.customerId);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const suffix = Math.floor(1000 + Math.random() * 9000);
    const ticketCode = `CB-${suffix}`;
    const now = new Date().toISOString();
    const { data: created, error } = await supabaseAdmin
      .from('tickets')
      .insert({
        ticket_code: ticketCode,
        customer_id: data.customerId,
        document_code: null,
        ticket_type: 'callback',
        status: 'new',
        origin: 'event',
        source_event_key: `callback:${crypto.randomUUID()}`,
        callback_slot: data.slot,
        callback_language: data.language,
        progress_snapshot: data.progressSummary,
        registered_at: now,
        updated_at: now,
      })
      .select('id, ticket_code')
      .single();
    if (error || !created) throw new Error('Could not book callback.');
    await supabaseAdmin.from('ticket_history').insert({
      ticket_id: created.id,
      ticket_code: created.ticket_code,
      actor_id: 'CUSTOMER',
      actor_role: 'customer',
      action: 'callback_booked',
      from_status: null,
      to_status: 'new',
      detail: `${data.slot} (${data.language.toUpperCase()}) · ${data.progressSummary}`,
    });
    return { ticketCode: created.ticket_code };
  });