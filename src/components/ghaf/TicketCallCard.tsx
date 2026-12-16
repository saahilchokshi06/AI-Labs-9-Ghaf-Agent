import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { completeCall, confirmCall, getCallCalendar, suggestCallTime } from '@/lib/callbacks.functions';
import { formatSlot, freeTimesFor, slotParts, uaeDay } from '@/lib/callback-slots';
import { DESK_STRINGS } from '@/lib/staff-desk-i18n';
import type { StaffActor } from '@/lib/staff';
import type { TicketDetail } from '@/lib/ticket.functions';
import { TICKET_STRINGS } from '@/lib/ticket-i18n';

/** A booked call on its ticket: what the customer asked, then confirm, suggest another time, or mark it as done. */
export function TicketCallCard({ d, actor, lang, onChanged }: { d: TicketDetail; actor: StaffActor; lang: 'en' | 'ar'; onChanged: (message: string) => void }) {
  const t = TICKET_STRINGS[lang];
  const k = DESK_STRINGS[lang].cal;
  const tk = d.ticket;
  const [mode, setMode] = useState<'suggest' | 'done' | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const calendarFn = useServerFn(getCallCalendar);
  const confirmFn = useServerFn(confirmCall);
  const suggestFn = useServerFn(suggestCallTime);
  const doneFn = useServerFn(completeCall);
  const calendar = useQuery({ queryKey: ['call_calendar'], queryFn: () => calendarFn(), enabled: mode === 'suggest' });
  const act = useMutation({
    mutationFn: async (run: () => Promise<string>) => run(),
    onSuccess: (message) => { setError(''); setMode(null); onChanged(message); },
    onError: (e) => setError(e instanceof Error ? e.message : String(e)),
  });
  const slot = tk.callback_slot ?? null;
  const when = slotParts(slot) ? formatSlot(slot, lang) : slot ? `${slot} · ${k.oldSlot}` : '—';
  const question = d.history.find((h) => h.action === 'callback_booked')?.detail?.split(' · Question: ')[1] ?? null;
  const today = uaeDay(new Date());
  const from = slotParts(slot)?.day ?? today;
  const times = mode === 'suggest' && calendar.data ? freeTimesFor(actor.id, calendar.data.calls, calendar.data.staff, from < today ? today : from, new Date(), slot) : [];
  const row = (label: string, value: string) => <div className="min-w-0"><dt className="text-[0.8125rem] text-muted-foreground">{label}</dt><dd className="font-semibold">{value}</dd></div>;

  return (
    <section className="space-y-4 rounded-3xl border border-border bg-card p-5" data-testid="call-card">
      <h2 className="text-lg font-bold">{t.callTitle}</h2>
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        {row(t.callTime, when)}
        {row(t.callLanguage, t.langName[tk.callback_language === 'ar' ? 'ar' : 'en'])}
        {question && <div className="min-w-0 sm:col-span-2"><dt className="text-[0.8125rem] text-muted-foreground">{t.callQuestion}</dt><dd>{question}</dd></div>}
        {tk.progress_snapshot && row(t.callProgress, tk.progress_snapshot)}
      </dl>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {tk.status === 'new' && mode === null && (
        <div className="flex flex-wrap gap-2">
          <Button type="button" disabled={act.isPending} onClick={() => act.mutate(async () => { await confirmFn({ data: { ticketId: tk.id } }); return k.confirmedOk(tk.ticket_code); })} className="min-h-11 rounded-full font-semibold">{k.confirm}</Button>
          <Button type="button" variant="outline" disabled={act.isPending} onClick={() => setMode('suggest')} className="min-h-11 rounded-full">{k.suggest}</Button>
        </div>
      )}
      {mode === 'suggest' && (
        <div className="space-y-2">
          <p className="text-sm font-semibold">{k.freeTimes}</p>
          {calendar.isSuccess && times.length === 0 && <p className="text-sm text-muted-foreground">{k.noFree}</p>}
          <div className="flex flex-wrap gap-2">
            {times.map((s) => (
              <Button key={s} type="button" variant="outline" disabled={act.isPending} className="min-h-11 rounded-xl"
                onClick={() => act.mutate(async () => { await suggestFn({ data: { ticketId: tk.id, slot: s } }); return k.suggestedOk(tk.ticket_code, formatSlot(s, lang)); })}>{formatSlot(s, lang)}</Button>
            ))}
            <Button type="button" variant="ghost" className="min-h-11 rounded-full" onClick={() => setMode(null)}>{k.cancelSuggest}</Button>
          </div>
        </div>
      )}
      {tk.status === 'in_progress' && tk.assigned_to === actor.id && (mode === 'done' ? (
        <div className="space-y-2">
          <label className="block space-y-1 text-sm"><span className="font-semibold">{t.callDoneNote}</span>
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={2000} /></label>
          <div className="flex flex-wrap gap-2">
            <Button type="button" disabled={act.isPending} className="min-h-11 rounded-full font-semibold" onClick={() => act.mutate(async () => { await doneFn({ data: { ticketId: tk.id, note: note.trim() || null } }); return t.callDoneOk; })}>{t.callDone}</Button>
            <Button type="button" variant="ghost" className="min-h-11 rounded-full" onClick={() => setMode(null)}>{k.cancelSuggest}</Button>
          </div>
        </div>
      ) : <Button type="button" className="min-h-11 rounded-full font-semibold" onClick={() => setMode('done')}>{t.callDone}</Button>)}
    </section>
  );
}
