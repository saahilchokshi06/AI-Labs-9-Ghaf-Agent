import { useEffect, useMemo, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { addDays, addMonths, CALL_TIMES, formatDay, formatSlot, freeTimesFor, holidayName, mondayOf, MONTH_NAMES, monthWeeks, shiftWeekday, SHORT_DAYS, slotParts, uaeDay, weekdayOf } from '@/lib/callback-slots';
import { confirmCall, getCallCalendar, suggestCallTime, type StaffCall } from '@/lib/callbacks.functions';
import { DESK_STRINGS } from '@/lib/staff-desk-i18n';
import type { StaffActor } from '@/lib/staff';
import { cn } from '@/lib/utils';

type View = 'month' | 'week' | 'day';
type CalStrings = (typeof DESK_STRINGS)['en']['cal'];
const VIEWS: View[] = ['month', 'week', 'day'];
/** Height of half an hour, in px. The day view has more room. */
const ROW = { week: 28, day: 40 };
/** A month cell shows this many calls, then "+2 more". */
const MONTH_CHIPS = 3;

/** Calls that still need someone: waiting for an officer first, then new times waiting for the customer. */
function requestList(calls: StaffCall[]): StaffCall[] {
  const rank = (c: StaffCall) => (c.status === 'new' ? 0 : 1);
  return calls.filter((c) => c.status === 'new' || c.status === 'waiting_on_customer')
    .sort((a, b) => rank(a) - rank(b) || a.registered_at.localeCompare(b.registered_at));
}

function callTone(c: StaffCall, actorId: string): string {
  if (c.status === 'new') return 'border-2 border-dashed border-warning bg-warning/20 text-foreground';
  if (c.status === 'waiting_on_customer') return 'border-2 border-dashed border-primary bg-tint text-foreground';
  return c.assigned_to === actorId ? 'bg-primary text-primary-foreground' : 'bg-muted-foreground/20 text-foreground';
}
const stateText = (c: StaffCall, k: CalStrings) => (c.status === 'new' ? k.waiting : c.status === 'waiting_on_customer' ? k.suggested : k.confirmed);

function StateBadge({ c, k }: { c: StaffCall; k: CalStrings }) {
  return <span className={cn('shrink-0 rounded-full px-2.5 py-0.5 text-[0.6875rem] font-bold', c.status === 'new' ? 'bg-warning/25 text-warning-foreground dark:text-warning' : 'bg-tint text-primary')}>{stateText(c, k)}</span>;
}

/** Confirm, or pick another of your own free times. Used in the request list and in the side panel. */
function CallActions({ c, k, lang, picking, options, busy, onConfirm, onPick, onSuggest }: {
  c: StaffCall; k: CalStrings; lang: 'en' | 'ar'; picking: boolean; options: string[]; busy: boolean;
  onConfirm: () => void; onPick: (open: boolean) => void; onSuggest: (slot: string) => void;
}) {
  if (c.status !== 'new') return null;
  if (!picking) return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" disabled={busy} onClick={onConfirm} className="min-h-10 flex-1 rounded-full font-semibold">{k.confirm}</Button>
      <Button type="button" variant="outline" disabled={busy} onClick={() => onPick(true)} className="min-h-10 flex-1 rounded-full">{k.suggest}</Button>
    </div>
  );
  return (
    <div className="space-y-1.5">
      <p className="text-[0.75rem] font-bold">{k.freeTimes}</p>
      {options.length === 0 && <p className="text-[0.75rem] text-muted-foreground">{k.noFree}</p>}
      <div className="flex flex-wrap gap-1.5">
        {options.map((s) => (
          <button key={s} type="button" disabled={busy} onClick={() => onSuggest(s)}
            className="min-h-9 rounded-lg border border-border bg-background px-2.5 text-[0.8125rem] font-semibold hover:bg-tint">{formatSlot(s, lang)}</button>
        ))}
        <button type="button" onClick={() => onPick(false)} className="min-h-9 rounded-lg px-2.5 text-[0.8125rem] text-muted-foreground underline">{k.cancelSuggest}</button>
      </div>
    </div>
  );
}

