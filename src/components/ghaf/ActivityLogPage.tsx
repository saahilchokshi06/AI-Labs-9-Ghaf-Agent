import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useSuspenseQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { BackBar } from './BackBar';
import { useServerFn } from '@tanstack/react-start';
import { Download } from 'lucide-react';
import { TopBar } from '@/components/ghaf/TopBar';
import { useAppState } from '@/components/ghaf/app-state';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ACTIVITY_ACTIONS, type ActivityAction, type ActivityRow } from '@/lib/activity';
import { downloadActivityLog } from '@/lib/activity.functions';
import { ACTIVITY_STRINGS } from '@/lib/activity-i18n';
import { activityQueryOptions, toFilters, type ActivitySearch } from '@/lib/activity-query';
import { downloadInsightsCsv } from '@/lib/insights';
import { INSIGHTS_STRINGS } from '@/lib/insights-i18n';
import { DESK_STRINGS } from '@/lib/staff-desk-i18n';
import { cn } from '@/lib/utils';

type Cat = 'ok' | 'work' | 'fix' | 'ai' | 'cfg' | 'other';
const CATS: Cat[] = ['ok', 'work', 'fix', 'ai', 'cfg', 'other'];
const CAT_COLOR: Record<Cat, string> = { ok: 'var(--viz-1)', work: 'var(--viz-3)', fix: 'var(--viz-2)', ai: 'var(--viz-5)', cfg: 'var(--viz-4)', other: 'var(--muted-foreground)' };
export function activityCategory(action: string): Cat {
  if (action === 'approve') return 'ok';
  if (['take', 'assign', 'open_ticket', 'send_for_approval'].includes(action)) return 'work';
  if (action === 'return' || action === 'ask_customer') return 'fix';
  if (action === 'ask_ai') return 'ai';
  if (['add_document_type', 'undo_document_type', 'create_user'].includes(action)) return 'cfg';
  return 'other';
}

const ROLES = ['service_officer', 'compliance_officer', 'senior_compliance_officer'] as const;
const selectCls = 'min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm';

