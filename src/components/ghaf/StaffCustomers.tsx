import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { ArrowLeft, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useAppState } from './app-state';
import { StaffFindCustomer } from './StaffFindCustomer';
import { getCustomerDirectory } from '@/lib/staff.functions';
import { DESK_STRINGS } from '@/lib/staff-desk-i18n';
import type { StaffStrings } from '@/lib/staff-i18n';
import type { StaffActor } from '@/lib/staff';
import {
  AUDIENCE_CATEGORIES, daysUntil, dubaiToday, EMPTY_DIRECTORY_FILTERS, filterDirectory, reviewState,
  type DirectoryFilters, type ReviewState,
} from '@/lib/customer-directory';
import { cn } from '@/lib/utils';

const STATE_TONE: Record<ReviewState, string> = {
  closed: 'bg-muted text-muted-foreground',
  overdue: 'bg-destructive/15 text-destructive',
  with_staff: 'bg-tint text-primary',
  to_send: 'bg-warning/25 text-warning-foreground dark:text-warning',
  up_to_date: 'bg-success/15 text-success',
};
const control = 'min-h-11 min-w-0 rounded-full border border-border bg-background px-3 py-2 text-sm';

export function StaffCustomers({ actor, s, onOpenHistory, customer, onCustomer }: {
  actor: StaffActor; s: StaffStrings; onOpenHistory: (code: string) => void;
  customer: string | undefined; onCustomer: (id: string | undefined) => void;
}) {
  const { lang } = useAppState();
  const k = DESK_STRINGS[lang];
  const c = k.cu;
  const fetchDir = useServerFn(getCustomerDirectory);
  const { data: rows = [], isPending, isError } = useQuery({ queryKey: ['customer_directory'], queryFn: () => fetchDir(), refetchOnWindowFocus: false });
  const [f, setF] = useState<DirectoryFilters>(EMPTY_DIRECTORY_FILTERS);
  const today = dubaiToday();
  const set = <K extends keyof DirectoryFilters>(key: K, value: DirectoryFilters[K]) => setF((prev) => ({ ...prev, [key]: value }));

  const shown = useMemo(() => filterDirectory(rows, f, today), [rows, f, today]);
  const types = useMemo(() => [...new Set(rows.map((r) => r.businessType).filter((x): x is string => Boolean(x)))].sort(), [rows]);
  const officers = useMemo(() => [...new Set(rows.map((r) => r.officer).filter((x): x is string => Boolean(x)))].sort(), [rows]);
  const open = rows.filter((r) => !r.closed);
  const many = open.filter((r) => r.toSend + r.extraOpen >= 3).length;
  const due30 = open.filter((r) => { const d = daysUntil(r.reviewDue, today); return d !== null && d >= 0 && d <= 30; }).length;
  const late = open.filter((r) => reviewState(r, today) === 'overdue').length;
  const held = rows.reduce((a, r) => a + r.held, 0);

  if (customer) {
    return (
      <div className="space-y-4">
        <Button type="button" variant="ghost" className="min-h-11 rounded-full" onClick={() => onCustomer(undefined)}><ArrowLeft className="size-4 rtl:rotate-180" />{c.back}</Button>
        <StaffFindCustomer actor={actor} s={s} onOpenHistory={onOpenHistory} initialCustomer={customer} />
      </div>
    );
  }

  const chips: { key: keyof DirectoryFilters; label: string }[] = [];
  if (f.q) chips.push({ key: 'q', label: `“${f.q}”` });
  if (f.type) chips.push({ key: 'type', label: f.type });
  if (f.category) chips.push({ key: 'category', label: k.cats[f.category] });
  if (f.state) chips.push({ key: 'state', label: c.states[f.state] });
  if (f.docs) chips.push({ key: 'docs', label: `${c.docs}: ${c.docsOpts[f.docs]}` });
  if (f.due) chips.push({ key: 'due', label: `${c.due}: ${c.dueOpts[f.due]}` });
  if (f.officer) chips.push({ key: 'officer', label: f.officer });

  const dueText = (iso: string | null) => {
    const d = daysUntil(iso, today);
    if (d === null) return '—';
    return d < 0 ? c.lateDays(-d) : d === 0 ? c.today : c.inDays(d);
  };
  const kpi = (label: string, value: number, foot: string, onClick?: () => void, tone?: string) => (
    <button type="button" onClick={onClick} disabled={!onClick} className="min-w-0 space-y-1 rounded-3xl border border-border bg-card p-5 text-start enabled:hover:border-primary/50 enabled:hover:bg-tint/40">
      <p className="text-[0.8125rem] font-medium text-muted-foreground">{label}</p>
      <p className="text-3xl font-extrabold tabular-nums">{value}</p>
      <p className={cn('text-[0.75rem] text-muted-foreground', tone)}>{foot}</p>
    </button>
  );

  return (
    <div className="space-y-4" data-testid="staff-customers">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpi(c.inReview, open.length, c.ofAll(rows.length), () => setF({ ...EMPTY_DIRECTORY_FILTERS }))}
        {kpi(c.many, many, c.manyFoot, () => setF({ ...EMPTY_DIRECTORY_FILTERS, docs: 'many' }))}
        {kpi(c.due30, due30, c.overdue(late), () => setF({ ...EMPTY_DIRECTORY_FILTERS, due: '30' }), late ? 'font-semibold text-destructive' : undefined)}
        {kpi(c.held, held, c.heldFoot)}
      </div>

      <section className="space-y-3 rounded-3xl border border-border bg-card p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute start-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input type="search" value={f.q} onChange={(e) => set('q', e.target.value)} placeholder={c.search} aria-label={c.search}
            className="min-h-11 w-full rounded-full border border-border bg-background py-2 pe-4 ps-10 text-sm" />
        </div>
        <div className="grid gap-2 sm:grid-cols-3 xl:grid-cols-6">
          <select aria-label={c.type} className={control} value={f.type} onChange={(e) => set('type', e.target.value)}>
            <option value="">{c.type}: {c.any}</option>{types.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <select aria-label={c.category} className={control} value={f.category} onChange={(e) => set('category', e.target.value as DirectoryFilters['category'])}>
            <option value="">{c.category}: {c.any}</option>{AUDIENCE_CATEGORIES.map((a) => <option key={a} value={a}>{k.cats[a]}</option>)}
          </select>
          <select aria-label={c.state} className={control} value={f.state} onChange={(e) => set('state', e.target.value as DirectoryFilters['state'])}>
            <option value="">{c.state}: {c.any}</option>{(Object.keys(c.states) as ReviewState[]).map((st) => <option key={st} value={st}>{c.states[st]}</option>)}
          </select>
          <select aria-label={c.docs} className={control} value={f.docs} onChange={(e) => set('docs', e.target.value as DirectoryFilters['docs'])}>
            <option value="">{c.docs}: {c.any}</option>{(['none', 'some', 'many'] as const).map((d) => <option key={d} value={d}>{c.docsOpts[d]}</option>)}
          </select>
          <select aria-label={c.due} className={control} value={f.due} onChange={(e) => set('due', e.target.value as DirectoryFilters['due'])}>
            <option value="">{c.due}: {c.any}</option>{(['late', '30', '60', '90'] as const).map((d) => <option key={d} value={d}>{c.dueOpts[d]}</option>)}
          </select>
          <select aria-label={c.officer} className={control} value={f.officer} onChange={(e) => set('officer', e.target.value)}>
            <option value="">{c.officer}: {c.any}</option>{officers.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[0.8125rem]">
          <span className="font-semibold" aria-live="polite">{c.shown(shown.length, rows.length)}</span>
          {chips.map((ch) => (
            <button key={ch.key} type="button" onClick={() => set(ch.key, '' as never)} aria-label={`${c.remove}: ${ch.label}`}
              className="inline-flex min-h-8 items-center gap-1 rounded-full bg-tint px-3 py-1 font-medium text-primary hover:bg-tint/70">
              {ch.label}<X className="size-3.5" aria-hidden />
            </button>
          ))}
          {chips.length > 0 && <button type="button" className="min-h-8 px-2 font-semibold text-primary underline" onClick={() => setF({ ...EMPTY_DIRECTORY_FILTERS })}>{c.clear}</button>}
        </div>
      </section>

      {isPending ? (
        <Skeleton className="h-72 w-full rounded-3xl" />
      ) : isError ? (
        <p role="alert" className="rounded-3xl border border-border bg-card p-8 text-center text-sm text-destructive">{s.flags.error}</p>
      ) : shown.length === 0 ? (
        <p className="rounded-3xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">{c.none}</p>
      ) : (
        <div className="overflow-x-auto rounded-3xl border border-border bg-card">
          <table className="w-full min-w-[56rem] border-collapse text-sm">
            <thead>
              <tr className="border-b border-border text-[0.8125rem] text-muted-foreground">
                {[c.cols.customer, c.cols.type, c.cols.country, c.cols.state, c.cols.toSend, c.cols.held, c.cols.due, c.cols.officer].map((h) => <th key={h} className="px-4 py-3 text-start font-semibold">{h}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {shown.slice(0, 200).map((r) => {
                const st = reviewState(r, today);
                const left = r.toSend + r.extraOpen;
                return (
                  <tr key={r.customerId} tabIndex={0} onClick={() => onCustomer(r.customerId)} onKeyDown={(e) => { if (e.key === 'Enter') onCustomer(r.customerId); }}
                    className="h-14 cursor-pointer hover:bg-tint/60 focus-visible:outline-2 focus-visible:outline-primary" data-testid="customer-row">
                    <td className="px-4"><p className="font-semibold">{r.name ?? r.customerId}</p><p className="text-[0.75rem] text-muted-foreground">{r.customerId}</p></td>
                    <td className="max-w-[14rem] truncate px-4" title={r.businessType ?? ''}>{r.businessType ?? '—'}</td>
                    <td className="px-4">{r.country ?? '—'}</td>
                    <td className="px-4"><span className={cn('whitespace-nowrap rounded-full px-2.5 py-0.5 text-[0.8125rem] font-semibold', STATE_TONE[st])}>{c.states[st]}</span></td>
                    <td className="px-4 tabular-nums font-semibold">{left}</td>
                    <td className="px-4 tabular-nums text-muted-foreground">{r.held}</td>
                    <td className={cn('whitespace-nowrap px-4', st === 'overdue' && 'font-semibold text-destructive')}>{dueText(r.reviewDue)}</td>
                    <td className="px-4 text-muted-foreground">{r.officer ?? '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {shown.length > 200 && <p className="border-t border-border px-4 py-3 text-[0.8125rem] text-muted-foreground">{c.shown(200, shown.length)}</p>}
        </div>
      )}
      <p className="text-[0.75rem] text-muted-foreground">{c.source}</p>
    </div>
  );
}
