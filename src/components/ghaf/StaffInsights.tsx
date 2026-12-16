import { useEffect, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { Download, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useAppState } from './app-state';
import { INSIGHTS_STRINGS } from '@/lib/insights-i18n';
import { STAFF_STRINGS } from '@/lib/staff-i18n';
import { DESK_STRINGS } from '@/lib/staff-desk-i18n';
import { insightsQueryOptions } from '@/lib/insights-query';
import { getTicketTrends } from '@/lib/insights.functions';
import { downloadInsightsCsv, HEAT_HOURS, insightsCsv, INSIGHTS_FIRST_DAY, insightsFromSearch, rangeProblem, ratioPercent, TREND_TYPES, type InsightsRow } from '@/lib/insights';
import { docName } from '@/lib/documents-i18n';
import { ChartCard, Donut, HBars, HeatMap, Legend, StackedBars, VBars } from './charts';

const SERIES_COLOR = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-4)'];
const control = 'min-h-11 w-full min-w-0 rounded-xl border border-border bg-background px-3 py-2 text-sm';

export function StaffInsights() {
  const { lang } = useAppState();
  const s = INSIGHTS_STRINGS[lang]; const staff = STAFF_STRINGS[lang]; const k = DESK_STRINGS[lang].ins;
  const search = getRouteApi('/_authenticated/_staff/staff').useSearch();
  const navigate = useNavigate({ from: '/staff' });
  const { filters, typed } = insightsFromSearch(search, new Date().toISOString());
  const query = useQuery({ ...insightsQueryOptions(filters), placeholderData: keepPreviousData });
  const trendsFn = useServerFn(getTicketTrends);
  const trends = useQuery({ queryKey: ['ticket_trends', filters], queryFn: () => trendsFn({ data: filters }), placeholderData: keepPreviousData });
  // What is in the date fields. Only a range that works reaches the address and the charts.
  const [dates, setDates] = useState(typed);
  useEffect(() => setDates(typed), [typed.from, typed.to]);
  const problem = rangeProblem(dates.from, dates.to);
  const setDay = (key: 'from' | 'to', value: string) => {
    const next = { ...dates, [key]: value };
    setDates(next);
    if (!rangeProblem(next.from, next.to)) void navigate({ search: (prev) => ({ ...prev, insightsFrom: next.from, insightsTo: next.to }), replace: true, resetScroll: false });
  };
  const update = (key: 'insightsDoc' | 'insightsType', value: string) => void navigate({ search: (prev) => ({ ...prev, [key]: value || undefined }), replace: true, resetScroll: false });
  const busy = query.isFetching || trends.isFetching;
  const refresh = () => { void query.refetch(); void trends.refetch(); };
  const clock = (ms: number) => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'Asia/Dubai' }).format(new Date(ms));
  const shortDate = (iso: string) => new Intl.DateTimeFormat(lang === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));
  const d = query.data;
  if (!d) {
    return query.isError
      ? <div role="alert" className="space-y-3 rounded-3xl border border-border bg-card p-8 text-center text-sm"><p className="text-destructive">{s.error}</p><Button variant="outline" className="min-h-11 rounded-full" onClick={refresh}>{s.refresh}</Button></div>
      : <div className="space-y-3" aria-busy="true" aria-label={s.loading}><Skeleton className="h-40 w-full rounded-3xl" /><Skeleton className="h-48 w-full rounded-3xl" /></div>;
  }
  const num = (n: number) => new Intl.NumberFormat('en-GB', { maximumFractionDigits: 1 }).format(n);
  const pct = (r: { n: number; d: number }) => ratioPercent(r.n, r.d);
  const tableLabels = { tableLabel: k.table, chartLabel: k.chart };
  const pad = (keys: string[], rows: InsightsRow[]) => keys.map((key) => rows.find((r) => r.key === key) ?? { key, value: 0 });
  const delta = (now: number | null, base: number | null, lowerIsBetter: boolean) => {
    if (now === null || base === null) return null;
    const diff = now - base; const good = lowerIsBetter ? diff <= 0 : diff >= 0;
    return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[0.75rem] font-bold ${good ? 'bg-success/15 text-success' : 'bg-destructive/15 text-destructive'}`}>{diff > 0 ? '▲' : diff < 0 ? '▼' : '•'} {num(Math.abs(diff))} {k.pts}</span>;
  };

  // Status groups for the donut: five groups, closed in a neutral grey.
  const st = (keys: string[]) => (trends.data?.statuses ?? []).filter((r) => keys.includes(r.key)).reduce((a, r) => a + r.value, 0);
  const groups = [
    { label: k.groups.new, value: st(['new']), color: 'var(--viz-3)' },
    { label: k.groups.working, value: st(['in_progress', 'returned']), color: 'var(--viz-1)' },
    { label: k.groups.waiting, value: st(['waiting_on_customer']), color: 'var(--viz-2)' },
    { label: k.groups.approval, value: st(['awaiting_compliance', 'awaiting_senior']), color: 'var(--viz-4)' },
    { label: k.groups.closed, value: st(['closed']), color: 'var(--muted-foreground)' },
  ];
  const groupTotal = groups.reduce((a, g) => a + g.value, 0);
  const ages = pad(['0–1', '2–3', '4–7', '8+'], d.ages).map((r) => ({ label: `${r.key} ${k.days}`, value: r.value, color: r.key === '8+' ? 'var(--viz-late)' : 'var(--viz-1)' }));
  const reasons = pad(['type', 'readable', 'valid', 'matches', 'language', 'other'], d.reasons).map((r) => ({ label: s.checks[r.key as keyof typeof s.checks] ?? r.key, value: r.value }));
  const docs = d.documents.filter((r) => r.value > 0).sort((a, b) => b.value - a.value).slice(0, 6).map((r) => ({ label: `${r.key} · ${docName(r.key, null, lang)}`, value: r.value }));
  const t = trends.data;
  const weekLabels = (t?.weeks ?? []).map((w) => new Intl.DateTimeFormat(lang === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${w.start}T00:00:00Z`)));
  const shownTypes = TREND_TYPES.filter((ty) => !filters.type || ty === filters.type);
  const series = shownTypes.map((ty) => ({ label: staff.types[ty], color: SERIES_COLOR[TREND_TYPES.indexOf(ty)]!, values: (t?.weeks ?? []).map((w) => w.counts[ty]) }));

  const heldBase = pct(d.baseline.held), askedBase = pct(d.baseline.asked), askedNow = pct(d.now.asked), agreeBase = pct(d.baseline.agreement), agreeNow = pct(d.now.agreement);
  const ratio = (r: { n: number; d: number }) => (r.d ? `${num(r.n)} ${s.of} ${num(r.d)}` : s.notData);
  const kpi = 'min-w-0 space-y-1.5 rounded-3xl border border-border bg-card p-5';

  return (
    <div className="space-y-4" data-testid="staff-insights" aria-busy={busy}>
      <section className="space-y-4 rounded-3xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><h1 className="text-2xl font-extrabold">{s.title}</h1><p className="mt-1 text-sm text-muted-foreground">{s.sub}</p></div>
          <div className="flex flex-wrap items-center gap-2">
            <p role="status" className="text-[0.8125rem] tabular-nums text-muted-foreground" data-testid="insights-updated">{busy ? s.updating : s.updated(clock(query.dataUpdatedAt))}</p>
            <Button variant="outline" className="min-h-11 rounded-full" onClick={refresh} disabled={busy}><RefreshCw className={`size-4 shrink-0 ${busy ? 'animate-spin' : ''}`} />{s.refresh}</Button>
            <Button variant="outline" className="min-h-11 rounded-full" onClick={() => downloadInsightsCsv(insightsCsv([...(trends.data?.statuses ?? []).map((r) => ({ label: staff.statuses[r.key as keyof typeof staff.statuses] ?? r.key, value: r.value })), ...d.reasons.map((r) => ({ label: r.key, value: r.value })), ...d.documents.map((r) => ({ label: r.key, value: r.value }))], d.filters), 'ghaf-insights.csv')}><Download className="size-4 shrink-0" />{s.csv}</Button>
          </div>
        </div>
        {(query.isError || trends.isError) && <p role="alert" className="text-sm text-destructive">{s.error}</p>}
        <div className="grid items-start gap-3 sm:grid-cols-2 md:grid-cols-4">
          {(['from', 'to'] as const).map((key) => (
            <div key={key} className="space-y-1">
              <label className="block space-y-1 text-sm">{s[key]}<input aria-label={s[key]} type="date" className={`${control} ${problem ? 'border-destructive' : ''}`} value={dates[key]} min={INSIGHTS_FIRST_DAY}
                aria-invalid={Boolean(problem)} aria-describedby={problem ? 'insights-date-problem' : undefined} onChange={(e) => setDay(key, e.target.value)} /></label>
              {key === 'from' && problem && <p id="insights-date-problem" role="alert" className="text-[0.8125rem] font-medium text-destructive">{problem === 'order' ? s.badOrder : s.badDay} {s.stillShown(shortDate(d.filters.from), shortDate(d.filters.to))}</p>}
            </div>
          ))}
          <label className="space-y-1 text-sm">{s.document}<select aria-label={s.document} className={control} value={filters.document} onChange={(e) => update('insightsDoc', e.target.value)}><option value="">{s.all}</option>{d.documentCodes.map((code) => <option key={code}>{code}</option>)}</select></label>
          <label className="space-y-1 text-sm">{s.type}<select aria-label={s.type} className={control} value={filters.type} onChange={(e) => update('insightsType', e.target.value)}><option value="">{s.all}</option>{Object.entries(staff.types).map(([key, value]) => <option key={key} value={key}>{value}</option>)}</select></label>
        </div>
        <p className="text-[0.8125rem] text-muted-foreground">{s.fixed}</p>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <section className={kpi} aria-label={k.heldTitle}>
          <p className="text-[0.8125rem] font-medium text-muted-foreground">{k.heldTitle}</p>
          <p className="text-3xl font-extrabold tabular-nums">{heldBase ?? '—'}{heldBase !== null && <span className="text-base font-semibold text-muted-foreground">%</span>}</p>
          <p className="text-[0.75rem] text-muted-foreground">{k.baseline}: <strong data-testid="held-baseline">{ratio(d.baseline.held)}</strong></p>
          <p className="text-[0.8125rem] font-semibold text-success">{k.heldNow(d.now.blocked)}<span className="sr-only" data-testid="blocked-count">{num(d.now.blocked)}</span></p>
        </section>
        <section className={kpi} aria-label={k.askedTitle}>
          <p className="text-[0.8125rem] font-medium text-muted-foreground">{k.askedTitle}</p>
          <p className="text-3xl font-extrabold tabular-nums">{askedNow ?? '—'}{askedNow !== null && <span className="text-base font-semibold text-muted-foreground">%</span>}</p>
          <p className="flex flex-wrap items-center gap-1.5 text-[0.75rem] text-muted-foreground">{delta(askedNow, askedBase, true)}<span>{k.baseline}: <strong data-testid="asked-baseline">{ratio(d.baseline.asked)}</strong></span></p>
        </section>
        <section className={kpi} aria-label={k.agreeTitle}>
          <p className="text-[0.8125rem] font-medium text-muted-foreground">{k.agreeTitle}</p>
          <p className="text-3xl font-extrabold tabular-nums">{agreeNow ?? '—'}{agreeNow !== null && <span className="text-base font-semibold text-muted-foreground">%</span>}</p>
          <p className="flex flex-wrap items-center gap-1.5 text-[0.75rem] text-muted-foreground">{delta(agreeNow, agreeBase, false)}<span>{k.baseline}: <strong data-testid="agreement-baseline">{ratio(d.baseline.agreement)}</strong></span></p>
        </section>
        <section className={kpi} aria-label={k.medianTitle}>
          <p className="text-[0.8125rem] font-medium text-muted-foreground">{k.medianTitle}</p>
          <p className="text-3xl font-extrabold tabular-nums">{d.medianDays === null ? '—' : num(d.medianDays)}{d.medianDays !== null && <span className="text-base font-semibold text-muted-foreground"> {k.days}</span>}</p>
          <p className="text-[0.75rem] text-muted-foreground">{k.oldest}: {d.oldest ? <Link className="font-semibold text-primary underline" to="/staff/tickets/$ticketId" params={{ ticketId: d.oldest.code }}>{d.oldest.code} · {d.oldest.days} {k.days}</Link> : k.noData}</p>
        </section>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <ChartCard className="xl:col-span-2" title={k.week} sub={k.weekSub} {...tableLabels} legend={<Legend items={series.map((x) => ({ label: x.label, color: x.color }))} />}
          table={{ head: ['', ...series.map((x) => x.label)], rows: weekLabels.map((w, i) => [w, ...series.map((x) => x.values[i] ?? 0)]) }}>
          {trends.isPending ? <div className="h-56 animate-pulse rounded-2xl bg-muted" /> : <StackedBars labels={weekLabels} series={series} empty={k.noData} />}
        </ChartCard>
        <ChartCard title={k.donut} sub={k.donutSub} {...tableLabels} legend={<Legend items={groups.map((g) => ({ label: g.label, color: g.color, value: g.value }))} />}
          table={{ head: ['', k.total], rows: groups.map((g) => [g.label, g.value]) }}>
          <Donut items={groups} center={String(groupTotal)} centerLabel={k.total} empty={k.noData} />
        </ChartCard>
        <ChartCard className="xl:col-span-2" title={k.heat} sub={k.heatSub} {...tableLabels}
          table={{ head: ['', ...HEAT_HOURS], rows: k.weekdays.map((day, i) => [day, ...(t?.heat[i] ?? HEAT_HOURS.map(() => 0))]) }}>
          {trends.isPending ? <div className="h-56 animate-pulse rounded-2xl bg-muted" /> : <HeatMap rows={k.weekdays} cols={[...HEAT_HOURS]} values={t?.heat ?? []} fewer={k.fewer} more={k.more} />}
        </ChartCard>
        <ChartCard title={k.age} sub={k.ageSub} {...tableLabels} table={{ head: ['', k.total], rows: ages.map((a) => [a.label, a.value]) }}>
          <VBars items={ages} empty={k.noData} />
        </ChartCard>
        <ChartCard title={k.reasons} sub={k.reasonsSub} {...tableLabels} table={{ head: ['', k.total], rows: reasons.map((r) => [r.label, r.value]) }}>
          <HBars items={reasons} empty={k.noData} />
        </ChartCard>
        <ChartCard title={k.docs} sub={k.docsSub} {...tableLabels} table={{ head: ['', k.total], rows: docs.map((r) => [r.label, r.value]) }}>
          <HBars items={docs} empty={k.noData} />
        </ChartCard>
        <ChartCard title={k.closedBy} sub={k.closedBySub} {...tableLabels} table={{ head: ['', k.total], rows: (t?.closedBy ?? []).map((r) => [r.id, r.value]) }}>
          <HBars items={(t?.closedBy ?? []).map((r) => ({ label: r.id, value: r.value }))} empty={k.noData} />
        </ChartCard>
      </div>

      <section className="space-y-3 rounded-3xl border border-border bg-card p-5" aria-label={s.fair}>
        <h2 className="text-base font-bold">{s.fair}</h2>
        <p className="text-[0.8125rem] text-muted-foreground">{s.fairNote}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {(['en', 'ar'] as const).map((key) => {
            const r = d.languages.find((l) => l.key === key);
            return (
              <div key={key} className="space-y-1 rounded-2xl border border-border p-4 text-sm">
                <h3 className="font-bold">{key === 'en' ? s.english : s.arabic}</h3>
                <p>{s.total}: <strong className="tabular-nums">{r?.total ?? 0}</strong></p>
{r?.total
                  ? <p>{s.fix}: <strong className="tabular-nums">{ratioPercent(r.fix, r.total)}%</strong> · {s.person}: <strong className="tabular-nums">{ratioPercent(r.person, r.total)}%</strong></p>
                  : <p className="text-muted-foreground">{s.noTickets}</p>}
              </div>
            );
          })}
        </div>
      </section>

      <details className="rounded-3xl border border-border bg-card p-5">
        <summary className="cursor-pointer text-sm font-semibold">{k.moreMeasures}</summary>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2 xl:grid-cols-3">
          <div className="rounded-2xl border border-border p-4"><dt className="text-muted-foreground">{s.returns}</dt><dd className="mt-1 text-xl font-bold tabular-nums">{d.now.returns.d ? `${ratioPercent(d.now.returns.n, d.now.returns.d)}%` : s.noTickets}</dd></div>
          <div className="rounded-2xl border border-border p-4"><dt className="text-muted-foreground">{s.shared}</dt><dd className="mt-1 text-xl font-bold tabular-nums">{num(d.sharedUploads)}</dd></div>
          <div className="rounded-2xl border border-border p-4"><dt className="text-muted-foreground">{s.baselineReasons}</dt><dd className="mt-1 space-y-0.5">{d.baselineReasons.length === 0 && s.notData}{[...d.baselineReasons].sort((a, b) => b.value - a.value).map((r) => <p key={r.key}>{s.baselineReasonLabels[r.key as keyof typeof s.baselineReasonLabels] ?? r.key}: <strong className="tabular-nums">{num(r.value)}</strong></p>)}</dd></div>
        </dl>
        <p className="mt-3 text-[0.75rem] text-muted-foreground">{s.source}: tickets, ticket_history, document_check_log, document_requests, periodic_review, document_uploads</p>
      </details>
    </div>
  );
}
