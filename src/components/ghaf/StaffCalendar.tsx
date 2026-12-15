import { useMemo, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { addDays, CALL_TIMES, formatDay, formatSlot, isBookableSlot, isWorkingDay, mondayOf, slotAt, slotParts, uaeDay, weekdayOf } from '@/lib/callback-slots';
import { confirmCall, getCallCalendar, suggestCallTime, type StaffCall } from '@/lib/callbacks.functions';
import { DESK_STRINGS } from '@/lib/staff-desk-i18n';
import type { StaffActor } from '@/lib/staff';
import { cn } from '@/lib/utils';

const ROW = 28; // px per half hour

/** Calls that still need someone: waiting for an officer first, then new times waiting for the customer. */
function requestList(calls: StaffCall[]): StaffCall[] {
  const rank = (c: StaffCall) => (c.status === 'new' ? 0 : 1);
  return calls.filter((c) => c.status === 'new' || c.status === 'waiting_on_customer')
    .sort((a, b) => rank(a) - rank(b) || a.registered_at.localeCompare(b.registered_at));
}

/** The staff member's own free times, from the requested day on (or today), for "Suggest another time". Never the call's own time. */
function freeTimesFor(actorId: string, calls: StaffCall[], staff: number, from: string, now: Date, skip: string | null, limit = 6): string[] {
  const busy = new Set(calls.filter((c) => c.assigned_to === actorId).map((c) => c.callback_slot));
  const count = new Map<string, number>();
  for (const c of calls) if (c.callback_slot) count.set(c.callback_slot, (count.get(c.callback_slot) ?? 0) + 1);
  const out: string[] = [];
  for (let i = 0; i < 21 && out.length < limit; i++) {
    const day = addDays(from, i);
    if (!isWorkingDay(day)) continue;
    for (const time of CALL_TIMES) {
      const s = slotAt(day, time);
      if (s !== skip && isBookableSlot(s, now) && !busy.has(s) && (count.get(s) ?? 0) < Math.max(1, staff)) out.push(s);
      if (out.length >= limit) break;
    }
  }
  return out;
}

export function StaffCalendar({ actor, lang }: { actor: StaffActor; lang: 'en' | 'ar' }) {
  const k = DESK_STRINGS[lang].cal;
  const qc = useQueryClient();
  const fetchCal = useServerFn(getCallCalendar);
  const confirmFn = useServerFn(confirmCall);
  const suggestFn = useServerFn(suggestCallTime);
  const { data, isPending, isError } = useQuery({ queryKey: ['call_calendar'], queryFn: () => fetchCal(), refetchOnWindowFocus: true });
  const now = useMemo(() => new Date(), []);
  const today = uaeDay(now);
  const thisMonday = weekdayOf(today) === 6 || weekdayOf(today) === 0 ? addDays(mondayOf(today), 7) : mondayOf(today);
  const [monday, setMonday] = useState(thisMonday);
  const [view, setView] = useState<'mine' | 'team'>('team');
  const [picking, setPicking] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const refresh = () => { void qc.invalidateQueries({ queryKey: ['call_calendar'] }); void qc.invalidateQueries({ queryKey: ['staff_data'] }); };
  const confirm = useMutation({
    mutationFn: (c: StaffCall) => confirmFn({ data: { ticketId: c.id } }),
    onSuccess: (_r, c) => { setError(''); setNotice(k.confirmedOk(c.ticket_code)); refresh(); },
    onError: (e) => { setNotice(''); setError(e instanceof Error ? e.message : String(e)); refresh(); },
  });
  const suggest = useMutation({
    mutationFn: (v: { call: StaffCall; slot: string }) => suggestFn({ data: { ticketId: v.call.id, slot: v.slot } }),
    onSuccess: (_r, v) => { setError(''); setPicking(null); setNotice(k.suggestedOk(v.call.ticket_code, formatSlot(v.slot, lang))); refresh(); },
    onError: (e) => { setNotice(''); setError(e instanceof Error ? e.message : String(e)); refresh(); },
  });

  if (isPending) return <div className="grid gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]"><Skeleton className="h-96 rounded-3xl" /><Skeleton className="h-96 rounded-3xl" /></div>;
  if (isError || !data) return <p className="text-destructive">{k.loadError}</p>;

  const calls = data.calls;
  const requests = requestList(calls);
  const days = [0, 1, 2, 3, 4].map((i) => addDays(monday, i));
  const busy = actor && (confirm.isPending || suggest.isPending);
  const seg = (on: boolean) => cn('min-h-9 rounded-full px-4 text-[0.8125rem] font-bold', on ? 'bg-primary text-primary-foreground' : 'text-muted-foreground');

  return (
    <div className="space-y-3" data-testid="calendar-tab">
      <div aria-live="polite">
        {notice && <p role="status" className="rounded-2xl bg-success/10 px-4 py-2.5 text-sm font-semibold text-success">{notice}</p>}
        {error && <p role="alert" className="rounded-2xl bg-destructive/10 px-4 py-2.5 text-sm text-destructive">{error}</p>}
      </div>
      <div className="flex flex-wrap gap-5">
        <section aria-labelledby="cal-req" className="min-w-0 flex-[1_1_20rem] space-y-2.5 lg:max-w-[24rem]">
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="cal-req" className="text-lg font-extrabold">{k.requests}</h2>
            <span className="text-[0.75rem] text-muted-foreground">{k.requestsSub}</span>
          </div>
          {requests.length === 0 && <p className="rounded-2xl border border-dashed border-border p-4 text-sm text-muted-foreground">{k.none}</p>}
          {requests.map((c) => {
            const waiting = c.status === 'new';
            const when = slotParts(c.callback_slot) ? formatSlot(c.callback_slot, lang) : `${c.callback_slot ?? ''} · ${k.oldSlot}`;
            const from = slotParts(c.callback_slot)?.day ?? today;
            const options = picking === c.id ? freeTimesFor(actor.id, calls, data.staff, from < today ? today : from, now, c.callback_slot ?? null) : [];
            return (
              <article key={c.id} className="space-y-2 rounded-2xl border border-border bg-card p-3.5" data-testid={`call-request-${c.ticket_code}`}>
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-bold">{c.business}</p>
                    <p className="text-[0.75rem] text-muted-foreground">{c.customer_id} · <Link to="/staff/tickets/$ticketId" params={{ ticketId: c.ticket_code }} className="font-semibold text-primary underline-offset-2 hover:underline">{c.ticket_code}</Link></p>
                  </div>
                  <span className={cn('rounded-full px-2.5 py-0.5 text-[0.6875rem] font-bold', waiting ? 'bg-warning/25 text-warning-foreground dark:text-warning' : 'bg-tint text-primary')}>
                    {waiting ? k.waiting : k.suggested}
                  </span>
                </div>
                <p className="text-sm font-semibold">{when} · {c.callback_language === 'ar' ? 'العربية' : 'English'}</p>
                {c.question && <p className="text-[0.8125rem]"><span className="text-muted-foreground">{k.question}: </span>“{c.question}”</p>}
                {c.progress_snapshot && <p className="text-[0.75rem] text-muted-foreground">{k.progress}: {c.progress_snapshot}</p>}
                {waiting && picking !== c.id && (
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" disabled={busy} onClick={() => confirm.mutate(c)} className="min-h-10 flex-1 rounded-full font-semibold">{k.confirm}</Button>
                    <Button type="button" variant="outline" disabled={busy} onClick={() => { setPicking(c.id); setNotice(''); setError(''); }} className="min-h-10 flex-1 rounded-full">{k.suggest}</Button>
                  </div>
                )}
                {picking === c.id && (
                  <div className="space-y-1.5">
                    <p className="text-[0.75rem] font-bold">{k.freeTimes}</p>
                    {options.length === 0 && <p className="text-[0.75rem] text-muted-foreground">{k.noFree}</p>}
                    <div className="flex flex-wrap gap-1.5">
                      {options.map((s) => (
                        <button key={s} type="button" disabled={busy} onClick={() => suggest.mutate({ call: c, slot: s })}
                          className="min-h-9 rounded-lg border border-border bg-background px-2.5 text-[0.8125rem] font-semibold hover:bg-tint">{formatSlot(s, lang)}</button>
                      ))}
                      <button type="button" onClick={() => setPicking(null)} className="min-h-9 rounded-lg px-2.5 text-[0.8125rem] text-muted-foreground underline">{k.cancelSuggest}</button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </section>

        <section aria-label={k.week(formatDay(days[0]!, lang), formatDay(days[4]!, lang))} className="min-w-0 flex-[999_1_36rem] space-y-2.5 rounded-3xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="ghost" size="icon" onClick={() => setMonday(addDays(monday, -7))} aria-label={k.prevWeek} className="min-h-10 min-w-10 rounded-full border border-border"><ChevronLeft className="h-4 w-4 rtl:-scale-x-100" /></Button>
            <p className="font-extrabold">{k.week(formatDay(days[0]!, lang), formatDay(days[4]!, lang))}</p>
            <Button type="button" variant="ghost" size="icon" onClick={() => setMonday(addDays(monday, 7))} aria-label={k.nextWeek} className="min-h-10 min-w-10 rounded-full border border-border"><ChevronRight className="h-4 w-4 rtl:-scale-x-100" /></Button>
            {monday !== thisMonday && <button type="button" onClick={() => setMonday(thisMonday)} className="min-h-10 px-2 text-[0.8125rem] font-semibold text-primary underline">{k.thisWeek}</button>}
            <span className="flex-1" />
            <div role="group" aria-label={k.team} className="flex rounded-full bg-muted p-1">
              <button type="button" aria-pressed={view === 'mine'} onClick={() => setView('mine')} className={seg(view === 'mine')}>{k.mine}</button>
              <button type="button" aria-pressed={view === 'team'} onClick={() => setView('team')} className={seg(view === 'team')}>{k.team}</button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.75rem] text-muted-foreground">
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-primary" />{k.legendConfirmed}</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded border-2 border-dashed border-warning bg-warning/20" />{k.legendWaiting}</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded border-2 border-dashed border-primary bg-tint" />{k.legendNewTime}</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-muted-foreground/25" />{k.legendOther}</span>
            <span className="ms-auto">{k.uae}</span>
          </div>
          <div className="overflow-x-auto">
            <div className="flex min-w-[36rem]">
              <div className="w-12 shrink-0 pt-[26px]" aria-hidden="true" dir="ltr">
                {CALL_TIMES.filter((_, i) => i % 2 === 0).map((h) => <div key={h} style={{ height: ROW * 2 }} className="pe-2 text-end text-[0.6875rem] leading-3 text-muted-foreground">{h}</div>)}
              </div>
              <div className="grid flex-1 grid-cols-5 gap-1.5">
                {days.map((d) => {
                  const dayCalls = calls.filter((c) => slotParts(c.callback_slot)?.day === d)
                    .filter((c) => view === 'team' || c.assigned_to === actor.id || c.status === 'new');
                  const bySlot = new Map<string, StaffCall[]>();
                  for (const c of dayCalls) bySlot.set(c.callback_slot!, [...(bySlot.get(c.callback_slot!) ?? []), c]);
                  return (
                    <div key={d} className="min-w-0">
                      <p className={cn('flex h-8 items-center justify-center truncate text-[0.8125rem] font-bold', d === today && 'text-primary underline')}>{formatDay(d, lang)}</p>
                      <div className="relative rounded-lg border border-border/70" style={{ height: ROW * CALL_TIMES.length, backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent ${ROW * 2 - 1}px, var(--border) ${ROW * 2 - 1}px, var(--border) ${ROW * 2}px)` }}>
                        {[...bySlot].flatMap(([slot, group]) => group.map((c, gi) => {
                          const idx = CALL_TIMES.indexOf(slotParts(slot)!.time);
                          const own = c.assigned_to === actor.id;
                          const tone = c.status === 'new' ? 'border-2 border-dashed border-warning bg-warning/20 text-foreground'
                            : c.status === 'waiting_on_customer' ? 'border-2 border-dashed border-primary bg-tint text-foreground'
                            : own ? 'bg-primary text-primary-foreground' : 'bg-muted-foreground/20 text-foreground';
                          return (
                            <Link key={c.id} to="/staff/tickets/$ticketId" params={{ ticketId: c.ticket_code }} title={`${slotParts(slot)!.time} ${c.business} · ${c.assigned_to ?? k.waiting}`}
                              className={cn('absolute overflow-hidden rounded-md px-1.5 text-[0.6875rem] leading-[13px] hover:brightness-95', tone)}
                              style={{ top: idx * ROW + 1, height: ROW - 2, insetInlineStart: `calc(${(100 / group.length) * gi}% + 2px)`, width: `calc(${100 / group.length}% - 4px)` }}>
                              <span className="block truncate font-bold"><bdi>{slotParts(slot)!.time}</bdi> {c.business}</span>
                              <span className="block truncate">{c.status === 'new' ? k.waiting : (c.assigned_to ?? '')}</span>
                            </Link>
                          );
                        }))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

/** Calls waiting for a staff member, for the tab's counter. */
export function waitingCallCount(tickets: { ticket_type: string; status: string }[]): number {
  return tickets.filter((t) => t.ticket_type === 'callback' && t.status === 'new').length;
}
