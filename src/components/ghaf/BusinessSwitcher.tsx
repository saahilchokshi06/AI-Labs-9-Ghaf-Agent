import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { useNavigate, Link } from '@tanstack/react-router';
import { useAppState } from './app-state';
import { getMyBusinesses, switchBusiness } from '@/lib/businesses.functions';
import { BUSINESS_STRINGS, businessTypeLabel } from '@/lib/businesses-i18n';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useRef } from 'react';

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
export function BusinessSwitcher() {
  const {lang,viewer,customerId}=useAppState(); const b=BUSINESS_STRINGS[lang];
  const {data=[]}=useBusinesses(); const open=useOpenBusiness();
  if(viewer?.role!=='customer') return null;
  const active=data.find(r=>r.customerId===customerId);
  return <div className="max-w-full">
    <DropdownMenu><DropdownMenuTrigger asChild><button type="button" className="min-h-11 max-w-full rounded-full border border-border bg-card px-4 py-2 text-start text-sm font-semibold" disabled={open.isPending}>{b.business}: {active?.nickname??customerId}</button></DropdownMenuTrigger>
    <DropdownMenuContent className="max-w-[calc(100vw-2rem)]">
      {data.map(row=><DropdownMenuItem key={row.customerId} className="min-h-11 whitespace-normal" onSelect={()=>{if(row.customerId!==customerId) open.mutate(row.customerId);}}><span>{row.nickname}<br/><span className="text-xs text-muted-foreground">{businessTypeLabel(row.businessType,lang)} · {row.customerId}</span></span></DropdownMenuItem>)}
      <DropdownMenuSeparator/><DropdownMenuItem asChild className="min-h-11"><Link to="/businesses">{b.all}</Link></DropdownMenuItem>
    </DropdownMenuContent></DropdownMenu>
    {open.isError&&<p role="alert" className="text-sm text-destructive">{b.error}</p>}
  </div>;
}