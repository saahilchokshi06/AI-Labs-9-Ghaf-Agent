import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { defaultInsightsDates, insightsFilterSchema, insightsResponseSchema, ticketTrends } from './insights';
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

/** Weekly volume by type, a weekday-by-hour heat map and closures by officer, from tickets (Dubai time). */
export const getTicketTrends=createServerFn({method:'GET'}).middleware([requireSupabaseAuth]).inputValidator(d=>insightsFilterSchema.parse(d)).handler(async({data,context})=>{
 const {requireStaff}=await import('./viewer.server');await requireStaff(context);
 const defaults=defaultInsightsDates(new Date().toISOString());
 const from=data.from??defaults.from,to=data.to??defaults.to;
 if(from>to) throw new Error('End date must follow start date.');
 const {supabaseAdmin}=await import('@/integrations/supabase/client.server');
 const rows:{ticket_type:string;registered_at:string;status:string;decided_by:string|null;decided_at:string|null}[]=[];
 for(let start=0;start<50_000;start+=1000){
  let q=supabaseAdmin.from('tickets').select('ticket_type, registered_at, status, decided_by, decided_at').is('merged_into',null)
   // Opened or decided in the period: registered by its end, and last touched after its start.
   .lte('registered_at',`${to}T23:59:59.999+04:00`).gte('updated_at',`${from}T00:00:00+04:00`);
  if(data.document) q=q.eq('document_code',data.document);
  if(data.type) q=q.eq('ticket_type',data.type);
  const {data:page,error}=await q.order('registered_at').range(start,start+999);
  if(error) throw new Error('Could not load ticket trends.');
  rows.push(...(page??[]));
  if(!page||page.length<1000) break;
 }
 return ticketTrends(rows,from,to);
});
