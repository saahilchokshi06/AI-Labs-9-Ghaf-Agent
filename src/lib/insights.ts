import { z } from 'zod';

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(s => !Number.isNaN(Date.parse(s)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0,10) === s);
export const insightsFilterSchema = z.object({ from: isoDay.optional(), to: isoDay.optional(), document: z.string().regex(/^(?:[A-Z]{2,3})?$/).default(''), type: z.enum(['','document_check','person_review','exception','callback']).default('') }).strict().refine(v => !v.from || !v.to || v.from <= v.to, 'End date must follow start date.');
export type InsightsFilters = z.input<typeof insightsFilterSchema>;
export function defaultInsightsDates(now: string) {
  const day = new Date(new Date(now).getTime() + 4 * 3_600_000).toISOString().slice(0,10);
  const from = new Date(`${day}T00:00:00Z`); from.setUTCDate(from.getUTCDate()-29);
  return { from: from.toISOString().slice(0,10), to: day };
}
/** Before this day there is no data. It also stops a half-typed year (0202) from asking for 1,800 years of weeks. */
export const INSIGHTS_FIRST_DAY = '2020-01-01';
/** 'order': the start is after the end. 'day': not a real day, or before the first day. */
export type RangeProblem = 'order' | 'day' | null;
export function rangeProblem(from: string, to: string): RangeProblem {
  if (![from, to].every((d) => isoDay.safeParse(d).success && d >= INSIGHTS_FIRST_DAY)) return 'day';
  return from > to ? 'order' : null;
}
/**
 * The address can hold anything. This gives filters the server always takes: dates with a problem fall back to the last 30 days,
 * and the screen says so beside the field.
 */
export function insightsFromSearch(s: { insightsFrom?: string | undefined; insightsTo?: string | undefined; insightsDoc?: string | undefined; insightsType?: string | undefined }, now: string): { filters: Required<InsightsFilters>; typed: { from: string; to: string }; problem: RangeProblem } {
  const defaults = defaultInsightsDates(now);
  const typed = { from: s.insightsFrom ?? defaults.from, to: s.insightsTo ?? defaults.to };
  const problem = rangeProblem(typed.from, typed.to);
  return {
    typed, problem,
    filters: { ...(problem ? defaults : typed), document: /^[A-Z]{2,3}$/.test(s.insightsDoc ?? '') ? s.insightsDoc! : '',
      type: (TREND_TYPES as readonly string[]).includes(s.insightsType ?? '') ? (s.insightsType as (typeof TREND_TYPES)[number]) : '' },
  };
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

// ---------- Ticket trends (computed from tickets, Dubai time) ----------
export const TREND_TYPES = ['document_check', 'person_review', 'exception', 'callback'] as const;
export const HEAT_HOURS = ['00–04', '04–08', '08–12', '12–16', '16–20', '20–24'] as const;
export const HEAT_DAYS = [1, 2, 3, 4, 5, 6, 0] as const; // Monday first
export interface TrendsData {
  weeks: { start: string; counts: Record<(typeof TREND_TYPES)[number], number> }[];
  heat: number[][]; // [day index in HEAT_DAYS][hour bucket]
  closedBy: { id: string; value: number }[];
  statuses: { key: string; value: number }[]; // where the tickets opened in the period are now, closed ones too
}
/** Monday of the Dubai week that holds `iso`, as YYYY-MM-DD. */
export function dubaiWeekStart(iso: string): string {
  const d = new Date(Date.parse(iso) + 4 * 3_600_000);
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day);
  return d.toISOString().slice(0, 10);
}
export function ticketTrends(
  rows: { ticket_type: string; registered_at: string; status: string; decided_by: string | null; decided_at: string | null }[],
  from: string,
  to: string,
): TrendsData {
  const weeks = new Map<string, Record<(typeof TREND_TYPES)[number], number>>();
  for (let w = dubaiWeekStart(`${from}T00:00:00+04:00`); w <= to; ) {
    weeks.set(w, { document_check: 0, person_review: 0, exception: 0, callback: 0 });
    const n = new Date(`${w}T00:00:00Z`); n.setUTCDate(n.getUTCDate() + 7); w = n.toISOString().slice(0, 10);
  }
  const heat = HEAT_DAYS.map(() => HEAT_HOURS.map(() => 0));
  const closed = new Map<string, number>();
  const statuses = new Map<string, number>();
  for (const r of rows) {
    const local = new Date(Date.parse(r.registered_at) + 4 * 3_600_000);
    const day = local.toISOString().slice(0, 10);
    if (day >= from && day <= to) {
      statuses.set(r.status, (statuses.get(r.status) ?? 0) + 1);
      const wk = weeks.get(dubaiWeekStart(r.registered_at));
      if (wk && (TREND_TYPES as readonly string[]).includes(r.ticket_type)) wk[r.ticket_type as (typeof TREND_TYPES)[number]] += 1;
      const row = heat[HEAT_DAYS.indexOf(local.getUTCDay() as (typeof HEAT_DAYS)[number])];
      if (row) row[Math.floor(local.getUTCHours() / 4)] = (row[Math.floor(local.getUTCHours() / 4)] ?? 0) + 1;
    }
    if (r.status === 'closed' && r.decided_by && r.decided_at) {
      const dd = new Date(Date.parse(r.decided_at) + 4 * 3_600_000).toISOString().slice(0, 10);
      if (dd >= from && dd <= to) closed.set(r.decided_by, (closed.get(r.decided_by) ?? 0) + 1);
    }
  }
  return {
    weeks: [...weeks.entries()].map(([start, counts]) => ({ start, counts })),
    heat,
    statuses: [...statuses.entries()].map(([key, value]) => ({ key, value })).sort((a, b) => a.key.localeCompare(b.key)),
    closedBy: [...closed.entries()].map(([id, value]) => ({ id, value })).sort((a, b) => b.value - a.value || a.id.localeCompare(b.id)),
  };
}