/** One column per day, 09:00 to 17:00. Calls at the same time sit side by side. */
function TimeGrid({ days, row, callsOn, actorId, today, k, lang, onOpen }: {
  days: string[]; row: number; callsOn: (day: string) => StaffCall[]; actorId: string; today: string; k: CalStrings; lang: 'en' | 'ar'; onOpen: (c: StaffCall) => void;
}) {
  return (
    <div className="overflow-x-auto">
      <div className={cn('flex', days.length > 1 && 'min-w-[36rem]')}>
        <div className="w-12 shrink-0 pt-[26px]" aria-hidden="true" dir="ltr">
          {CALL_TIMES.filter((_, i) => i % 2 === 0).map((h) => <div key={h} style={{ height: row * 2 }} className="pe-2 text-end text-[0.6875rem] leading-3 text-muted-foreground">{h}</div>)}
        </div>
        <div className="grid flex-1 gap-1.5" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
          {days.map((d) => {
            const bySlot = new Map<string, StaffCall[]>();
            for (const c of callsOn(d)) bySlot.set(c.callback_slot!, [...(bySlot.get(c.callback_slot!) ?? []), c]);
            const holiday = holidayName(d, lang);
            return (
              <div key={d} className="min-w-0">
                <p className={cn('flex h-8 items-center justify-center truncate text-[0.8125rem] font-bold', d === today && 'text-primary underline')}>{formatDay(d, lang)}</p>
                <div className="relative rounded-lg border border-border/70" style={{ height: row * CALL_TIMES.length, ...(holiday ? { backgroundColor: 'var(--muted)' } : {}), backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent ${row * 2 - 1}px, var(--border) ${row * 2 - 1}px, var(--border) ${row * 2}px)` }}>
                  {holiday && <p className="px-1 pt-2 text-center text-[0.75rem] font-semibold text-muted-foreground">{holiday}</p>}
                  {[...bySlot].flatMap(([slot, group]) => group.map((c, gi) => {
                    const time = slotParts(slot)!.time;
                    return (
                      <button key={c.id} type="button" onClick={() => onOpen(c)} title={`${time} ${c.business} · ${c.assigned_to ?? k.waiting}`} data-testid={`call-${c.ticket_code}`}
                        className={cn('absolute overflow-hidden rounded-md px-1.5 text-start text-[0.6875rem] leading-[13px] hover:brightness-95', callTone(c, actorId))}
                        style={{ top: CALL_TIMES.indexOf(time) * row + 1, height: row - 2, insetInlineStart: `calc(${(100 / group.length) * gi}% + 2px)`, width: `calc(${100 / group.length}% - 4px)` }}>
                        <span className="block truncate font-bold"><bdi>{time}</bdi> {c.business}</span>
                        <span className="block truncate">{c.status === 'new' ? k.waiting : (c.assigned_to ?? '')}</span>
                      </button>
                    );
                  }))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** Monday to Sunday. A phone has no room for names, so it shows how many calls; a tap opens the day. */
function MonthGrid({ date, callsOn, actorId, today, k, lang, onOpen, onDay }: {
  date: string; callsOn: (day: string) => StaffCall[]; actorId: string; today: string; k: CalStrings; lang: 'en' | 'ar'; onOpen: (c: StaffCall) => void; onDay: (day: string) => void;
}) {
  return (
    <div data-testid="month-grid">
      <div className="grid grid-cols-7 gap-1 pb-1 text-center text-[0.6875rem] font-bold text-muted-foreground">
        {[1, 2, 3, 4, 5, 6, 0].map((w) => <span key={w} className="truncate">{SHORT_DAYS[lang][w]}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {monthWeeks(date).flat().map((d) => {
          const list = callsOn(d).sort((a, b) => a.callback_slot!.localeCompare(b.callback_slot!));
          const holiday = holidayName(d, lang);
          const closed = weekdayOf(d) === 0 || weekdayOf(d) === 6;
          const outside = d.slice(0, 7) !== date.slice(0, 7);
          const shown = list.length > MONTH_CHIPS ? list.slice(0, MONTH_CHIPS - 1) : list;
          const number = <span className={cn('grid size-7 place-items-center rounded-full text-[0.8125rem] font-bold', d === today && 'bg-primary text-primary-foreground')}>{Number(d.slice(8))}</span>;
          return (
            <div key={d} className={cn('relative min-h-16 min-w-0 rounded-lg border border-border/70 p-1 sm:min-h-28', (closed || holiday) && 'bg-muted/60', outside && 'opacity-50')}>
              {closed ? number : (
                <button type="button" onClick={() => onDay(d)} aria-label={k.openDay(formatDay(d, lang), list.length)} className="after:absolute after:inset-0 hover:text-primary sm:after:hidden">{number}</button>
              )}
              {holiday && <p className="hidden truncate text-[0.6875rem] text-muted-foreground sm:block">{holiday}</p>}
              {list.length > 0 && <span aria-hidden="true" className={cn('mx-auto mt-0.5 block w-fit rounded-full px-2 text-[0.6875rem] font-bold sm:hidden', list.some((c) => c.status === 'new') ? 'bg-warning/30' : 'bg-tint text-primary')}>{list.length}</span>}
              <div className="mt-0.5 hidden space-y-0.5 sm:block">
                {shown.map((c) => (
                  <button key={c.id} type="button" onClick={() => onOpen(c)} title={`${c.business} · ${stateText(c, k)}`} className={cn('block w-full truncate rounded px-1 text-start text-[0.6875rem] leading-[18px] hover:brightness-95', callTone(c, actorId))}>
                    <bdi className="font-bold">{slotParts(c.callback_slot)!.time}</bdi> {c.business}
                  </button>
                ))}
                {shown.length < list.length && <button type="button" onClick={() => onDay(d)} className="px-1 text-[0.6875rem] font-semibold text-primary underline">{k.more(list.length - shown.length)}</button>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function StaffCalendar({ actor, lang }: { actor: StaffActor; lang: 'en' | 'ar' }) {
  const k: CalStrings = DESK_STRINGS[lang].cal;
  const qc = useQueryClient();
  const fetchCal = useServerFn(getCallCalendar);
  const confirmFn = useServerFn(confirmCall);
  const suggestFn = useServerFn(suggestCallTime);
  const { data, isPending, isError } = useQuery({ queryKey: ['call_calendar'], queryFn: () => fetchCal(), refetchOnWindowFocus: true });
  const now = useMemo(() => new Date(), []);
  const today = uaeDay(now);
  // There are no calls at the weekend, so week and day start on the next Monday then.
  const start = weekdayOf(today) === 6 || weekdayOf(today) === 0 ? addDays(mondayOf(today), 7) : today;
  const [view, setView] = useState<View>('week');
  const [date, setDate] = useState(start);
  const [who, setWho] = useState<'mine' | 'team'>('team');
  const [openId, setOpenId] = useState<string | null>(null);
  const [picking, setPicking] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  // Five columns do not fit on a phone: start with one day there.
  useEffect(() => { if (window.matchMedia?.('(max-width: 639px)').matches) setView('day'); }, []);

  const refresh = () => { void qc.invalidateQueries({ queryKey: ['call_calendar'] }); void qc.invalidateQueries({ queryKey: ['staff_data'] }); };
  const failed = (e: unknown) => { setNotice(''); setError(e instanceof Error ? e.message : String(e)); refresh(); };
  const confirm = useMutation({
    mutationFn: (c: StaffCall) => confirmFn({ data: { ticketId: c.id } }),
    onSuccess: (_r, c) => { setError(''); setNotice(k.confirmedOk(c.ticket_code)); refresh(); },
    onError: failed,
  });
  const suggest = useMutation({
    mutationFn: (v: { call: StaffCall; slot: string }) => suggestFn({ data: { ticketId: v.call.id, slot: v.slot } }),
    onSuccess: (_r, v) => { setError(''); setPicking(null); setNotice(k.suggestedOk(v.call.ticket_code, formatSlot(v.slot, lang))); refresh(); },
    onError: failed,
  });

  if (isPending) return <div className="grid gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]"><Skeleton className="h-96 rounded-3xl" /><Skeleton className="h-96 rounded-3xl" /></div>;
  if (isError || !data) return <p className="text-destructive">{k.loadError}</p>;

  const calls = data.calls;
  const requests = requestList(calls);
  const busy = confirm.isPending || suggest.isPending;
  const opened = openId ? calls.find((c) => c.id === openId) : undefined;
  const callsOn = (day: string) => calls.filter((c) => slotParts(c.callback_slot)?.day === day && (who === 'team' || c.assigned_to === actor.id || c.status === 'new'));
  const weekDays = [0, 1, 2, 3, 4].map((i) => addDays(mondayOf(date), i));
  const move = (dir: 1 | -1) => setDate(view === 'month' ? addMonths(date, dir) : view === 'week' ? addDays(date, 7 * dir) : shiftWeekday(date, dir));
  const pickView = (v: View) => {
    if (v === 'day' && (weekdayOf(date) === 0 || weekdayOf(date) === 6)) setDate(shiftWeekday(date, 1));
    setView(v);
  };
  const isNow = view === 'month' ? date.slice(0, 7) === today.slice(0, 7) : view === 'week' ? mondayOf(date) === mondayOf(start) : date === start;
  const title = view === 'month' ? `${MONTH_NAMES[lang][Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`
    : view === 'week' ? k.week(formatDay(weekDays[0]!, lang), formatDay(weekDays[4]!, lang)) : `${formatDay(date, lang)} ${date.slice(0, 4)}`;
  const whenText = (c: StaffCall) => (slotParts(c.callback_slot) ? formatSlot(c.callback_slot, lang) : `${c.callback_slot ?? ''} · ${k.oldSlot}`);
  const langText = (c: StaffCall) => (c.callback_language === 'ar' ? 'العربية' : 'English');
  const openCall = (c: StaffCall) => { setNotice(''); setError(''); setPicking(null); setOpenId(c.id); };
  const actions = (c: StaffCall) => {
    const from = slotParts(c.callback_slot)?.day ?? today;
    return (
      <CallActions c={c} k={k} lang={lang} busy={busy} picking={picking === c.id}
        options={picking === c.id ? freeTimesFor(actor.id, calls, data.staff, from < today ? today : from, now, c.callback_slot ?? null) : []}
        onConfirm={() => confirm.mutate(c)} onPick={(open) => { setPicking(open ? c.id : null); setNotice(''); setError(''); }} onSuggest={(slot) => suggest.mutate({ call: c, slot })} />
    );
  };
  const messages = (
    <div aria-live="polite">
      {notice && <p role="status" className="rounded-2xl bg-success/10 px-4 py-2.5 text-sm font-semibold text-success">{notice}</p>}
      {error && <p role="alert" className="rounded-2xl bg-destructive/10 px-4 py-2.5 text-sm text-destructive">{error}</p>}
    </div>
  );
  const seg = (on: boolean) => cn('min-h-9 whitespace-nowrap rounded-full px-3.5 text-[0.8125rem] font-bold', on ? 'bg-primary text-primary-foreground' : 'text-muted-foreground');
  const arrow = 'min-h-10 min-w-10 rounded-full border border-border';

  return (
    <div className="space-y-3" data-testid="calendar-tab">
      {!opened && messages}
      <div className="flex flex-wrap gap-5">
        <section aria-labelledby="cal-req" className="min-w-0 flex-[1_1_20rem] space-y-2.5 lg:max-w-[24rem]">
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="cal-req" className="text-lg font-extrabold">{k.requests}</h2>
            <span className="text-[0.75rem] text-muted-foreground">{k.requestsSub}</span>
          </div>
          {requests.length === 0 && <p className="rounded-2xl border border-dashed border-border p-4 text-sm text-muted-foreground">{k.none}</p>}
          {requests.map((c) => (
            <article key={c.id} className="space-y-2 rounded-2xl border border-border bg-card p-3.5" data-testid={`call-request-${c.ticket_code}`}>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                <div className="min-w-0">
                  <p className="truncate font-bold">{c.business}</p>
                  <p className="text-[0.75rem] text-muted-foreground">{c.customer_id} · <Link to="/staff/tickets/$ticketId" params={{ ticketId: c.ticket_code }} className="font-semibold text-primary underline-offset-2 hover:underline">{c.ticket_code}</Link></p>
                </div>
                <StateBadge c={c} k={k} />
              </div>
              <p className="text-sm font-semibold">{whenText(c)} · {langText(c)}</p>
              {c.question && <p className="text-[0.8125rem]"><span className="text-muted-foreground">{k.question}: </span>“{c.question}”</p>}
              {c.progress_snapshot && <p className="text-[0.75rem] text-muted-foreground">{k.progress}: <bdi>{c.progress_snapshot}</bdi></p>}
              {actions(c)}
            </article>
          ))}
        </section>

        <section aria-label={title} className="min-w-0 flex-[999_1_36rem] space-y-2.5 rounded-3xl border border-border bg-card p-3 sm:p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="ghost" size="icon" onClick={() => move(-1)} aria-label={k.prev[view]} className={arrow}><ChevronLeft className="h-4 w-4 rtl:-scale-x-100" /></Button>
            <Button type="button" variant="ghost" size="icon" onClick={() => move(1)} aria-label={k.next[view]} className={arrow}><ChevronRight className="h-4 w-4 rtl:-scale-x-100" /></Button>
            <Button type="button" variant="outline" disabled={isNow} onClick={() => setDate(view === 'month' ? today : start)} className="min-h-10 rounded-full">{k.today}</Button>
            <p className="font-extrabold" aria-live="polite" data-testid="calendar-title">{title}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div role="group" aria-label={k.viewLabel} className="flex rounded-full bg-muted p-1">
              {VIEWS.map((v) => <button key={v} type="button" aria-pressed={view === v} onClick={() => pickView(v)} className={seg(view === v)}>{k.views[v]}</button>)}
            </div>
            <div role="group" aria-label={k.team} className="flex rounded-full bg-muted p-1 sm:ms-auto">
              <button type="button" aria-pressed={who === 'mine'} onClick={() => setWho('mine')} className={seg(who === 'mine')}>{k.mine}</button>
              <button type="button" aria-pressed={who === 'team'} onClick={() => setWho('team')} className={seg(who === 'team')}>{k.team}</button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.75rem] text-muted-foreground">
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-primary" />{k.legendConfirmed}</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded border-2 border-dashed border-warning bg-warning/20" />{k.legendWaiting}</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded border-2 border-dashed border-primary bg-tint" />{k.legendNewTime}</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-muted-foreground/25" />{k.legendOther}</span>
            <span className="ms-auto">{k.uae}</span>
          </div>
          {view === 'month'
            ? <MonthGrid date={date} callsOn={callsOn} actorId={actor.id} today={today} k={k} lang={lang} onOpen={openCall} onDay={(d) => { setDate(d); setView('day'); }} />
            : <TimeGrid days={view === 'week' ? weekDays : [date]} row={ROW[view]} callsOn={callsOn} actorId={actor.id} today={today} k={k} lang={lang} onOpen={openCall} />}
          {view === 'day' && callsOn(date).length === 0 && <p className="text-sm text-muted-foreground">{k.noCalls}</p>}
        </section>
      </div>

      <Sheet open={!!opened} onOpenChange={(open) => { if (!open) { setOpenId(null); setPicking(null); setNotice(''); setError(''); } }}>
        {opened && (
          <SheetContent side={lang === 'ar' ? 'left' : 'right'} className="w-full space-y-4 overflow-y-auto sm:max-w-md" data-testid="call-panel">
            <div className="space-y-1 pr-8">
              <SheetTitle className="text-xl font-extrabold">{opened.business}</SheetTitle>
              <SheetDescription>{opened.customer_id} · {opened.ticket_code}</SheetDescription>
            </div>
            <StateBadge c={opened} k={k} />
            <p className="text-lg font-bold">{whenText(opened)}</p>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
              <dt className="text-muted-foreground">{k.language}</dt><dd>{langText(opened)}</dd>
              <dt className="text-muted-foreground">{k.who}</dt><dd>{opened.assigned_to ?? k.nobody}</dd>
              {opened.question && <><dt className="text-muted-foreground">{k.question}</dt><dd><bdi>{opened.question}</bdi></dd></>}
              {opened.progress_snapshot && <><dt className="text-muted-foreground">{k.progress}</dt><dd><bdi>{opened.progress_snapshot}</bdi></dd></>}
            </dl>
            {messages}
            {actions(opened)}
            {opened.status === 'in_progress' && opened.assigned_to === actor.id && <p className="text-[0.8125rem] text-muted-foreground">{k.doneHint}</p>}
            <Button asChild variant="outline" className="min-h-10 w-full rounded-full"><Link to="/staff/tickets/$ticketId" params={{ ticketId: opened.ticket_code }}>{k.openTicket}</Link></Button>
          </SheetContent>
        )}
      </Sheet>
    </div>
  );
}

/** Calls waiting for a staff member, for the tab's counter. */
export function waitingCallCount(tickets: { ticket_type: string; status: string }[]): number {
  return tickets.filter((t) => t.ticket_type === 'callback' && t.status === 'new').length;
}
