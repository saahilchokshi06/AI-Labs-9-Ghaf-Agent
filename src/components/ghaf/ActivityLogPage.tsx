import { useState, type FormEvent } from 'react';
import { useMutation, useSuspenseQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { Download } from 'lucide-react';
import { TopBar } from '@/components/ghaf/TopBar';
import { useAppState } from '@/components/ghaf/app-state';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ACTIVITY_ACTIONS, type ActivityAction } from '@/lib/activity';
import { downloadActivityLog } from '@/lib/activity.functions';
import { ACTIVITY_STRINGS } from '@/lib/activity-i18n';
import { activityQueryOptions, toFilters, type ActivitySearch } from '@/lib/activity-query';
import { downloadInsightsCsv } from '@/lib/insights';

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

  const apply = (e: FormEvent) => {
    e.preventDefault();
    const clean = Object.fromEntries(Object.entries(draft).filter(([, v]) => v));
    void navigate({ to: '/staff/activity-log', search: clean });
  };
  const fmt = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB', { dateStyle: 'medium', timeStyle: 'medium', timeZone: 'Asia/Dubai' });

  return (
    <div className="min-h-screen bg-background text-foreground">
      <TopBar />
      <main className="mx-auto max-w-[90rem] space-y-6 px-4 py-6 md:px-6">
        <Link to="/staff" className="text-sm font-medium text-primary underline-offset-4 hover:underline">{s.back}</Link>
        <h1 className="text-3xl font-extrabold tracking-tight">{s.title}</h1>
        {!data.allowed ? (
          <section role="alert" className="rounded-3xl border border-destructive/40 bg-destructive/10 p-5">
            <h2 className="text-xl font-bold">{s.notAllowed}</h2>
            <p className="mt-2 text-sm">{s.notAllowedBody}</p>
          </section>
        ) : (
          <>
            <form onSubmit={apply} className="grid gap-3 rounded-3xl border border-border bg-card p-5 sm:grid-cols-2 lg:grid-cols-6 lg:items-end">
              <div className="space-y-1"><Label htmlFor="al-from">{s.from}</Label><Input id="al-from" type="date" value={draft.from} onChange={e => setDraft({ ...draft, from: e.target.value })} /></div>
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
              <div className="flex flex-wrap gap-2">
                <Button type="submit" className="min-h-11">{s.apply}</Button>
                <Button type="button" variant="outline" className="min-h-11" onClick={() => { setDraft({ from: '', to: '', user: '', role: '', action: '' }); void navigate({ to: '/staff/activity-log', search: {} }); }}>{s.clear}</Button>
              </div>
            </form>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">{s.shown(data.rows.length)}</p>
              <Button type="button" variant="outline" className="min-h-11" disabled={csv.isPending} onClick={() => csv.mutate()}><Download className="me-2 size-4" aria-hidden />{s.download}</Button>
            </div>
            {data.rows.length === 0 ? <p className="rounded-3xl border border-border bg-card p-5">{s.empty}</p> : (
              <div className="overflow-x-auto rounded-3xl border border-border bg-card">
                <table className="w-full text-start text-sm">
                  <thead className="bg-muted/50 text-start"><tr>{[s.time, s.user, s.role, s.action, s.entered, s.showed, s.ticket, s.customer].map(h => <th key={h} scope="col" className="px-3 py-2 text-start font-semibold">{h}</th>)}</tr></thead>
                  <tbody>
                    {data.rows.map(r => (
                      <tr key={r.id} className="border-t border-border align-top">
                        <td className="px-3 py-2 whitespace-nowrap">{fmt.format(new Date(r.created_at))}</td>
                        <td className="px-3 py-2">{r.user_email}</td>
                        <td className="px-3 py-2">{s.roles[r.role] ?? r.role}</td>
                        <td className="px-3 py-2">{s.actions[r.action as ActivityAction] ?? r.action}</td>
                        <td className="px-3 py-2 font-mono text-xs">{r.inputs}</td>
                        <td className="px-3 py-2">{r.result_summary}</td>
                        <td className="px-3 py-2">{r.ticket_code ? <Link to="/staff/tickets/$ticketId" params={{ ticketId: r.ticket_code }} className="font-medium text-primary underline">{r.ticket_code}</Link> : '—'}</td>
                        <td className="px-3 py-2">{r.customer_id ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
