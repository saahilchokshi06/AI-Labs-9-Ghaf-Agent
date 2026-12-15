import { Suspense, useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { ACTIVITY_STRINGS } from '@/lib/activity-i18n';
import { useServerFn } from '@tanstack/react-start';
import { Download } from 'lucide-react';
import { TopBar } from '@/components/ghaf/TopBar';
import { useAppState } from '@/components/ghaf/app-state';
import { StaffTicketList } from '@/components/ghaf/StaffTicketList';
import { StaffFindCustomer } from '@/components/ghaf/StaffFindCustomer';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { REVIEW_CUSTOMER_IDS } from '@/lib/review';
import {
  getActor,
  getRoleQueue,
  getRoleTiles,
  sortOldestFirst,
  STAFF_ACTORS,
  ticketsToCsv,
  type FiveChecks,
  type StaffActorId,
  type TicketAction,
  type TicketStatus,
  type TicketType,
} from '@/lib/staff';
import { getStaffData, performTicketAction } from '@/lib/staff.functions';
import { STAFF_STRINGS } from '@/lib/staff-i18n';
import { dueUrgency, formatDueDateTime } from '@/lib/working-hours';
import { cn } from '@/lib/utils';
import { DocumentSetupPanel } from './DocumentSetupPanel';
import { SETUP_STRINGS } from '@/lib/setup-i18n';
import { StaffInsights } from './StaffInsights';
import { INSIGHTS_STRINGS } from '@/lib/insights-i18n';

type StaffTab = 'landing' | 'due_soon' | 'all_tickets' | 'find_customer' | 'why_matters';

export function StaffPage({ initialCustomer }: { initialCustomer?: string } = {}) {
  const { lang, viewer } = useAppState();
  const s = STAFF_STRINGS[lang];
  // The signed-in account decides the role; the server re-checks it on every action.
  const actorId = (STAFF_ACTORS.find((a) => a.id === viewer?.accountId)?.id ?? 'SO-01') as StaffActorId;
  const [localTab, setTabState] = useState<StaffTab>(initialCustomer ? 'find_customer' : 'landing');
  useEffect(()=>{if(initialCustomer) setTabState('find_customer');},[initialCustomer]);
  const setupSearch = getRouteApi('/_authenticated/_staff/staff').useSearch();
  const tab = setupSearch.insights === 'yes' ? 'why_matters' : localTab;
  const setupMode = setupSearch.setup === 'rules' || (setupSearch.setup === 'approvals' && viewer?.role === 'senior_compliance_officer') ? setupSearch.setup : null;
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | TicketStatus>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | TicketType>('all');
  const [customerFilter, setCustomerFilter] = useState<string>('all');
  const navigate = useNavigate();
  const setTab = (next: StaffTab) => { setTabState(next === 'why_matters' ? 'landing' : next); void navigate({ to: '/staff', search: prev => ({...prev, setup: undefined, insights: next === 'why_matters' ? 'yes' : undefined}) }); };
  const openTicket = (code: string) => void navigate({ to: '/staff/tickets/$ticketId', params: { ticketId: code } });
  const [actionError, setActionError] = useState<string | null>(null);

  const actor = getActor(actorId);
  const queryClient = useQueryClient();
  const fetchStaff = useServerFn(getStaffData);
  const actFn = useServerFn(performTicketAction);

  const { data, isPending, isError } = useQuery({
    queryKey: ['staff_data'],
    queryFn: () => fetchStaff(),
    refetchOnWindowFocus: false,
  });

  const mutation = useMutation({
    mutationFn: (vars: { ticketId: string; action: TicketAction; checks?: FiveChecks }) =>
      actFn({ data: { actorId: actor.id, ticketId: vars.ticketId, action: vars.action, ...(vars.checks ? { checks: vars.checks } : {}) } }),
    onSuccess: () => {
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ['staff_data'] });
    },
    onError: (err) => setActionError(err instanceof Error ? err.message : s.flags.error),
  });

  const tickets = data?.tickets ?? [];
  const dueSoon = data?.dueSoon ?? [];
  const customerNames = data?.customerNames ?? {};

  const tiles = useMemo(() => getRoleTiles(actor, tickets), [actor, tickets]);

  const visibleTickets = useMemo(() => {
    const base = tab === 'landing' ? getRoleQueue(actor, tickets) : sortOldestFirst(tickets);
    const q = search.trim().toLowerCase();
    return base.filter((tk) => {
      if (statusFilter !== 'all' && tk.status !== statusFilter) return false;
      if (typeFilter !== 'all' && tk.ticket_type !== typeFilter) return false;
      if (customerFilter !== 'all' && tk.customer_id !== customerFilter) return false;
      if (q && !`${tk.ticket_code} ${tk.customer_id} ${customerNames[tk.customer_id] ?? ''} ${tk.document_code ?? ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [tab, actor, tickets, search, statusFilter, typeFilter, customerFilter, customerNames]);



  const onDownloadCsv = () => {
    const csv = ticketsToCsv(visibleTickets);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ghaf-staff-tickets-${actor.id.toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const tileItems =
    actor.role === 'service_officer'
      ? [
          { label: s.tiles.newCount, value: (tiles as { newCount: number }).newCount },
          { label: s.tiles.myTickets, value: (tiles as { myTickets: number }).myTickets },
          { label: s.tiles.waitingOnCustomer, value: (tiles as { waitingOnCustomer: number }).waitingOnCustomer },
        ]
      : actor.role === 'compliance_officer'
        ? [
            { label: s.tiles.awaitingApproval, value: (tiles as { awaitingApproval: number }).awaitingApproval },
            { label: s.tiles.possibleAlteration, value: (tiles as { possibleAlteration: number }).possibleAlteration },
            { label: s.tiles.closedThisWeek, value: (tiles as { closedThisWeek: number }).closedThisWeek },
          ]
        : [
            { label: s.tiles.exceptionsAwaiting, value: (tiles as { exceptionsAwaiting: number }).exceptionsAwaiting },
            { label: s.tiles.closedThisWeek, value: (tiles as { closedThisWeek: number }).closedThisWeek },
          ];

  const landingLabel = s.tabs[actor.landingTab];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <TopBar />
      <main className="mx-auto max-w-[90rem] space-y-6 px-4 py-6 md:px-6">
        <section className="rounded-3xl border border-border bg-card p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h1 className="text-3xl font-extrabold tracking-tight">{s.heading}</h1>
          </div>
          <p className="text-sm font-medium text-primary" data-testid="working-as-line">
            {s.workingLine(actor.id, s.roles[actor.role])}
          </p>
        </section>

        <nav className="flex flex-wrap gap-2" aria-label="Staff views">
          {([
            ['landing', landingLabel],
            ['due_soon', s.tabs.due_soon],
            ['all_tickets', s.tabs.all_tickets],
            ['find_customer', s.tabs.find_customer],
            ['why_matters', INSIGHTS_STRINGS[lang].title],
          ] as const).map(([key, label]) => (
            <Button
              key={key}
              type="button"
              variant={!setupMode && tab === key ? 'default' : 'outline'}
              onClick={() => setTab(key)}
              aria-current={!setupMode && tab === key ? 'page' : undefined}
              className="min-h-11 rounded-full"
            >
              {label}
            </Button>
          ))}
          <Button asChild variant="outline" className="min-h-11 rounded-full"><Link to="/staff/activity-log">{ACTIVITY_STRINGS[lang].title}</Link></Button>
          <Button type="button" variant={setupMode === "rules" ? "default" : "outline"} className="rounded-full" onClick={() => void navigate({ to: "/staff", search: prev => ({...prev,setup:"rules"}) })}>{SETUP_STRINGS[lang].title}</Button>
          {actor.role === "senior_compliance_officer" && <Button type="button" variant={setupMode === "approvals" ? "default" : "outline"} className="rounded-full" onClick={() => void navigate({ to: "/staff", search: prev => ({...prev,setup:"approvals"}) })}>{SETUP_STRINGS[lang].approvals}</Button>}
        </nav>

        {setupMode && <DocumentSetupPanel actor={actor} approvals={setupMode === "approvals"} />}

        {actionError && <p role="alert" className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{actionError}</p>}

        {!setupMode && tab === 'landing' && (
          <section className={cn('grid gap-4', tileItems.length === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-3')}>
            {tileItems.map((tile) => (
              <div key={tile.label} className="rounded-3xl border border-border bg-card p-5">
                <p className="text-[0.8125rem] font-semibold text-muted-foreground">{tile.label}</p>
                <p className="mt-2 text-3xl font-extrabold text-primary">{tile.value}</p>
              </div>
            ))}
          </section>
        )}

        {!setupMode && (tab === 'landing' || tab === 'all_tickets') && (
          <>
            <section className="flex flex-wrap items-center gap-3 rounded-3xl border border-border bg-card p-4">
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={s.filters.search}
                aria-label={s.filters.search}
                className="min-h-11 min-w-[12rem] flex-1 rounded-full border border-border bg-background px-4 py-2 text-sm text-foreground"
              />
              <select aria-label={s.cols.status} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as 'all' | TicketStatus)} className="min-h-11 rounded-full border border-border bg-background px-3 py-2 text-sm">
                <option value="all">{s.filters.allStatuses}</option>
                {(Object.keys(s.statuses) as TicketStatus[]).map((st) => (
                  <option key={st} value={st}>{s.statuses[st]}</option>
                ))}
              </select>
              <select aria-label={s.cols.type} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as 'all' | TicketType)} className="min-h-11 rounded-full border border-border bg-background px-3 py-2 text-sm">
                <option value="all">{s.filters.allTypes}</option>
                {(Object.keys(s.types) as TicketType[]).map((tp) => (
                  <option key={tp} value={tp}>{s.types[tp]}</option>
                ))}
              </select>
              <select aria-label={s.cols.customer} value={customerFilter} onChange={(e) => setCustomerFilter(e.target.value)} className="min-h-11 rounded-full border border-border bg-background px-3 py-2 text-sm">
                <option value="all">{s.filters.allCustomers}</option>
                {(data?.customerIds ?? REVIEW_CUSTOMER_IDS).map((id) => (
                  <option key={id} value={id}>{customerNames[id] ? `${customerNames[id]} · ${id}` : id}</option>
                ))}
              </select>
              <Button type="button" variant="outline" onClick={onDownloadCsv} className="min-h-11 rounded-full">
                <Download className="h-4 w-4" />{s.actions.downloadCsv}
              </Button>
            </section>

            {isPending ? (
              <div className="space-y-3" aria-busy="true" aria-label={s.flags.loading}>
                <Skeleton className="h-24 w-full rounded-3xl" />
                <Skeleton className="h-24 w-full rounded-3xl" />
              </div>
            ) : isError ? (
              <div className="rounded-3xl border border-border bg-card p-8 text-center text-sm text-destructive">{s.flags.error}</div>
            ) : (
              <StaffTicketList
                actor={actor}
                tickets={visibleTickets}
                s={s}
                lang={lang}
                customerNames={customerNames}
                docTypes={data?.docTypes ?? {}}
                busyId={mutation.isPending ? (mutation.variables?.ticketId ?? null) : null}
                onTake={(ticketId) => mutation.mutate({ ticketId, action: 'take' })}
                onOpen={openTicket}
              />
            )}
          </>
        )}

        {!setupMode && tab === 'due_soon' && (
          <section className="space-y-4 rounded-3xl border border-border bg-card p-6">
            <div>
              <h2 className="text-xl font-bold">{s.dueSoon.heading}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{s.dueSoon.sub}</p>
            </div>
            {dueSoon.length === 0 ? (
              <p className="text-sm text-muted-foreground">{s.dueSoon.empty}</p>
            ) : (
              <ul className="divide-y divide-border">
                {dueSoon.map((item) => {
                  const urgency = dueUrgency(item.hours_left);
                  return (
                    <li key={item.customer_id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                      <div className="min-w-0">
                        <p className="font-semibold">{item.business_name} · {item.customer_id}</p>
                        <p className="text-[0.8125rem] text-muted-foreground">
                          {s.dueSoon.dueBy(formatDueDateTime(new Date(item.due_at), lang))}
                        </p>
                      </div>
                      <span
                        className={cn(
                          'rounded-full px-3 py-1 text-[0.8125rem] font-semibold',
                          urgency === 'overdue' ? 'bg-destructive/15 text-destructive'
                            : urgency === 'amber' ? 'bg-warning/25 text-warning-foreground dark:text-warning'
                              : 'bg-success/15 text-success',
                        )}
                      >
                        {s.dueSoon.hoursLeft(item.hours_left)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        {!setupMode && tab === 'find_customer' && (
          <StaffFindCustomer actor={actor} s={s} onOpenHistory={openTicket} {...(initialCustomer ? { initialCustomer } : {})} />
        )}

        {!setupMode && tab === 'why_matters' && (
          <Suspense fallback={<Skeleton className="h-48 w-full rounded-3xl" />}><StaffInsights /></Suspense>
        )}
      </main>
    </div>
  );
}