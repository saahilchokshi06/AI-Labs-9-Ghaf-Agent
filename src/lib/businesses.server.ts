import { supabaseAdmin } from '@/integrations/supabase/client.server';
import { buildDocumentSlots } from './documents.server';
import { businessSummary, sortBusinesses, type BusinessCard } from './businesses';

export async function loadBusinesses(userId: string): Promise<BusinessCard[]> {
  const { data: links, error } = await supabaseAdmin.from('business_profiles').select('customer_id,nickname').eq('user_id', userId).limit(100);
  if (error) throw new Error('Could not load businesses.');
  return sortBusinesses(await Promise.all((links ?? []).map(async link => {
    const [{ data: profile }, { data: demo }, { data: review }, docs] = await Promise.all([
      supabaseAdmin.from('customer_profiles').select('legal_name,business_type').eq('customer_id',link.customer_id).maybeSingle(),
      supabaseAdmin.from('demo_customers').select('business_name').eq('customer_id',link.customer_id).maybeSingle(),
      supabaseAdmin.from('customer_reviews').select('status,completed_at').eq('customer_id',link.customer_id).maybeSingle(),
      buildDocumentSlots(link.customer_id),
    ]);
    return { customerId: link.customer_id, nickname: link.nickname ?? profile?.legal_name ?? demo?.business_name ?? link.customer_id, businessType: profile?.business_type ?? '', ...businessSummary(docs.slots,docs.unlocked,docs.referral,review?.status==='closed') };
  })));
}
export async function logBusinessAction(userId: string, customerId: string, action: 'upload'|'switch'|'nickname', eventKey: string) {
  const {data:prior,error:priorError}=await supabaseAdmin.from('business_activity_log').select('user_id,customer_id,action').eq('event_key',eventKey).maybeSingle();
  if(priorError || (prior&&(prior.user_id!==userId||prior.customer_id!==customerId||prior.action!==action))) throw new Error('Invalid activity retry.');
  const { error } = await supabaseAdmin.from('business_activity_log').upsert({user_id:userId,customer_id:customerId,action,event_key:eventKey},{onConflict:'event_key',ignoreDuplicates:true});
  if (error) throw new Error('Could not save activity.');
}