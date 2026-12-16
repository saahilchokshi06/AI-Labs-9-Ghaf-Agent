import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { createServerFn } from '@tanstack/react-start';
import { nabatInputSchema, type NabatAnswer } from './nabat';

/** A free-text question from a signed-in customer about their own file. */
export const askNabat = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => nabatInputSchema.parse(input))
  .handler(async ({ data, context }): Promise<NabatAnswer> => {
    const { requireCustomer } = await import('./viewer.server');
    const viewer = await requireCustomer(context, data.customerId);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const [{ data: profile }, { data: demo }] = await Promise.all([
      supabaseAdmin.from('customer_profiles').select('legal_name').eq('customer_id', data.customerId).maybeSingle(),
      supabaseAdmin.from('demo_customers').select('business_name').eq('customer_id', data.customerId).maybeSingle(),
    ]);
    const { askNabatAI } = await import('./nabat.server');
    return askNabatAI(viewer, data, profile?.legal_name ?? demo?.business_name ?? null);
  });
