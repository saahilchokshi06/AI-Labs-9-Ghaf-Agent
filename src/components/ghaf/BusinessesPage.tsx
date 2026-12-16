import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Pencil } from 'lucide-react';
import { TopBar } from './TopBar';
import { BackBar } from './BackBar';
import { PublicNabat } from './PublicChat';
import { useAppState } from './app-state';
import { useBusinesses, useOpenBusiness } from './BusinessSwitcher';
import { renameBusiness } from '@/lib/businesses.functions';
import { BUSINESS_STRINGS, businessTypeLabel } from '@/lib/businesses-i18n';
import type { BusinessCard } from '@/lib/businesses';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';

export function BusinessesPage() {
  const {lang}=useAppState(); const b=BUSINESS_STRINGS[lang]; const query=useBusinesses();
  return <div className="min-h-screen bg-background text-foreground"><TopBar/><main className="mx-auto max-w-5xl space-y-6 px-4 py-8 md:px-6">
    <BackBar spaced={false} trail={[b.heading]}/>
    <h1 className="text-3xl font-bold">{b.heading}</h1>
    {query.isPending?<div aria-label={b.loading} aria-busy="true"><Skeleton className="h-44 rounded-3xl"/></div>:query.isError?<p role="alert">{b.error}</p>:<div className="grid gap-4 md:grid-cols-2">{query.data?.map(row=><BusinessTile key={row.customerId} row={row}/>)}</div>}
    {query.data?.length===0&&<p>{b.empty}</p>}
  </main><PublicNabat/></div>;
}
function BusinessTile({row}:{row:BusinessCard}) {
  const {lang,viewer}=useAppState(); const b=BUSINESS_STRINGS[lang]; const open=useOpenBusiness();
  const [editing,setEditing]=useState(false); const [name,setName]=useState(row.nickname);
  const fn=useServerFn(renameBusiness); const qc=useQueryClient();
  const pending=useRef<{nickname:string;eventKey:string}|null>(null);
  const save=useMutation({mutationFn:()=>{if(pending.current?.nickname!==name) pending.current={nickname:name,eventKey:crypto.randomUUID()};return fn({data:{customerId:row.customerId,...pending.current}});},onSuccess:async()=>{await qc.invalidateQueries({queryKey:['businesses',viewer?.accountId]});setEditing(false);pending.current=null;}});
  return <article className="space-y-4 rounded-3xl border border-border bg-card p-5" aria-label={row.customerId}>
    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2"><h2 className="text-xl font-bold">{row.nickname}</h2><Button variant="ghost" aria-label={`${b.rename} ${row.customerId}`} onClick={()=>{setName(row.nickname);setEditing(true);}} className="min-h-11"><Pencil className="size-4"/></Button></div>
    <p className="text-sm">{businessTypeLabel(row.businessType,lang)||b.type} · <span dir="ltr">{row.customerId}</span></p>
    <span className="inline-flex rounded-full bg-tint px-3 py-1 text-sm font-semibold text-primary">{b.status[row.status]}</span>
    {row.toSend!==null&&<p className="font-semibold">{b.toSend(row.toSend)}</p>}
    {editing&&<form className="space-y-3" onSubmit={e=>{e.preventDefault();save.mutate();}}><label className="block text-sm">{b.nickname}<Input value={name} onChange={e=>setName(e.target.value)} maxLength={80} required className="mt-2 min-h-11"/></label><div className="flex flex-wrap gap-2"><Button type="submit" disabled={save.isPending||!name.trim()}>{b.save}</Button><Button type="button" variant="outline" onClick={()=>setEditing(false)}>{b.cancel}</Button></div></form>}
    <Button className="min-h-11 rounded-full bg-gold text-gold-foreground hover:bg-gold/90" disabled={open.isPending} onClick={()=>open.mutate(row.customerId)}>{b.open}</Button>
    {(save.isError||open.isError)&&<p role="alert" className="text-sm text-destructive">{b.error}</p>}
  </article>;
}