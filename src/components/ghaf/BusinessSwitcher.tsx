import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { useNavigate, Link } from '@tanstack/react-router';
import { useAppState } from './app-state';
import { getMyBusinesses, switchBusiness } from '@/lib/businesses.functions';
import { BUSINESS_STRINGS, businessTypeLabel } from '@/lib/businesses-i18n';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useRef } from 'react';
import { Check, ChevronsUpDown } from 'lucide-react';

export function useBusinesses() {
  const {viewer} = useAppState(); const fetch = useServerFn(getMyBusinesses);
  return useQuery({queryKey:['businesses',viewer?.accountId],queryFn:()=>fetch(),enabled:viewer?.role==='customer',refetchOnMount:'always'});
}
export function useOpenBusiness() {
  const navigate=useNavigate(); const fn=useServerFn(switchBusiness); const qc=useQueryClient();
  const pending=useRef<{customerId:string;eventKey:string}|null>(null);
  return useMutation({mutationFn:(customerId:string)=>{if(pending.current?.customerId!==customerId) pending.current={customerId,eventKey:crypto.randomUUID()};return fn({data:pending.current});},onSuccess:async data=>{
    await qc.cancelQueries({predicate:q=>['periodic_review','documents','my_messages','profile'].includes(String(q.queryKey[0]))});
    await navigate({to:'/review',search:{business:data.customerId}});
    pending.current=null;
  }});
}
/** Sidebar card: the open business on top, a short menu to switch or see them all. */
export function BusinessSwitcher() {
  const {lang,viewer,customerId}=useAppState(); const b=BUSINESS_STRINGS[lang];
  const {data=[]}=useBusinesses(); const open=useOpenBusiness();
  if(viewer?.role!=='customer') return null;
  const active=data.find(r=>r.customerId===customerId);
  const name=active?.nickname??customerId;
  const initials=(name.match(/[\p{L}\p{N}]+/gu)??[]).slice(0,2).map(w=>w[0]).join('').toUpperCase()||'·';
  return <div className="w-full">
    <DropdownMenu><DropdownMenuTrigger asChild>
      <button type="button" aria-label={`${b.business}: ${name}`} className="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-border bg-card p-2.5 text-start shadow-sm transition-colors hover:bg-tint" disabled={open.isPending}>
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary text-[0.8125rem] font-extrabold text-lime" aria-hidden="true">{initials}</span>
        <span className="min-w-0 flex-1 leading-tight"><span className="block truncate text-sm font-bold">{name}</span><span className="block text-[0.75rem] text-muted-foreground" dir="ltr">{customerId}</span></span>
        <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="start" className="w-[var(--radix-dropdown-menu-trigger-width)] min-w-64 max-w-[calc(100vw-2rem)] rounded-2xl p-1.5">
      {data.map(row=><DropdownMenuItem key={row.customerId} className="min-h-12 gap-3 rounded-xl whitespace-normal" onSelect={()=>{if(row.customerId!==customerId) open.mutate(row.customerId);}}>
        <span className="min-w-0 flex-1"><span className="block font-semibold">{row.nickname}</span><span className="text-xs text-muted-foreground">{businessTypeLabel(row.businessType,lang)} · {row.customerId}</span></span>
        {row.customerId===customerId&&<Check className="size-4 shrink-0 text-primary" aria-hidden="true"/>}
      </DropdownMenuItem>)}
      <DropdownMenuSeparator/><DropdownMenuItem asChild className="min-h-11 rounded-xl font-semibold"><Link to="/businesses">{b.all}</Link></DropdownMenuItem>
    </DropdownMenuContent></DropdownMenu>
    {open.isError&&<p role="alert" className="mt-1 text-sm text-destructive">{b.error}</p>}
  </div>;
}
