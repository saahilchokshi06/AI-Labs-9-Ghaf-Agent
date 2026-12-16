import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Mail } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { saysDecision } from '@/lib/ai-assist';
import { cutoffText } from '@/lib/cutoff';
import { DOCUMENTS_STRINGS, docName } from '@/lib/documents-i18n';
import { buildReminderEmail, REMINDER_EMAIL_STRINGS, type ReminderTone } from '@/lib/reminder-email';
import { getReminderContext, logReminderEmail } from '@/lib/reminder-email.functions';
import { dubaiDateTime } from '@/lib/review-dates';
import { cn } from '@/lib/utils';
import { slotLabel } from './DocumentsLibrary';

const WEEK_MS = 7 * 86_400_000;
const day = (iso: string) => dubaiDateTime(iso).slice(0, 10);

/** Staff draft a reminder for the documents a customer still has to send. A fixed template, edited by a person; nothing is sent. */
export function ReminderEmailPanel({ customerId, lang }: { customerId: string; lang: 'en' | 'ar' }) {
  const s = REMINDER_EMAIL_STRINGS[lang];
  const qc = useQueryClient();
  const loadFn = useServerFn(getReminderContext);
  const logFn = useServerFn(logReminderEmail);
  const { data: c, isError } = useQuery({ queryKey: ['reminder_email', customerId], queryFn: () => loadFn({ data: { customerId } }) });
  const [tone, setTone] = useState<ReminderTone>('friendly');
  const [picked, setPicked] = useState<'en' | 'ar' | null>(null);
  const [text, setText] = useState<{ subject: string; body: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const to = picked ?? c?.preferredLanguage ?? 'en';
  const template = c ? buildReminderEmail({
    name: c.name, business: c.business, customerId, sent: c.sent, total: c.total, inReview: c.inReview,
    documents: c.documents.map((x) => {
      const part = slotLabel({ documentCode: x.code, documentType: x.type, slot: x.slot, slots: x.slots, held: false, latest: null }, DOCUMENTS_STRINGS[to]);
      return { name: `${docName(x.code, x.type, to)}${part ? ` (${part})` : ''}`, rule: cutoffText(x.rule, to) };
    }),
  }, tone, to) : { subject: '', body: '' };
  const email = text ?? template;
  const decides = saysDecision(`${email.subject}\n${email.body}`);

  const log = useMutation({
    mutationFn: async () => {
      const r = await logFn({ data: { customerId, tone, lang: to, ...email } });
      if (!r.logged) throw new Error('not logged');
    },
    onSuccess: () => setText(null),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['reminder_email', customerId] });
      void qc.invalidateQueries({ queryKey: ['staff_notes', customerId] });
    },
  });
  const copy = async () => {
    try { await navigator.clipboard.writeText(`${email.subject}\n\n${email.body}`); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard blocked: the text stays on screen */ }
  };

  const stop = !c ? null : c.optedOut ? s.optedOut : c.reason === 'max_three' ? s.max
    : c.reason === 'one_per_week' && c.lastSentAt ? s.week(day(new Date(new Date(c.lastSentAt).getTime() + WEEK_MS).toISOString())) : null;
  const pills = <T extends string>(label: string, value: T, options: readonly (readonly [T, string])[], pick: (v: T) => void) => (
    <div role="group" aria-label={label} className="flex shrink-0 rounded-full bg-muted p-1">
      {options.map(([v, name]) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => { pick(v); setText(null); log.reset(); }}
          className={cn('min-h-9 whitespace-nowrap rounded-full px-3.5 text-[0.8125rem] font-bold', value === v ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}>{name}</button>
      ))}
    </div>
  );

  return (
    <section className="min-w-0 space-y-3 rounded-3xl border border-border bg-card p-5" aria-labelledby="reminder-h" data-testid="reminder-email">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <h2 id="reminder-h" className="flex items-center gap-2 text-lg font-bold"><Mail className="h-5 w-5 shrink-0 text-primary" aria-hidden />{s.title}</h2>
          <p className="text-sm text-muted-foreground">{s.body}</p>
        </div>
        <span className="rounded-full bg-muted px-3 py-1 text-[0.75rem] font-semibold text-muted-foreground">{s.template}</span>
      </div>
      {isError ? <p role="alert" className="text-sm text-destructive">{s.loadError}</p>
        : !c ? <Skeleton className="h-48 w-full rounded-2xl" />
        : c.documents.length === 0 ? <p className="text-sm text-muted-foreground">{s.nothing}</p>
        : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              {pills<ReminderTone>(s.tone, tone, [['friendly', s.friendly], ['formal', s.formal]], setTone)}
              {pills<'en' | 'ar'>(s.language, to, [['en', s.en], ['ar', s.ar]], setPicked)}
              {to !== c.preferredLanguage && <span className="text-[0.8125rem] text-muted-foreground">{s.prefers(s[c.preferredLanguage])}</span>}
            </div>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 text-sm">
              <dt className="text-muted-foreground">{s.to}</dt>
              <dd className="break-all font-semibold"><span dir={c.workEmail ? 'ltr' : undefined}>{c.workEmail ?? s.noEmail}</span></dd>
              <dt className="text-muted-foreground"><label htmlFor={`rem-subj-${customerId}`}>{s.subject}</label></dt>
              <dd>
                <input id={`rem-subj-${customerId}`} dir={to === 'ar' ? 'rtl' : 'ltr'} value={email.subject} maxLength={150} onChange={(e) => setText({ ...email, subject: e.target.value })}
                  className="min-h-11 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm" />
              </dd>
            </dl>
            <Textarea dir={to === 'ar' ? 'rtl' : 'ltr'} lang={to} value={email.body} maxLength={4000} rows={16} aria-label={s.message}
              onChange={(e) => setText({ ...email, body: e.target.value })} className="bg-muted/40" />
            {text && (
              <p className="text-[0.8125rem] text-muted-foreground">
                {s.edited} <button type="button" onClick={() => setText(null)} className="min-h-9 font-semibold text-primary underline underline-offset-4">{s.resetText}</button>
              </p>
            )}
            {decides && <p role="alert" className="text-sm text-destructive">{s.decision}</p>}
            {stop && <p className="rounded-xl bg-warning/15 px-3 py-2 text-sm" role="note">{stop}</p>}
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" disabled={Boolean(stop) || decides || !c.workEmail || !email.subject.trim() || !email.body.trim() || log.isPending}
                onClick={() => log.mutate()} className="h-auto min-h-11 whitespace-normal rounded-full" data-testid="log-reminder">{s.log}</Button>
              <Button type="button" variant="outline" onClick={() => void copy()} className="min-h-11 rounded-full">{copied ? s.copied : s.copy}</Button>
            </div>
            <p className="text-[0.8125rem] text-muted-foreground">{s.count(c.emails, c.lastSentAt ? day(c.lastSentAt) : null)}</p>
            {log.isSuccess && <p role="status" className="text-sm font-semibold text-success">{s.logged}</p>}
            {log.isError && <p role="alert" className="text-sm text-destructive">{s.error}</p>}
          </>
        )}
    </section>
  );
}
