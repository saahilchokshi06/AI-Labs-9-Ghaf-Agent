import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CalendarClock, ChevronLeft, ChevronRight, PhoneCall, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { addDays, BOOK_AHEAD_DAYS, CALL_TIMES, formatDay, formatSlot, holidayName, isBookableSlot, isWorkingDay, MONTH_NAMES, SHORT_DAYS, slotAt, slotParts, uaeDay, weekdayOf } from "@/lib/callback-slots";
import { bookCall, cancelMyCall, changeMyCall, getCallAvailability, getMyCalls, keepSuggestedTime, type MyCall } from "@/lib/callbacks.functions";
import { cn } from "@/lib/utils";
import { useAppState } from "./app-state";

export type CallPickerMode = { kind: "book" } | { kind: "change"; call: MyCall };

/** The customer's calls that still hold a time. */
export function useMyCalls() {
  const { customerId } = useAppState();
  const fn = useServerFn(getMyCalls);
  return useQuery({ queryKey: ["my_calls", customerId], queryFn: () => fn({ data: { customerId } }), enabled: Boolean(customerId), staleTime: 30_000 });
}

/**
 * Pick a day on a month calendar, then a free half-hour (Mon–Fri, 09:00–16:30 UAE time).
 * Full times (every staff member busy) are crossed out. Booking waits for a staff member to confirm.
 */