export function ActivityLogPage({ search }: { search: ActivitySearch }) {
  const { lang } = useAppState();
  const s = ACTIVITY_STRINGS[lang];
  const navigate = useNavigate();
  const { data } = useSuspenseQuery(activityQueryOptions(search));
  const [draft, setDraft] = useState({ from: search.from ?? '', to: search.to ?? '', user: search.user ?? '', role: search.role ?? '', action: search.action ?? '' });
  const download = useServerFn(downloadActivityLog);
  const csv = useMutation({ mutationFn: () => download({ data: toFilters(search) }), onSuccess: r => downloadInsightsCsv(r.csv, 'activity-log.csv') });

  const reversed = Boolean(draft.from && draft.to && draft.from > draft.to);
  const apply = (e: FormEvent) => {
    e.preventDefault();
    if (reversed) return;
    const clean = Object.fromEntries(Object.entries(draft).filter(([, v]) => v));
    void navigate({ to: '/staff/activity-log', search: clean, replace: true });
  };
  const loc = lang === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB';
  const timeFmt = new Intl.DateTimeFormat(loc, { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Dubai' });
  const dayFmt = new Intl.DateTimeFormat(loc, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Dubai' });
  const fmtTime = (iso: string) => timeFmt.format(new Date(iso));
  const dubaiDay = (ms: number) => new Date(ms + 4 * 3_600_000).toISOString().slice(0, 10);
  const dayLabel = (iso: string) => {
    const day = dubaiDay(Date.parse(iso)); const k = DESK_STRINGS[lang].act;
    return day === dubaiDay(Date.now()) ? k.today : day === dubaiDay(Date.now() - 86_400_000) ? k.yesterday : dayFmt.format(new Date(iso));
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <TopBar />
      <main className="mx-auto max-w-[90rem] space-y-6 px-4 py-6 md:px-6">
        <BackBar spaced={false} trail={[DESK_STRINGS[lang].tabs.workspace, s.title]} onBack={() => void navigate({ to: '/staff', replace: true })} />
        <h1 className="text-3xl font-extrabold tracking-tight">{s.title}</h1>
        {!data.allowed ? (
          <section role="alert" className="rounded-3xl border border-destructive/40 bg-destructive/10 p-5">
            <h2 className="text-xl font-bold">{s.notAllowed}</h2>
            <p className="mt-2 text-sm">{s.notAllowedBody}</p>
          </section>
        ) : (
          <>
            <ActivityBody rows={data.rows} lang={lang} fmtTime={fmtTime} dayLabel={dayLabel}
              filters={
                <form onSubmit={apply} className="grid gap-3 pt-3 sm:grid-cols-2 lg:grid-cols-6 lg:items-start">
                  <div className="space-y-1"><Label htmlFor="al-from">{s.from}</Label><Input id="al-from" type="date" value={draft.from} aria-invalid={reversed} aria-describedby={reversed ? 'al-date-problem' : undefined} onChange={e => setDraft({ ...draft, from: e.target.value })} />
                    {reversed && <p id="al-date-problem" role="alert" className="text-[0.8125rem] font-medium text-destructive">{INSIGHTS_STRINGS[lang].badOrder}</p>}</div>
                  <div className="space-y-1"><Label htmlFor="al-to">{s.to}</Label><Input id="al-to" type="date" value={draft.to} onChange={e => setDraft({ ...draft, to: e.target.value })} /></div>
                  <div className="space-y-1"><Label htmlFor="al-user">{s.user}</Label><Input id="al-user" value={draft.user} placeholder="co-01" onChange={e => setDraft({ ...draft, user: e.target.value })} /></div>
                  <div className="space-y-1"><Label htmlFor="al-role">{s.role}</Label>
                    <select id="al-role" className={selectCls} value={draft.role} onChange={e => setDraft({ ...draft, role: e.target.value })}>
                      <option value="">{s.all}</option>{ROLES.map(r => <option key={r} value={r}>{s.roles[r]}</option>)}
                    </select></div>
                  <div className="space-y-1"><Label htmlFor="al-action">{s.action}</Label>
                    <select id="al-action" className={selectCls} value={draft.action} onChange={e => setDraft({ ...draft, action: e.target.value })}>
                      <option value="">{s.all}</option>{ACTIVITY_ACTIONS.map(a => <option key={a} value={a}>{s.actions[a]}</option>)}
                    </select></div>
                  <div className="flex flex-wrap gap-2 lg:pt-6">
                    <Button type="submit" className="min-h-11 rounded-full">{s.apply}</Button>
                    <Button type="button" variant="outline" className="min-h-11 rounded-full" onClick={() => { setDraft({ from: '', to: '', user: '', role: '', action: '' }); void navigate({ to: '/staff/activity-log', search: {}, replace: true }); }}>{s.clear}</Button>
                  </div>
                </form>
              }
              download={<Button type="button" variant="outline" className="min-h-10 rounded-full" disabled={csv.isPending} onClick={() => csv.mutate()}><Download className="me-1 size-4" aria-hidden />{s.download}</Button>}
              openFilters={Boolean(search.from || search.to || search.user || search.role || search.action)} />
          </>
        )}
      </main>
    </div>
  );
}

function ActivityBody({ rows, lang, fmtTime, dayLabel, filters, download, openFilters }: {
  rows: ActivityRow[]; lang: 'en' | 'ar'; fmtTime: (iso: string) => string; dayLabel: (iso: string) => string;
  filters: React.ReactNode; download: React.ReactNode; openFilters: boolean;
}) {
  const s = ACTIVITY_STRINGS[lang];
  const k = DESK_STRINGS[lang].act;
  const [cat, setCat] = useState<Cat | 'all'>('all');
  const [open, setOpen] = useState<string | null>(null);
  const counts = useMemo(() => {
    const c: Record<Cat, number> = { ok: 0, work: 0, fix: 0, ai: 0, cfg: 0, other: 0 };
    for (const r of rows) c[activityCategory(r.action)] += 1;
    return c;
  }, [rows]);
  const shown = cat === 'all' ? rows : rows.filter((r) => activityCategory(r.action) === cat);
  const groups: { day: string; rows: ActivityRow[] }[] = [];
  for (const r of shown) {
    const day = dayLabel(r.created_at);
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.rows.push(r); else groups.push({ day, rows: [r] });
  }
  return (
    <>
      <section className="space-y-3 rounded-3xl border border-border bg-card p-5" aria-label={k.mix}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold">{k.mix} <span className="font-normal text-muted-foreground">· {k.events(rows.length)}</span></h2>
          {download}
        </div>
        {rows.length > 0 && (
          <div className="flex h-3 w-full gap-[2px] overflow-hidden rounded-full" role="img" aria-label={CATS.map((c) => `${k.cats[c]} ${counts[c]}`).join(', ')}>
            {CATS.filter((c) => counts[c] > 0).map((c) => <span key={c} title={`${k.cats[c]}: ${counts[c]}`} style={{ flexGrow: counts[c], background: CAT_COLOR[c] }} />)}
          </div>
        )}
        <div className="flex flex-wrap gap-2" role="group" aria-label={s.action}>
          {(['all', ...CATS] as const).map((c) => (
            <button key={c} type="button" aria-pressed={cat === c} onClick={() => setCat(c)} data-testid={`act-chip-${c}`}
              className={cn('inline-flex min-h-9 items-center gap-2 rounded-full border px-3 text-[0.8125rem] font-semibold', cat === c ? 'border-primary bg-tint text-primary' : 'border-border hover:bg-muted/50')}>
              {c !== 'all' && <span className="h-2.5 w-2.5 rounded-full" style={{ background: CAT_COLOR[c] }} aria-hidden />}
              {c === 'all' ? k.all : k.cats[c]}
              <span className="tabular-nums text-muted-foreground">{c === 'all' ? rows.length : counts[c]}</span>
            </button>
          ))}
        </div>
        <details open={openFilters} className="border-t border-border pt-2">
          <summary className="min-h-9 cursor-pointer py-1.5 text-[0.8125rem] font-semibold text-primary">{k.moreFilters}</summary>
          {filters}
        </details>
      </section>

      {shown.length === 0 ? <p className="rounded-3xl border border-border bg-card p-5 text-sm text-muted-foreground">{s.empty}</p> : (
        <div className="space-y-4" data-testid="activity-feed">
          {groups.map((g) => (
            <section key={g.day} className="rounded-3xl border border-border bg-card">
              <h3 className="border-b border-border px-5 py-2.5 text-[0.8125rem] font-bold text-muted-foreground">{g.day} · {g.rows.length}</h3>
              <ul className="divide-y divide-border">
                {g.rows.map((r) => {
                  const c = activityCategory(r.action);
                  const isOpen = open === r.id;
                  return (
                    <li key={r.id} data-testid="activity-row">
                      <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : r.id)}
                        className="grid w-full grid-cols-[3.25rem_auto_minmax(0,1fr)_auto] items-center gap-3 px-5 py-2.5 text-start text-sm hover:bg-muted/40">
                        <span className="tabular-nums text-[0.8125rem] text-muted-foreground">{fmtTime(r.created_at)}</span>
                        <span className="h-2.5 w-2.5 rounded-full" style={{ background: CAT_COLOR[c] }} title={k.cats[c]} aria-hidden />
                        <span className="min-w-0 truncate">
                          <span className="font-semibold">{(r.user_email.split('@')[0] ?? '').toUpperCase()}</span>
                          <span> {s.actions[r.action as ActivityAction] ?? r.action}</span>
                          {r.result_summary && <span className="text-muted-foreground"> · {r.result_summary}</span>}
                        </span>
                        <span className="flex items-center gap-2 text-[0.8125rem]">
                          {r.ticket_code && <span className="rounded-md bg-muted px-2 py-0.5 font-mono">{r.ticket_code}</span>}
                          {r.customer_id && <span className="hidden text-muted-foreground sm:inline">{r.customer_id}</span>}
                        </span>
                      </button>
                      {isOpen && (
                        <dl className="grid gap-x-4 gap-y-1 bg-muted/30 px-5 py-3 text-[0.8125rem] sm:grid-cols-[8rem_minmax(0,1fr)]">
                          <dt className="text-muted-foreground">{s.role}</dt><dd>{s.roles[r.role] ?? r.role}</dd>
                          <dt className="text-muted-foreground">{s.entered}</dt><dd className="break-all font-mono text-xs">{r.inputs}</dd>
                          <dt className="text-muted-foreground">{s.showed}</dt><dd>{r.result_summary || '—'}</dd>
                          {r.ticket_code && <><dt className="text-muted-foreground">{s.ticket}</dt><dd><Link to="/staff/tickets/$ticketId" params={{ ticketId: r.ticket_code }} className="font-medium text-primary underline">{r.ticket_code}</Link></dd></>}
                        </dl>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
