import { FileCheck2, Flag, PhoneCall, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { canPerformAction, type StaffActor, type TicketRow, type TicketStatus, type TicketType } from '@/lib/staff';
import type { StaffStrings } from '@/lib/staff-i18n';
import { TICKET_STRINGS } from '@/lib/ticket-i18n';
import { waitingTone, workingDaysBetween } from '@/lib/resolution';
import { docName } from '@/lib/documents-i18n';
import { cn } from '@/lib/utils';

export function statusPillClass(status: TicketStatus): string {
  if (status === 'closed') return 'bg-success/15 text-success';
  if (status === 'awaiting_compliance' || status === 'awaiting_senior' || status === 'returned') return 'bg-warning/25 text-warning-foreground dark:text-warning';
  if (status === 'waiting_on_customer') return 'bg-muted text-muted-foreground';
  return 'bg-tint text-primary';
}

export function TypeIcon({ type, label }: { type: TicketType; label: string }) {
  const Icon = type === 'exception' ? Flag : type === 'callback' ? PhoneCall : type === 'person_review' ? UserRound : FileCheck2;
  return <span title={label} aria-label={label} className="inline-flex shrink-0 text-muted-foreground"><Icon className="h-4 w-4" aria-hidden /></span>;
}

export function StatusPill({ status, s }: { status: TicketStatus; s: StaffStrings }) {
  return <span className={cn('inline-block max-w-full truncate whitespace-nowrap rounded-full px-2.5 py-0.5 text-[0.8125rem] font-semibold align-middle', statusPillClass(status))} title={s.statuses[status]}>{s.statuses[status]}</span>;
}

export function WaitingChip({ fromIso, lang }: { fromIso: string; lang: 'en' | 'ar' }) {
  const t = TICKET_STRINGS[lang];
  const d = workingDaysBetween(fromIso);
  const tone = waitingTone(d);
  return (
    <span title={t.waitingTip(d)} className={cn('whitespace-nowrap rounded-full px-2 py-0.5 text-[0.8125rem] font-semibold',
      tone === 'red' ? 'bg-destructive/15 text-destructive' : tone === 'amber' ? 'bg-warning/25 text-warning-foreground dark:text-warning' : 'bg-muted text-foreground')}>
      {t.waitingShort(d)}
    </span>
  );
}

interface Props {
  actor: StaffActor;
  tickets: TicketRow[];
  s: StaffStrings;
  lang: 'en' | 'ar';
  customerNames: Record<string, string>;
  docTypes: Record<string, string>;
  busyId: string | null;
  onTake: (ticketId: string) => void;
  onOpen: (ticketCode: string) => void;
}

export function StaffTicketList({ actor, tickets, s, lang, customerNames, docTypes, busyId, onTake, onOpen }: Props) {
  const t = TICKET_STRINGS[lang];
  if (tickets.length === 0) {
    return <div className="rounded-3xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">{s.flags.noTickets}</div>;
  }
  const docLabel = (tk: TicketRow) => (tk.document_code ? `${tk.document_code} · ${docName(tk.document_code, docTypes[tk.document_code] ?? null, lang)}` : s.flags.none);
  const take = (tk: TicketRow) =>
    canPerformAction(actor, tk, 'take').allowed && !tk.assigned_to ? (
      <Button type="button" size="sm" disabled={busyId === tk.id} onClick={(e) => { e.stopPropagation(); onTake(tk.id); }}
        className="min-h-9 rounded-full bg-gold px-3 text-[0.8125rem] font-semibold text-gold-foreground hover:bg-gold/90">{t.take}</Button>
    ) : null;
  const flag = (tk: TicketRow) => tk.possible_alteration
    ? <span title={s.flags.alteration} aria-label={s.flags.alteration} className="inline-block h-2 w-2 shrink-0 rounded-full bg-destructive" />
    : <span className="inline-block h-2 w-2 shrink-0" aria-hidden />;

  return (
    <>
      {/* One line per ticket at >= 900px */}
      <div className="hidden rounded-3xl border border-border bg-card min-[56.25rem]:block">
        <table className="w-full table-fixed border-collapse text-sm">
          <colgroup>
            <col className="w-[8.5rem]" /><col /><col className="w-[22%]" /><col className="w-[12.5rem]" /><col className="w-[5.5rem]" /><col className="w-[5.5rem]" /><col className="w-[6.5rem]" />
          </colgroup>
          <thead>
            <tr className="border-b border-border text-[0.8125rem] text-muted-foreground">
              {[t.cols.ticket, t.cols.customer, t.cols.document, t.cols.status, t.cols.waiting, t.cols.owner].map((h) => <th key={h} className="px-4 py-3 text-start font-semibold">{h}</th>)}
              <th className="px-4 py-3"><span className="sr-only">{t.take}</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {tickets.map((tk) => {
              const name = customerNames[tk.customer_id];
              return (
                <tr key={tk.id} onClick={() => onOpen(tk.ticket_code)} onKeyDown={(e) => { if (e.key === 'Enter') onOpen(tk.ticket_code); }} tabIndex={0}
                  className="h-14 cursor-pointer hover:bg-tint/60 focus-visible:outline-2 focus-visible:outline-primary" data-testid="ticket-row">
                  <td className="px-4"><div className="flex items-center gap-2 whitespace-nowrap">{flag(tk)}<TypeIcon type={tk.ticket_type} label={s.types[tk.ticket_type]} /><span className="truncate font-semibold">{tk.ticket_code}</span></div></td>
                  <td className="px-4"><div className="truncate whitespace-nowrap" title={`${name ?? ''} · ${tk.customer_id}`}>{name && <span className="font-medium">{name}</span>}<span className="ms-1.5 text-[0.8125rem] text-muted-foreground">{name ? '· ' : ''}{tk.customer_id}</span></div></td>
                  <td className="px-4"><div className="truncate whitespace-nowrap" title={docLabel(tk)}>{docLabel(tk)}</div></td>
                  <td className="px-4"><StatusPill status={tk.status} s={s} /></td>
                  <td className="px-4"><WaitingChip fromIso={tk.registered_at} lang={lang} /></td>
                  <td className="px-4"><div className="truncate whitespace-nowrap text-muted-foreground">{tk.assigned_to ?? '—'}</div></td>
                  <td className="px-4 text-end">{take(tk)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Compact card below 900px */}
      <ul className="space-y-2 min-[56.25rem]:hidden" data-testid="ticket-cards">
        {tickets.map((tk) => {
          const name = customerNames[tk.customer_id];
          return (
            <li key={tk.id}>
              <div role="button" tabIndex={0} onClick={() => onOpen(tk.ticket_code)} onKeyDown={(e) => { if (e.key === 'Enter') onOpen(tk.ticket_code); }}
                className="space-y-1.5 rounded-2xl border border-border bg-card px-4 py-3 hover:bg-tint/60">
                <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
                  <div className="flex items-center gap-1.5 whitespace-nowrap">{flag(tk)}<span className="font-bold">{tk.ticket_code}</span></div>
                  <span className="truncate whitespace-nowrap text-sm" title={`${name ?? ''} ${tk.customer_id}`}>{name ?? tk.customer_id}</span>
                  <StatusPill status={tk.status} s={s} />
                </div>
                <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 text-[0.8125rem] text-muted-foreground">
                  <span className="truncate whitespace-nowrap" title={docLabel(tk)}>{docLabel(tk)}</span>
                  <WaitingChip fromIso={tk.registered_at} lang={lang} />
                  {take(tk)}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
