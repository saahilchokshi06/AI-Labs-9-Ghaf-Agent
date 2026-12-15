import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { defaultInsightsDates, insightsFilterSchema, insightsResponseSchema } from './insights';
export const getStaffInsights=createServerFn({method:'GET'}).middleware([requireSupabaseAuth]).inputValidator(d=>insightsFilterSchema.parse(d)).handler(async({data,context})=>{
 const {requireStaff}=await import('./viewer.server');await requireStaff(context);
 const defaults=defaultInsightsDates(new Date().toISOString());
 const filters={...data,from:data.from??defaults.from,to:data.to??defaults.to};
 if(filters.from>filters.to) throw new Error('End date must follow start date.');
 const {supabaseAdmin}=await import('@/integrations/supabase/client.server');
 const {data:result,error}=await supabaseAdmin.rpc('get_staff_insights',{p_from:filters.from,p_to:filters.to,p_document:filters.document,p_type:filters.type});
 if(error) { console.error('Insights aggregation failed',error.code);throw new Error('Could not load Insights.'); }
 return insightsResponseSchema.parse({...((result??{}) as Record<string,unknown>),filters});
});
