import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { z } from 'zod';
import { businessInput, nicknameSchema } from './businesses';
import { customerIdSchema } from './accounts';

export const getMyBusinesses = createServerFn({method:'GET'}).middleware([requireSupabaseAuth]).handler(async ({context}) => {
  const { resolveViewer } = await import('./viewer.server');
  const viewer = await resolveViewer(context);
  if (viewer?.role !== 'customer') throw new Error('Unauthorized');
  const { loadBusinesses } = await import('./businesses.server');
  return loadBusinesses(context.userId);
});
export const switchBusiness = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator(d=>businessInput.parse(d)).handler(async ({data,context})=>{
  const { requireCustomer } = await import('./viewer.server'); await requireCustomer(context,data.customerId);
  const { logBusinessAction } = await import('./businesses.server'); await logBusinessAction(context.userId,data.customerId,'switch',data.eventKey);
  return {customerId:data.customerId};
});
export const renameBusiness = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator(d=>businessInput.extend({nickname:nicknameSchema}).strict().parse(d)).handler(async ({data,context})=>{
  const { requireCustomer } = await import('./viewer.server'); await requireCustomer(context,data.customerId);
  const { error } = await context.supabase.rpc('rename_my_business',{p_customer:data.customerId,p_nickname:data.nickname,p_event:data.eventKey});
  if (error) throw new Error('Could not save nickname.');
  return {ok:true};
});
export const getRelatedBusinesses = createServerFn({method:'GET'}).middleware([requireSupabaseAuth]).inputValidator(d=>z.object({customerId:customerIdSchema}).strict().parse(d)).handler(async ({data,context})=>{
  const { requireStaff } = await import('./viewer.server'); await requireStaff(context);
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data: links,error } = await supabaseAdmin.from('business_profiles').select('user_id').eq('customer_id',data.customerId).limit(100);
  if(error) throw new Error('Could not load links.');
  if(!links?.length) return [];
  const {data: others,error: otherError} = await supabaseAdmin.from('business_profiles').select('customer_id').in('user_id',links.map(l=>l.user_id)).limit(1000);
  if(otherError) throw new Error('Could not load links.');
  return [...new Set((others??[]).map(l=>l.customer_id))].filter(id=>id!==data.customerId).sort();
});