export function CallPicker({ mode, question, progress, onDone, onClose }: {
  mode: CallPickerMode; question?: string | undefined; progress: string; onDone: () => void; onClose: () => void;
}) {
  const { t, lang, customerId } = useAppState();
  const c = t.call;
  const qc = useQueryClient();
  const availFn = useServerFn(getCallAvailability);
  const bookFn = useServerFn(bookCall);
  const changeFn = useServerFn(changeMyCall);
  const avail = useQuery({ queryKey: ["call_availability", customerId], queryFn: () => availFn({ data: { customerId } }), enabled: Boolean(customerId), staleTime: 15_000 });
  const full = useMemo(() => new Set(avail.data?.full ?? []), [avail.data]);

  const now = useMemo(() => new Date(), []);
  const today = uaeDay(now);
  const lastDay = addDays(today, BOOK_AHEAD_DAYS);
  const freeOn = (day: string) => CALL_TIMES.map((time) => slotAt(day, time)).filter((s) => isBookableSlot(s, now) && !full.has(s));
  const firstFree = useMemo(() => {
    for (let i = 0; i <= BOOK_AHEAD_DAYS; i++) { const d = addDays(today, i); if (isWorkingDay(d) && freeOn(d).length) return d; }
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [today, full]);

  const current = mode.kind === "change" ? slotParts(mode.call.slot) : null;
  const [day, setDay] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const [callLang, setCallLang] = useState<"en" | "ar">(mode.kind === "change" ? mode.call.language : lang);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [error, setError] = useState("");
  useEffect(() => { if (!day && firstFree) { setDay(firstFree); setMonth(firstFree.slice(0, 7)); } }, [firstFree, day]);

  const save = useMutation({
    mutationFn: async () => {
      if (!slot) return;
      if (mode.kind === "change") await changeFn({ data: { customerId, code: mode.call.code, slot, language: callLang } });
      else await bookFn({ data: { customerId, slot, language: callLang, progressSummary: progress, ...(question ? { question: question.slice(0, 300) } : {}) } });
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["my_calls", customerId] }); void qc.invalidateQueries({ queryKey: ["call_availability", customerId] }); onDone(); },
    onError: (e) => { const m = e instanceof Error ? e.message : ""; setError(/just taken/.test(m) ? c.justTaken : /already have a call/.test(m) ? c.sameTime : c.error); void avail.refetch(); },
  });

  // Month grid, Monday first.
  const first = `${month}-01`;
  const lead = (weekdayOf(first) + 6) % 7;
  const [yy, mm] = month.split("-").map(Number) as [number, number];
  const daysIn = new Date(Date.UTC(yy, mm, 0)).getUTCDate();
  const cells: (string | null)[] = [...Array<null>(lead).fill(null), ...Array.from({ length: daysIn }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)];
  while (cells.length % 7) cells.push(null);
  const holidays = cells.filter((d): d is string => d !== null && d >= today && d <= lastDay && holidayName(d, lang) !== null);
  const shiftMonth = (n: number) => { const d = new Date(Date.UTC(yy, mm - 1 + n, 1)); setMonth(d.toISOString().slice(0, 7)); };
  const canPrev = month > today.slice(0, 7);
  const canNext = month < lastDay.slice(0, 7);
  const weekHead = [1, 2, 3, 4, 5, 6, 0].map((w) => SHORT_DAYS[lang][w] ?? "");

  const when = slot ? formatSlot(slot, lang) : "";
  return (
    <div className="space-y-4" data-testid="call-picker">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
        <div>
          <h2 className="text-lg font-extrabold">{mode.kind === "change" ? c.changeTitle : c.title}</h2>
          <p className="text-[0.8125rem] text-muted-foreground">{c.sub}</p>
        </div>
        <Button type="button" variant="ghost" size="icon" onClick={onClose} aria-label={c.close} className="min-h-11 min-w-11 rounded-full border border-border"><X className="h-4 w-4" /></Button>
      </div>

      <div className="rounded-2xl border border-border p-3">
        <div className="mb-2 flex items-center justify-between">
          <Button type="button" variant="ghost" size="icon" disabled={!canPrev} onClick={() => shiftMonth(-1)} aria-label={c.prevMonth} className="min-h-10 min-w-10 rounded-full"><ChevronLeft className="h-4 w-4 rtl:-scale-x-100" /></Button>
          <p className="text-sm font-bold" aria-live="polite">{MONTH_NAMES[lang][mm - 1]} {yy}</p>
          <Button type="button" variant="ghost" size="icon" disabled={!canNext} onClick={() => shiftMonth(1)} aria-label={c.nextMonth} className="min-h-10 min-w-10 rounded-full"><ChevronRight className="h-4 w-4 rtl:-scale-x-100" /></Button>
        </div>
        <div className="grid grid-cols-7 gap-0.5 text-center text-[0.6875rem] font-bold text-muted-foreground" aria-hidden="true">
          {weekHead.map((w) => <span key={w} className="truncate py-1">{w}</span>)}
        </div>
        <div className="grid grid-cols-7 gap-0.5">
          {cells.map((d, i) => {
            if (!d) return <span key={`b${i}`} />;
            const open = d >= today && d <= lastDay && isWorkingDay(d) && freeOn(d).length > 0;
            const picked = d === day;
            return (
              <button key={d} type="button" disabled={!open} aria-pressed={picked} aria-label={holidayName(d, lang) ? `${formatDay(d, lang)}, ${holidayName(d, lang)}` : formatDay(d, lang)}
                onClick={() => { setDay(d); setSlot(null); setError(""); }}
                className={cn("h-9 rounded-lg text-[0.8125rem]",
                  picked ? "bg-primary font-bold text-primary-foreground" : open ? "border border-border bg-card font-semibold hover:bg-tint" : "text-muted-foreground/50",
                  d === today && !picked && "underline")}>
                {Number(d.slice(8))}
              </button>
            );
          })}
        </div>
        {holidays.map((d) => <p key={d} className="mt-2 text-[0.8125rem] text-muted-foreground">{c.noCalls(formatDay(d, lang), holidayName(d, lang)!)}</p>)}
      </div>

      <div>
        <p className="mb-2 text-[0.8125rem] font-bold">{day ? c.freeTimes(formatDay(day, lang)) : c.pickDay}</p>
        {day && (
          <div className="grid grid-cols-4 gap-1.5">
            {CALL_TIMES.map((time) => {
              const s = slotAt(day, time);
              const isFull = full.has(s);
              const mine = Boolean(current && current.day === day && current.time === time);
              const ok = isBookableSlot(s, now) && !isFull && !mine;
              return (
                <button key={time} type="button" disabled={!ok} aria-pressed={slot === s} onClick={() => { setSlot(s); setError(""); }}
                  aria-label={`${time}${isFull ? `, ${c.taken}` : ""}`}
                  className={cn("min-h-9 rounded-lg text-[0.8125rem]",
                    slot === s ? "bg-primary font-bold text-primary-foreground"
                      : ok ? "border border-border bg-card font-semibold hover:bg-tint"
                      : "border border-dashed border-border bg-muted/50 text-muted-foreground line-through")}>
                  {time}
                </button>
              );
            })}
          </div>
        )}
        {day && freeOn(day).length === 0 && <p className="mt-2 text-[0.8125rem] text-muted-foreground">{c.noTimes}</p>}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <p className="text-[0.8125rem] font-bold">{c.language}</p>
        {(["en", "ar"] as const).map((l) => (
          <button key={l} type="button" onClick={() => setCallLang(l)} aria-pressed={callLang === l}
            className={cn("min-h-9 rounded-full px-4 text-sm font-semibold", callLang === l ? "bg-primary text-primary-foreground" : "border border-border bg-card")}>
            {l === "en" ? "English" : "العربية"}
          </button>
        ))}
      </div>
      {mode.kind === "book" && <p className="rounded-xl bg-muted/60 px-3 py-2 text-[0.75rem] text-muted-foreground">{c.attached(progress)}</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="button" disabled={!slot || save.isPending} onClick={() => save.mutate()}
        className="min-h-11 w-full rounded-full bg-gold font-semibold text-gold-foreground hover:bg-gold/90">
        {slot ? (mode.kind === "change" ? c.move(when) : c.request(when)) : c.pickTime}
      </Button>
    </div>
  );
}

