import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Lock, Mail, MessageSquareText, Phone, Scale } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { getCustomerProfileForStaff } from '@/lib/profile.functions';
import { addStaffNote, getStaffNotes, type NoteKind, type StaffNote } from '@/lib/staff-notes.functions';
import { NOTES_STRINGS } from '@/lib/staff-notes-i18n';
import { STAFF_STRINGS } from '@/lib/staff-i18n';
import { TICKET_STRINGS } from '@/lib/ticket-i18n';
import { cn } from '@/lib/utils';

export interface NoteTicket { id: string; code: string }

/** How many notes a customer has, for a tab label. Shares the cache with StaffNotes. */
export function useStaffNotes(customerId: string) {
  const fn = useServerFn(getStaffNotes);
  return useQuery({ queryKey: ['staff_notes', customerId], queryFn: () => fn({ data: { customerId } }), enabled: Boolean(customerId) });
}

const when = (iso: string) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dubai', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso));
const ICONS: Record<NoteKind, typeof Lock> = { note: MessageSquareText, email: Mail, call: Phone, decision: Scale };

/**
 * Internal notes plus a "Contact the customer" placeholder, for one customer.
 * On a ticket page, `current` is that ticket; on the customer page staff pick which ticket a note belongs to.
 * Add-only, staff only. Email is not connected, so an email is saved as a draft and never sent.
 */
