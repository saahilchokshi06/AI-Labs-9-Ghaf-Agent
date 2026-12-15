import { z } from 'zod';

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(s => !Number.isNaN(Date.parse(s)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0,10) === s);
export const insightsFilterSchema = z.object({ from: isoDay.optional(), to: isoDay.optional(), document: z.string().regex(/^(?:[A-Z]{2,3})?$/).default(''), type: z.enum(['','document_check','person_review','exception','callback']).default('') }).strict().refine(v => !v.from || !v.to || v.from <= v.to, 'End date must follow start date.');
export type InsightsFilters = z.input<typeof insightsFilterSchema>;
export function defaultInsightsDates(now: string) {
  const day = new Date(new Date(now).getTime() + 4 * 3_600_000).toISOString().slice(0,10);
  const from = new Date(`${day}T00:00:00Z`); from.setUTCDate(from.getUTCDate()-29);
  return { from: from.toISOString().slice(0,10), to: day };
}
export function ratioPercent(n: number, d: number): number | null { return d > 0 ? Math.round(n/d*100) : null; }
export function ageBucket(days: number): string { return days<=1?'0–1':days<=3?'2–3':days<=7?'4–7':'8+'; }
export function medianDays(days: number[]): number | null { const sorted=days.filter(d=>d>=0&&Number.isFinite(d)).sort((a,b)=>a-b); const middle=Math.floor(sorted.length/2); return sorted.length ? (sorted.length%2 ? sorted[middle] ?? null : ((sorted[middle-1]??0)+(sorted[middle]??0))/2) : null; }
export function failedCheckGroup(reason: string): string {
  if(['right_type','type','wrong_document'].includes(reason)) return 'type';
  if(['readable','pages','pages_missing','unreadable'].includes(reason)) return 'readable';
  if(['expired','minimum_validity','issued_within','tenancy_ended','latest','amendments'].includes(reason)) return 'valid';
  if(['matches_application','name_differs','owners','operators'].includes(reason)) return 'matches';
  if(['language','translation'].includes(reason)) return 'language';
  return 'other';
}
const ratio=z.object({n:z.number(),d:z.number()});
const row=z.object({key:z.string(),value:z.number(),baseline:z.number().optional()});
export const insightsResponseSchema=z.object({
  generatedAt:z.string(),baseline:z.object({held:ratio,asked:ratio,agreement:ratio}),
  now:z.object({blocked:z.number(),asked:ratio,agreement:ratio,returns:ratio}),
  statuses:z.array(row),ages:z.array(row),oldest:z.object({code:z.string(),days:z.number()}).nullable(),medianDays:z.number().nullable(),
  reasons:z.array(row),baselineReasons:z.array(row),documents:z.array(row),setup:z.array(row),modes:z.array(row),sharedUploads:z.number(),legacySharedUploads:z.number(),
  languages:z.array(z.object({key:z.string(),total:z.number(),fix:z.number(),person:z.number()})),documentCodes:z.array(z.string()),
  filters:z.object({from:z.string(),to:z.string(),document:z.string(),type:z.string()})
});
export type InsightsData=z.infer<typeof insightsResponseSchema>;
export type InsightsRow=z.infer<typeof row>;
export function insightsCsv(rows:{label:string;value:number|string;baseline?:number}[],filters:{from:string;to:string;document:string;type:string}) {
 const cell=(x:string|number)=>`"${String(x).replace(/"/g,'""')}"`;
 return '\uFEFF'+[['Label','Now','Baseline','From (Dubai)','To (Dubai)','Document','Ticket type'],...rows.map(r=>[r.label,r.value,r.baseline??'',filters.from,filters.to,filters.document||'All',filters.type||'All'])].map(r=>r.map(cell).join(',')).join('\r\n');
}
export function downloadInsightsCsv(csv:string,name:string) { const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000); }