/** Where each of the customer's calls stands, with what they can do next. */
export function MyCalls({ onChange }: { onChange: (call: MyCall) => void }) {
  const { t, lang, customerId } = useAppState();
  const c = t.call;
  const qc = useQueryClient();
  const calls = useMyCalls().data ?? [];
  const keepFn = useServerFn(keepSuggestedTime);
  const cancelFn = useServerFn(cancelMyCall);
  const [error, setError] = useState("");
  const act = useMutation({
    mutationFn: (v: { kind: "keep" | "cancel"; code: string }) => v.kind === "keep" ? keepFn({ data: { customerId, code: v.code } }) : cancelFn({ data: { customerId, code: v.code } }),
    onSuccess: () => { setError(""); void qc.invalidateQueries({ queryKey: ["my_calls", customerId] }); void qc.invalidateQueries({ queryKey: ["call_availability", customerId] }); },
    onError: () => setError(c.error),
  });
  if (!calls.length) return null;
  return (
    <div className="space-y-2" data-testid="my-calls">
      {calls.map((call) => (
        <div key={call.code} role="status" className={cn("space-y-2 rounded-2xl border p-3 text-sm",
          call.state === "confirmed" ? "border-success/40 bg-success/10" : call.state === "new_time" ? "border-primary/30 bg-tint" : "border-warning/45 bg-warning/10")}>
          <p className="flex items-center gap-2 font-semibold"><CalendarClock className="h-4 w-4 shrink-0" aria-hidden="true" />{c.sentTitle(call.code)}</p>
          <p>{formatSlot(call.slot, lang)} ({c.uae}) · {call.language === "ar" ? "العربية" : "English"}</p>
          <p className="inline-flex rounded-full bg-background px-2.5 py-0.5 text-[0.75rem] font-bold">{c.states[call.state]}</p>
          <p className="text-[0.75rem] text-muted-foreground">{c.notes[call.state]}</p>
          <div className="flex flex-wrap gap-2">
            {call.state === "new_time" && <Button type="button" disabled={act.isPending} onClick={() => act.mutate({ kind: "keep", code: call.code })} className="min-h-10 rounded-full">{c.keep}</Button>}
            <Button type="button" variant="outline" disabled={act.isPending} onClick={() => onChange(call)} className="min-h-10 rounded-full bg-background">{call.state === "new_time" ? c.pickAnother : c.change}</Button>
            <Button type="button" variant="outline" disabled={act.isPending} onClick={() => act.mutate({ kind: "cancel", code: call.code })} className="min-h-10 rounded-full bg-background">{c.cancel}</Button>
          </div>
        </div>
      ))}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  );
}

export const progressText = (sent: number, total: number, held: number) => `${sent}/${total} sent, ${held} held`;

/**
 * "Book a call". With onOpen (the chat), the chat opens its own popup; elsewhere it opens a dialog.
 * A customer who already has a call changes that one instead of booking a second.
 */
export function BookCallButton({ sent, total, held, question, onOpen, variant = "outline" }: {
  sent: number; total: number; held: number; question?: string | undefined; onOpen?: (mode: CallPickerMode) => void; variant?: "outline" | "default";
}) {
  const { t } = useAppState();
  const existing = useMyCalls().data?.[0];
  const [mode, setMode] = useState<CallPickerMode | null>(null);
  const open = () => {
    const m: CallPickerMode = existing ? { kind: "change", call: existing } : { kind: "book" };
    if (onOpen) onOpen(m); else setMode(m);
  };
  return (
    <>
      <Button type="button" variant={variant} onClick={open} className="min-h-11 rounded-full" data-testid="book-call">
        <PhoneCall className="h-4 w-4 shrink-0" />
        {t.bookCall}
      </Button>
      {!onOpen && (
        <Dialog open={Boolean(mode)} onOpenChange={(o) => !o && setMode(null)}>
          <DialogContent className="max-h-[92vh] max-w-md overflow-y-auto rounded-3xl [&>button:last-child]:hidden">
            <DialogHeader className="sr-only"><DialogTitle>{t.call.title}</DialogTitle><DialogDescription>{t.call.sub}</DialogDescription></DialogHeader>
            {mode && <CallPicker mode={mode} question={question} progress={progressText(sent, total, held)} onDone={() => setMode(null)} onClose={() => setMode(null)} />}
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