export function StaffNotes({ customerId, tickets, current, lang, onSaved }: {
  customerId: string; tickets: NoteTicket[]; current?: NoteTicket; lang: 'en' | 'ar'; onSaved?: () => void;
}) {
  const n = NOTES_STRINGS[lang];
  const qc = useQueryClient();
  const notes = useStaffNotes(customerId);
  const profileFn = useServerFn(getCustomerProfileForStaff);
  const profile = useQuery({ queryKey: ['staff_profile', customerId], queryFn: () => profileFn({ data: { customerId } }) });
  const addFn = useServerFn(addStaffNote);

  const [ticketId, setTicketId] = useState(current?.id ?? tickets[0]?.id ?? '');
  const ticket = current ?? tickets.find((t) => t.id === ticketId) ?? tickets[0];
  const [note, setNote] = useState('');
  const [mode, setMode] = useState<'email' | 'call'>('email');
  const workEmail = profile.data?.profile?.work_email ?? '';
  const mobile = profile.data?.profile?.mobile ?? null;
  const [subject, setSubject] = useState<string | null>(null);
  const [body, setBody] = useState('');
  const [callText, setCallText] = useState('');
  const [status, setStatus] = useState<{ where: 'note' | 'contact'; ok: boolean } | null>(null);
  const [copied, setCopied] = useState(false);
  const [filter, setFilter] = useState<'all' | 'this'>('all');

  const save = useMutation({
    mutationFn: (v: { kind: 'note' | 'email' | 'call' }) => {
      if (!ticket) throw new Error('no ticket');
      if (v.kind === 'note') return addFn({ data: { kind: 'note', ticketId: ticket.id, body: note } });
      if (v.kind === 'call') return addFn({ data: { kind: 'call', ticketId: ticket.id, body: callText } });
      return addFn({ data: { kind: 'email', ticketId: ticket.id, body, subject: subject ?? n.subjectDefault(ticket.code), to: workEmail } });
    },
    onSuccess: (_r, v) => {
      setStatus({ where: v.kind === 'note' ? 'note' : 'contact', ok: true });
      if (v.kind === 'note') setNote(''); else if (v.kind === 'call') setCallText(''); else { setBody(''); setSubject(null); }
      void qc.invalidateQueries({ queryKey: ['staff_notes', customerId] });
      onSaved?.();
    },
    onError: (_e, v) => setStatus({ where: v.kind === 'note' ? 'note' : 'contact', ok: false }),
  });

  const copy = async () => {
    try { await navigator.clipboard.writeText(`${subject ?? n.subjectDefault(ticket?.code ?? '')}\n\n${body}`); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard blocked: the text stays on screen */ }
  };

  if (!ticket) return <section className="rounded-3xl border border-dashed border-border p-5 text-sm text-muted-foreground" data-testid="staff-notes">{n.noTickets}</section>;

  const msg = (where: 'note' | 'contact') => status?.where === where && (
    <p role={status.ok ? 'status' : 'alert'} className={cn('text-sm', status.ok ? 'font-semibold text-success' : 'text-destructive')}>{status.ok ? n.saved : n.error}</p>
  );
  const list = (notes.data ?? []).filter((x) => filter === 'all' || !current || x.ticketCode === current.code);
  const field = 'min-h-11 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm';

  return (
    <div className="space-y-5" data-testid="staff-notes">
      {!current && tickets.length > 1 && (
        <label className="flex flex-wrap items-center gap-2 text-sm font-semibold">
          {n.onTicket}
          <select value={ticketId} onChange={(e) => setTicketId(e.target.value)} className="min-h-11 rounded-full border border-border bg-background px-4 text-sm">
            {tickets.map((t) => <option key={t.id} value={t.id}>{t.code}</option>)}
          </select>
        </label>
      )}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="min-w-0 space-y-3 rounded-3xl border border-border bg-card p-5" aria-labelledby="notes-h">
          <div className="space-y-1">
            <h2 id="notes-h" className="text-lg font-bold">{n.notesTitle}</h2>
            <p className="flex items-center gap-1.5 text-[0.8125rem] font-semibold text-primary"><Lock className="h-3.5 w-3.5 shrink-0" aria-hidden />{n.staffOnly}</p>
          </div>
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={4} maxLength={2000} placeholder={n.notePlaceholder} aria-label={n.notesTitle} className="bg-muted/40" />
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" disabled={!note.trim() || save.isPending} onClick={() => save.mutate({ kind: 'note' })} className="min-h-11 rounded-full" data-testid="add-note">{n.addNote}</Button>
            <span className="text-[0.75rem] text-muted-foreground">{n.onTicket} {ticket.code}</span>
          </div>
          <p className="text-[0.75rem] text-muted-foreground">{n.addOnly}</p>
          {msg('note')}
        </section>

        <section className="min-w-0 space-y-3 rounded-3xl border border-border bg-card p-5" aria-labelledby="contact-h">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="contact-h" className="text-lg font-bold">{n.contactTitle}</h2>
            <div role="group" aria-label={n.contactTitle} className="flex rounded-full bg-muted p-1">
              {(['email', 'call'] as const).map((m) => (
                <button key={m} type="button" aria-pressed={mode === m} onClick={() => { setMode(m); setStatus(null); }}
                  className={cn('flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-[0.8125rem] font-bold', mode === m ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}>
                  {m === 'email' ? <Mail className="h-3.5 w-3.5" aria-hidden /> : <Phone className="h-3.5 w-3.5" aria-hidden />}{n[m]}
                </button>
              ))}
            </div>
          </div>
          {mode === 'email' ? (
            <>
              <p className="rounded-xl bg-warning/15 px-3 py-2 text-[0.75rem]">{n.notConnected}</p>
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 text-sm">
                <dt className="text-muted-foreground">{n.to}</dt>
                <dd className="break-all font-semibold">{profile.isPending ? '…' : workEmail || n.noEmail}</dd>
                <dt className="text-muted-foreground"><label htmlFor={`subj-${customerId}`}>{n.subject}</label></dt>
                <dd><input id={`subj-${customerId}`} value={subject ?? n.subjectDefault(ticket.code)} onChange={(e) => setSubject(e.target.value)} maxLength={150} className={field} /></dd>
              </dl>
              <Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={5} maxLength={4000} aria-label={n.message} placeholder={n.message} className="bg-muted/40" />
              <div className="flex flex-wrap gap-2">
                <Button type="button" disabled={!body.trim() || !workEmail || save.isPending} onClick={() => save.mutate({ kind: 'email' })} className="min-h-11 rounded-full" data-testid="save-email">{n.saveDraft}</Button>
                <Button type="button" variant="outline" disabled={!body.trim()} onClick={() => void copy()} className="min-h-11 rounded-full">{copied ? n.copied : n.copy}</Button>
              </div>
            </>
          ) : (
            <>
              <p className="text-sm"><span className="text-muted-foreground">{n.mobile}: </span><span className="font-semibold" dir="ltr">{profile.isPending ? '…' : mobile || n.noMobile}</span></p>
              <Textarea value={callText} onChange={(e) => setCallText(e.target.value)} rows={5} maxLength={2000} aria-label={n.callPlaceholder} placeholder={n.callPlaceholder} className="bg-muted/40" />
              <Button type="button" disabled={!callText.trim() || save.isPending} onClick={() => save.mutate({ kind: 'call' })} className="min-h-11 rounded-full" data-testid="log-call">{n.logCall}</Button>
            </>
          )}
          {msg('contact')}
        </section>
      </div>

      <section className="space-y-3 rounded-3xl border border-border bg-card p-5" aria-labelledby="log-h">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="log-h" className="text-lg font-bold">{n.logTitle}</h2>
          {current && (
            <div role="group" aria-label={n.logTitle} className="flex rounded-full bg-muted p-1">
              {(['all', 'this'] as const).map((f) => (
                <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}
                  className={cn('min-h-9 rounded-full px-3.5 text-[0.8125rem] font-bold', filter === f ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}>
                  {f === 'all' ? n.all : n.thisTicket}
                </button>
              ))}
            </div>
          )}
        </div>
        {notes.isPending ? <Skeleton className="h-24 w-full rounded-2xl" />
          : notes.isError ? <p role="alert" className="text-sm text-destructive">{n.loadError}</p>
          : list.length === 0 ? <p className="text-sm text-muted-foreground">{n.empty}</p>
          : <ol className="space-y-3">{list.map((x) => <NoteRow key={x.id} x={x} lang={lang} />)}</ol>}
      </section>
    </div>
  );
}

function NoteRow({ x, lang }: { x: StaffNote; lang: 'en' | 'ar' }) {
  const n = NOTES_STRINGS[lang];
  const Icon = ICONS[x.kind];
  const decision = x.kind === 'decision' ? (TICKET_STRINGS[lang].historyActions[x.action] ?? STAFF_STRINGS[lang].historyActions[x.action] ?? x.action) : null;
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 rounded-2xl border border-border/70 p-3 text-sm">
      <span className={cn('grid h-8 w-8 place-items-center rounded-full', x.kind === 'email' ? 'bg-warning/20' : 'bg-tint text-primary')}><Icon className="h-4 w-4" aria-hidden /></span>
      <div className="min-w-0 space-y-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="font-bold">{n.kinds[x.kind]}{decision ? ` · ${decision}` : ''}</span>
          <span className="text-[0.75rem] text-muted-foreground">{x.actorId} · {when(x.createdAt)} · {n.ticketLabel} {x.ticketCode}</span>
        </p>
        {x.kind === 'email' && <p className="text-[0.8125rem] text-muted-foreground"><span dir="ltr" className="break-all">{n.to}: {x.to}</span> · {n.subject}: {x.subject}</p>}
        <p className="whitespace-pre-wrap break-words">{x.body}</p>
      </div>
    </li>
  );
}
