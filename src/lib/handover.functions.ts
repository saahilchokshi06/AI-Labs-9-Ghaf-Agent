import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { createServerFn } from '@tanstack/react-start';
import { handoverSchema, isHandoverRequest, safeHandoverWords, sameHandoverEvent } from './handover';
import { isExceptionRequest, splitReview } from './review';
import { getReply } from './chat';

export const saveHandover = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => handoverSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { requireCustomer } = await import('./viewer.server'); await requireCustomer(context, data.customerId);
    // Public demo operation, restricted to synthetic customers; not real customer authorization.
    if (!isHandoverRequest(data.text)) throw new Error('Not a handover request.');
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { buildCustomerReview } = await import('./review.server');
    const review = await buildCustomerReview(data.customerId).catch(() => null);
    if (!review) throw new Error('Could not save the handover.');
    const { held, toSend } = splitReview(review.rows);
    const reply = getReply('person', data.text, { lang: data.lang, held: held.length, toSend: toSend.length, sent: 0 });
    const entry = { customer_id: data.customerId, document_code: null, user_words: safeHandoverWords(data.text),
      app_checked: `Doc07 s3, s6, s7; profile checklist and periodic_review; ${held.length} reusable documents; ${toSend.length} requested documents; person or exception request; no document check performed`,
      app_told_user: reply, event_key: data.eventKey, event_source: data.source, is_exception: isExceptionRequest(data.text) };
    const { error: logError } = await supabaseAdmin.from('handover_log').insert(entry);
    if (logError) {
      if (logError.code !== '23505') throw new Error('Could not save the handover.');
      const { data: prior, error: priorError } = await supabaseAdmin.from('handover_log')
        .select('customer_id, event_source, user_words, app_told_user').eq('event_key', data.eventKey).single();
      if (priorError || !prior || !sameHandoverEvent(prior, data)) throw new Error('A retry cannot change the request.');
    }
    return { reply, eventKey: data.eventKey };
  });
