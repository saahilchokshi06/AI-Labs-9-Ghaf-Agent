import { ruleText } from '@/lib/rule-text';
import { StaffAskAI } from './StaffAskAI';
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { splitReview } from '@/lib/review';
import { listCustomersForStaff } from '@/lib/profile.functions';
import { StaffProfileCard } from './StaffProfileCard';
import { StaffCustomerDocuments } from './StaffCustomerDocuments';
import { canCloseReview, type StaffActor } from '@/lib/staff';
import { closeCustomerReview, getCustomerLookup } from '@/lib/staff.functions';
import { AskExtraDocument } from './DocumentSetupPanel';
import type { StaffStrings } from '@/lib/staff-i18n';
import { getRelatedBusinesses } from '@/lib/businesses.functions';
import { BUSINESS_STRINGS } from '@/lib/businesses-i18n';
import { useAppState } from './app-state';
import { Link } from '@tanstack/react-router';
import { StaffNotes } from './StaffNotes';
import { ReminderEmailPanel } from './ReminderEmailPanel';

export function StaffFindCustomer({
  actor,
  s,
  onOpenHistory,
  initialCustomer,
  onCustomer,
}: {
  actor: StaffActor;
  s: StaffStrings;
  onOpenHistory: (ticketCode: string) => void;
  initialCustomer?: string;
  /** Opens a customer at its own address, so Back returns to the one before. */
  onCustomer?: (id: string) => void;
}) {
  const [customerId, setCustomerId] = useState<string>(initialCustomer ?? 'CU-00436');
  useEffect(()=>{if(initialCustomer) setCustomerId(initialCustomer);},[initialCustomer]);
  const {lang}=useAppState();
  const relatedFn=useServerFn(getRelatedBusinesses);
  const {data:related=[]}=useQuery({queryKey:['related_businesses',customerId],queryFn:()=>relatedFn({data:{customerId}})});
  const listFn = useServerFn(listCustomersForStaff);
  const { data: customerIds = ['CU-00436'] } = useQuery({ queryKey: ['staff_customer_ids'], queryFn: () => listFn() });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const lookupFn = useServerFn(getCustomerLookup);
  const closeFn = useServerFn(closeCustomerReview);

  const { data, isPending, isError } = useQuery({
    queryKey: ['staff_customer', customerId],
    queryFn: () => lookupFn({ data: { customerId } }),
  });

  const closeMutation = useMutation({
    mutationFn: () => closeFn({ data: { actorId: actor.id, customerId } }),
    onSuccess: () => {
      setErrorMsg(null);
      void queryClient.invalidateQueries({ queryKey: ['staff_customer', customerId] });
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : s.flags.error),
  });

  const split = data ? splitReview(data.rows) : { held: [], toSend: [] };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-border bg-card p-5">
        <label className="flex flex-wrap items-center gap-3 text-sm font-medium">
          <span>{s.cols.customer}</span>
          <select
            aria-label={s.cols.customer}
            value={customerId}
            onChange={(e) => (onCustomer ?? setCustomerId)(e.target.value)}
            className="min-h-11 rounded-full border border-border bg-background px-4 py-2 text-sm font-semibold text-foreground"
          >
            {customerIds.map((id) => (
              <option key={id} value={id}>{id}</option>
            ))}
          </select>
        </label>

        {data && (
          <div className="flex flex-wrap items-center gap-3">
            <span className="rounded-full bg-tint px-3 py-1 text-xs font-semibold text-primary">
              {data.reviewStatus.status === 'closed' && data.reviewStatus.closed_by
                ? s.flags.reviewClosed(data.reviewStatus.closed_by)
                : s.flags.reviewOpen}
            </span>
            <AskExtraDocument customerId={customerId} actor={actor} />
            {canCloseReview(actor) && data.reviewStatus.status !== 'closed' && (
              <Button
                type="button"
                size="sm"
                disabled={closeMutation.isPending}
                onClick={() => closeMutation.mutate()}
                className="rounded-full"
              >
                {s.actions.closeReview}
              </Button>
            )}
          </div>
        )}
      </div>

      {related.length>0&&<div className="flex flex-wrap items-center gap-3 rounded-3xl border border-border bg-card p-4 text-sm"><span>{BUSINESS_STRINGS[lang].same}:</span>{related.map(id=><Link key={id} to="/staff" search={prev=>({...prev,customer:id})} className="min-h-11 content-center font-semibold text-primary underline" onClick={()=>setCustomerId(id)}>{id}</Link>)}</div>}
      <StaffProfileCard customerId={customerId} />
      <StaffCustomerDocuments customerId={customerId} />
      <StaffAskAI key={customerId} lang={lang} customerId={customerId} />

      {errorMsg && <p role="alert" className="text-sm text-destructive">{errorMsg}</p>}

      {isPending ? (
        <div className="grid gap-4 md:grid-cols-2" aria-busy="true" aria-label={s.flags.loading}>
          <Skeleton className="h-44 w-full rounded-3xl" />
          <Skeleton className="h-44 w-full rounded-3xl" />
        </div>
      ) : isError || !data ? (
        <div className="rounded-3xl border border-border bg-card p-8 text-center text-sm text-destructive">{s.flags.error}</div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-3xl border border-border bg-card p-5 space-y-2">
            <h3 className="text-base font-bold">{s.flags.sendDocs} ({split.toSend.length})</h3>
            <ul className="divide-y divide-border text-sm">
              {split.toSend.length === 0 ? (
                <li className="py-2 text-muted-foreground">{s.flags.none}</li>
              ) : split.toSend.map((r) => (
                <li key={r.document_code} className="py-2">
                  <span className="font-semibold">{r.document_code}</span> — {r.document_type}
                  {r.why_not_valid_or_current && <p className="text-xs text-muted-foreground">{ruleText(r.why_not_valid_or_current, lang)}</p>}
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-3xl border border-border bg-card p-5 space-y-2">
            <h3 className="text-base font-bold">{s.flags.heldDocs} ({split.held.length})</h3>
            <ul className="divide-y divide-border text-sm">
              {split.held.map((r) => (
                <li key={r.document_code} className="py-2">
                  <span className="font-semibold">{r.document_code}</span> — {r.document_type}
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-2">
            <ReminderEmailPanel key={customerId} customerId={customerId} lang={lang} />
          </div>

          <div className="md:col-span-2">
            <StaffNotes key={customerId} customerId={customerId} lang={lang} tickets={[...data.tickets].sort((a, b) => Number(a.status === 'closed') - Number(b.status === 'closed') || b.registered_at.localeCompare(a.registered_at)).map((tk) => ({ id: tk.id, code: tk.ticket_code }))} />
          </div>
          <div className="rounded-3xl border border-border bg-card p-5 space-y-2 md:col-span-2">
            <h3 className="text-base font-bold">{s.flags.customerTickets} ({data.tickets.length})</h3>
            {data.tickets.length === 0 ? (
              <p className="text-sm text-muted-foreground">{s.flags.noTickets}</p>
            ) : (
              <ul className="divide-y divide-border text-sm">
                {data.tickets.map((tk) => (
                  <li key={tk.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <div>
                      <span className="font-semibold">{tk.ticket_code}</span> · {s.types[tk.ticket_type]}
                      {tk.document_code ? ` · ${tk.document_code}` : ''} · {s.statuses[tk.status]}
                    </div>
                    <Button type="button" size="sm" variant="ghost" onClick={() => onOpenHistory(tk.ticket_code)} className="rounded-full text-xs">
                      {s.actions.viewHistory}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
}