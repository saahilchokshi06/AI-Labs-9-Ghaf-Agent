import { useSuspenseQuery } from '@tanstack/react-query';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { Download, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAppState } from './app-state';
import { INSIGHTS_STRINGS } from '@/lib/insights-i18n';
import { STAFF_STRINGS } from '@/lib/staff-i18n';
import { insightsQueryOptions } from '@/lib/insights-query';
import { downloadInsightsCsv, insightsCsv, ratioPercent, type InsightsFilters, type InsightsRow } from '@/lib/insights';

const card='min-w-0 rounded-3xl border border-border bg-card p-5 space-y-4';
const control='min-h-11 w-full min-w-0 rounded-xl border border-border bg-background px-3 py-2 text-sm';
export function StaffInsights(){
 const {lang}=useAppState();const s=INSIGHTS_STRINGS[lang];const staff=STAFF_STRINGS[lang];
 const search=getRouteApi('/_authenticated/_staff/staff').useSearch();
 const navigate=useNavigate({from:'/staff'});
 const type=['document_check','person_review','exception','callback'].includes(search.insightsType??'')?search.insightsType??'':'';
 const filters:InsightsFilters={...(search.insightsFrom?{from:search.insightsFrom}:{}),...(search.insightsTo?{to:search.insightsTo}:{}),document:search.insightsDoc??'',type:type as ''|'document_check'|'person_review'|'exception'|'callback'};
 const {data:d,refetch,isFetching}=useSuspenseQuery(insightsQueryOptions(filters));
 const update=(key:'insightsFrom'|'insightsTo'|'insightsDoc'|'insightsType',value:string)=>void navigate({search:prev=>({...prev,[key]:value||undefined}),replace:true});
 const labels=(map:Record<string,string>,key:string)=>map[key]??key;
 const number=(n:number)=>new Intl.NumberFormat('en-GB',{maximumFractionDigits:1}).format(n);
 const ratio=(r:{n:number;d:number})=>r.d?`${number(r.n)} ${s.of} ${number(r.d)} (${ratioPercent(r.n,r.d)}%)`:s.notData;
 const source=(text:string)=><p className="text-[0.8125rem] text-muted-foreground break-words">{s.source}: {text}</p>;
 const exportRows=(rows:{label:string;value:number|string;baseline?:number}[],name:string)=>downloadInsightsCsv(insightsCsv(rows,d.filters),`ghaf-insights-${name}.csv`);
 const chart=(title:string,rows:InsightsRow[],src:string,label:(key:string)=>string=(x)=>x,note?:string,baselineOnly=false)=>{
  const max=Math.max(1,...rows.flatMap(r=>[r.value,r.baseline??0]));
  return <section className={card} aria-label={title} key={title}>
   <div className="flex flex-wrap items-start justify-between gap-3"><h2 className="text-xl font-bold">{title}</h2><Button variant="outline" className="min-h-11 rounded-full" onClick={()=>exportRows(rows.map(r=>({label:label(r.key),value:baselineOnly?'':r.value,...(baselineOnly?{baseline:r.value}:r.baseline!==undefined?{baseline:r.baseline}:{})})),title)}><Download className="size-4 shrink-0"/>{s.csv}</Button></div>
   {note&&<p className="text-sm text-muted-foreground">{note}</p>}
   {!rows.length?<p className="text-sm text-muted-foreground">{s.empty}</p>:<div className="space-y-4">{rows.map(r=><div key={r.key} className="space-y-2"><p className="text-sm font-semibold">{label(r.key)}</p><div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3"><div className="h-3 overflow-hidden rounded-full bg-tint" aria-hidden="true"><div className="h-full rounded-full bg-primary" style={{width:`${r.value/max*100}%`}}/></div><span className="text-sm tabular-nums">{baselineOnly?s.baseline:s.now}: {number(r.value)}</span></div>{r.baseline!==undefined&&<div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3"><div className="h-3 overflow-hidden rounded-full bg-tint" aria-hidden="true"><div className="h-full rounded-full bg-gold" style={{width:`${r.baseline/max*100}%`}}/></div><span className="text-sm tabular-nums">{s.baseline}: {number(r.baseline)}</span></div>}</div>)}</div>}
   {source(src)}
  </section>;
 };
 const pad=(keys:string[],rows:InsightsRow[])=>keys.map(key=>rows.find(r=>r.key===key)??{key,value:0});
 return <div className="space-y-5" data-testid="staff-insights" aria-busy={isFetching}>
  <section className={card}><div className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-3xl font-extrabold">{s.title}</h1><p className="mt-1 text-sm text-muted-foreground">{s.sub}</p></div><Button variant="outline" className="min-h-11 rounded-full" onClick={()=>void refetch()} disabled={isFetching}><RefreshCw className="size-4 shrink-0"/>{s.refresh}</Button></div>
   <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
    <label className="space-y-1 text-sm">{s.from}<input aria-label={s.from} type="date" className={control} value={d.filters.from} max={d.filters.to} onChange={e=>update('insightsFrom',e.target.value)}/></label>
    <label className="space-y-1 text-sm">{s.to}<input aria-label={s.to} type="date" className={control} value={d.filters.to} min={d.filters.from} onChange={e=>update('insightsTo',e.target.value)}/></label>
    <label className="space-y-1 text-sm">{s.document}<select aria-label={s.document} className={control} value={d.filters.document} onChange={e=>update('insightsDoc',e.target.value)}><option value="">{s.all}</option>{d.documentCodes.map(code=><option key={code}>{code}</option>)}</select></label>
    <label className="space-y-1 text-sm">{s.type}<select aria-label={s.type} className={control} value={d.filters.type} onChange={e=>update('insightsType',e.target.value)}><option value="">{s.all}</option>{Object.entries(staff.types).map(([key,value])=><option key={key} value={key}>{value}</option>)}</select></label>
   </div><p className="text-[0.8125rem] text-muted-foreground">{s.fixed}</p>
  </section>
  <div className="grid gap-4 xl:grid-cols-3">
   <section className={card} aria-label={s.held}><h2 className="text-lg font-bold">{s.held}</h2><p className="text-sm">{s.baseline}: <strong data-testid="held-baseline">{ratio(d.baseline.held)}</strong></p><p className="text-sm">{s.now} · {s.blocked}: <strong data-testid="blocked-count">{number(d.now.blocked)}</strong></p><p className="text-sm text-success">{s.target}</p>{source('periodic_review: held_still_valid_and_current_at_review, on_ghaf_review_request_list; blocked_request_log')}</section>
   <section className={card} aria-label={s.asked}><h2 className="text-lg font-bold">{s.asked}</h2><p className="text-sm">{s.baseline}: <strong data-testid="asked-baseline">{ratio(d.baseline.asked)}</strong></p><p className="text-sm">{s.now}: <strong>{ratio(d.now.asked)}</strong></p>{source('document_requests, applications (onboarding); tickets, ticket_history: waiting_on_customer')}</section>
   <section className={card} aria-label={s.agreement}><h2 className="text-lg font-bold">{s.agreement}</h2><p className="text-sm">{s.baseline}: <strong data-testid="agreement-baseline">{ratio(d.baseline.agreement)}</strong></p><p className="text-sm">{s.now}: <strong>{ratio(d.now.agreement)}</strong></p>{source('document_register: check_result; document_check_log, tickets, ticket_history')}</section>
  </div>
  <div className="grid gap-4 xl:grid-cols-2">
   {chart(s.queue,d.statuses,'tickets: status, registered_at',key=>labels(staff.statuses,key),s.queueNote)}
   {chart(s.age,pad(['0–1','2–3','4–7','8+'],d.ages),'tickets: registered_at',key=>`${key} ${s.days}`,s.queueNote)}
   <section className={card} aria-label={s.oldest}><h2 className="text-xl font-bold">{s.oldest}</h2>{d.oldest?<Link className="inline-block min-h-11 font-semibold text-primary underline" to="/staff/tickets/$ticketId" params={{ticketId:d.oldest.code}}>{d.oldest.code} · {d.oldest.days} {s.days}</Link>:<p className="text-sm">{s.empty}</p>}{source('tickets: registered_at, status')}</section>
   <section className={card} aria-label={s.median}><h2 className="text-xl font-bold">{s.median}</h2><p className="text-2xl font-bold text-primary">{d.medianDays===null?s.notData:`${number(d.medianDays)} ${s.days}`}</p>{source('tickets: registered_at, decided_at; ticket_history: closed')}</section>
   {chart(s.reasons,pad(['type','readable','valid','matches','language','other'],d.reasons),'document_check_log: outcome, rule_failed',key=>labels(s.checks,key))}
   {chart(s.baselineReasons,d.baselineReasons,'document_requests: reason',key=>labels(s.baselineReasonLabels,key),undefined,true)}
   {chart(s.byDoc,d.documents,'document_requests: document_code; ticket_history: waiting_on_customer')}
   <section className={card} aria-label={s.returns}><h2 className="text-xl font-bold">{s.returns}</h2><p className="text-2xl font-bold text-primary">{ratio(d.now.returns)}</p>{source('ticket_history: second-person decisions; tickets: taken_by')}</section>
   {chart(s.extra,[...pad(['extra_proposal','extra_approved','extra_returned'],d.setup),{key:'blocked',value:d.now.blocked}],'document_setup_activity, blocked_request_log',key=>labels(s.setupLabels,key))}
   {chart(s.rules,pad(['rule_proposal','rule_approved','rule_returned'],d.setup),'document_setup_activity, document_setup_batches (live, not undone)',key=>labels(s.setupLabels,key))}
   {chart(s.modes,pad(['single','bulk'],d.modes),'document_setup_activity: mode, batch_id',key=>labels(s.modeLabels,key))}
   <section className={card} aria-label={s.shared}><h2 className="text-xl font-bold">{s.shared}</h2><p className="text-2xl font-bold text-primary">{number(d.sharedUploads)}</p><p className="text-sm">{s.sharedNote}</p>{d.legacySharedUploads>0&&<p className="text-sm text-muted-foreground">{s.legacy} {s.notData}</p>}{source('document_uploads: source_upload_id, uploaded_at')}</section>
  </div>
  <section className={card} aria-label={s.fair}><h2 className="text-xl font-bold">{s.fair}</h2><p className="text-sm text-muted-foreground">{s.fairNote}</p><div className="grid gap-4 xl:grid-cols-2">{['en','ar'].map(key=>{const r=d.languages.find(l=>l.key===key);return <div key={key} className="rounded-2xl border border-border p-4 space-y-2"><h3 className="font-bold">{key==='en'?s.english:s.arabic}</h3><p className="text-sm">{s.total}: {r?.total??0}</p><p className="text-sm">{s.fix}: {r?ratio({n:r.fix,d:r.total}):s.notData}</p><p className="text-sm">{s.person}: {r?ratio({n:r.person,d:r.total}):s.notData}</p></div>})}</div><Button variant="outline" className="min-h-11 rounded-full" onClick={()=>exportRows(['en','ar'].flatMap(key=>{const r=d.languages.find(l=>l.key===key);const language=key==='en'?s.english:s.arabic;return [{label:`${language} · ${s.total}`,value:r?.total??0},{label:`${language} · ${s.fix}`,value:r?ratio({n:r.fix,d:r.total}):s.notData},{label:`${language} · ${s.person}`,value:r?ratio({n:r.person,d:r.total}):s.notData}];}),'languages')}><Download className="size-4"/>{s.csv}</Button>{source('document_check_log: outcome, response_language')}</section>
 </div>;
}
