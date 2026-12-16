import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { ArrowRight, Download } from 'lucide-react';
import { TopBar } from '@/components/ghaf/TopBar';
import { useAppState } from '@/components/ghaf/app-state';
import { StaffTicketList } from '@/components/ghaf/StaffTicketList';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { REVIEW_CUSTOMER_IDS } from '@/lib/review';
import { actorFromViewer, canAssign, sortOldestFirst, ticketsToCsv, type StaffActor, type TicketRow, type TicketType } from '@/lib/staff';
import { assignTicket, getStaffData, listStaff, performTicketAction } from '@/lib/staff.functions';
import { STAFF_STRINGS } from '@/lib/staff-i18n';
import { DESK_STRINGS } from '@/lib/staff-desk-i18n';
import { canOpenMasterData } from '@/lib/master-data';
import { cn } from '@/lib/utils';
import { NO_TICKET_FILTERS, TICKET_CHIPS, TICKET_TYPES, ticketFilters, ticketFilterSearch, type TicketChip, type TicketFilters } from '@/lib/staff-search';
import { BackBar } from './BackBar';
import { StaffInsights } from './StaffInsights';
import { StaffCustomers } from './StaffCustomers';
import { StaffMasterData, type MasterView } from './StaffMasterData';
import { StaffCalendar, waitingCallCount } from './StaffCalendar';

export type StaffTab = 'workspace' | 'tickets' | 'customers' | 'insights' | 'calendar' | 'master';
const TABS: StaffTab[] = ['workspace', 'tickets', 'customers', 'insights', 'calendar', 'master'];

export function chipMatches(chip: TicketChip, t: TicketRow, due: Record<string, number>): boolean {
  if (chip === 'closed') return t.status === 'closed';
  if (t.status === 'closed') return false;
  if (chip === 'due') return (due[t.customer_id] ?? Infinity) < 24;
  if (chip === 'new') return t.status === 'new';
  if (chip === 'approval') return t.status === 'awaiting_compliance' || t.status === 'awaiting_senior';
  if (chip === 'waiting') return t.status === 'waiting_on_customer';
  return true;
}

/** The role's own inbox on My Workspace: what only this person can move on. */
export function roleInbox(actor: StaffActor, tickets: TicketRow[]): TicketRow[] {
  if (actor.role === 'service_officer') return sortOldestFirst(tickets.filter((t) => t.assigned_to === actor.id && t.status === 'returned'));
  if (actor.role === 'compliance_officer') return sortOldestFirst(tickets.filter((t) => t.status === 'awaiting_compliance'));
  return sortOldestFirst(tickets.filter((t) => t.status === 'awaiting_senior' || (t.ticket_type === 'exception' && t.status === 'new')));
}

export function StaffPage({ initialCustomer }: { initialCustomer?: string } = {}) {
  const { lang, viewer } = useAppState();
  const actor = actorFromViewer(viewer);
  if (!actor) return <div className="min-h-screen bg-background"><TopBar /></div>;
  return <StaffDesk actor={actor} lang={lang} initialCustomer={initialCustomer} />;
}

function StaffDesk({ actor, lang, initialCustomer }: { actor: StaffActor; lang: 'en' | 'ar'; initialCustomer: string | undefined }) {
  const s = STAFF_STRINGS[lang];
  const k = DESK_STRINGS[lang];
  const search = getRouteApi('/_authenticated/_staff/staff').useSearch();
  const navigate = useNavigate();
  const showMaster = canOpenMasterData(actor.role);
  const showActivity = actor.role !== 'service_officer';

  const setupView = search.setup === 'rules' || (search.setup === 'approvals' && actor.role === 'senior_compliance_officer') ? search.setup : null;
  const tab: StaffTab = setupView && showMaster ? 'master'
    : search.insights === 'yes' ? 'insights'
    : TABS.includes(search.tab as StaffTab) && (search.tab !== 'master' || showMaster) ? (search.tab as StaffTab)
    : initialCustomer ? 'customers' : 'workspace';
  const masterView: MasterView = (setupView ?? (['types', 'team'].includes(search.md ?? '') ? search.md : 'types')) as MasterView;

  const go = (next: StaffTab, extra: Record<string, string | undefined> = {}) => { setNotice(''); setActionError(null); void navigate({
    to: '/staff',
    search: (prev) => ({ ...prev, tab: next === 'workspace' ? undefined : next, insights: next === 'insights' ? 'yes' : undefined, setup: undefined, md: undefined, customer: undefined, ...NO_TICKET_FILTERS, ...extra }),
  }); };
  // Back on a page with nothing before it (a shared link): the customer list, or My Workspace.
  const pageAbove = () => void navigate({ to: '/staff', search: tab === 'customers' && initialCustomer ? { tab: 'customers' } : {}, replace: true });
  const openTicket = (code: string) => void saveTyped().then(() => navigate({ to: '/staff/tickets/$ticketId', params: { ticketId: code } }));

  // The list's filters live in the address, so Back from a ticket returns to the same list.
  const { chip, onlyMine, type: typeFilter, customer: customerFilter, q: addressQ } = ticketFilters(search);
  const setFilters = (f: Partial<TicketFilters>) => void navigate({ to: '/staff', search: (prev) => ({ ...prev, ...ticketFilterSearch(f) }), replace: true, resetScroll: false });
  // Typing filters at once; the address follows when the typing stops.
  const [q, setQ] = useState(addressQ);
  const typed = useRef(addressQ);
  useEffect(() => { if (addressQ !== typed.current) { typed.current = addressQ; setQ(addressQ); } }, [addressQ]);
  useEffect(() => {
    if (tab !== 'tickets' || q.trim() === typed.current) return;
    const timer = setTimeout(() => { typed.current = q.trim(); setFilters({ q }); }, 300);
    return () => clearTimeout(timer);
  }, [q, tab]);
  // A ticket can be opened before the typing pause ends: save the words first.
  const saveTyped = () => { if (tab === 'tickets' && q.trim() !== typed.current) { typed.current = q.trim(); return navigate({ to: '/staff', search: (prev) => ({ ...prev, ...ticketFilterSearch({ q }) }), replace: true, resetScroll: false }); } return Promise.resolve(); };
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  const queryClient = useQueryClient();
  const fetchStaff = useServerFn(getStaffData);
  const actFn = useServerFn(performTicketAction);
  const assignFn = useServerFn(assignTicket);
  const staffFn = useServerFn(listStaff);
  const { data, isPending, isError } = useQuery({ queryKey: ['staff_data'], queryFn: () => fetchStaff(), refetchOnWindowFocus: false });
  const { data: staff = [] } = useQuery({ queryKey: ['staff_list'], queryFn: () => staffFn(), enabled: canAssign(actor) });

  const mutation = useMutation({
    mutationFn: (vars: { ticketId: string }) => actFn({ data: { actorId: actor.id, ticketId: vars.ticketId, action: 'take' } }),
    onSuccess: () => { setActionError(null); void queryClient.invalidateQueries({ queryKey: ['staff_data'] }); },
    onError: (err) => setActionError(err instanceof Error ? err.message : s.flags.error),
  });
  const assign = useMutation({
    mutationFn: (vars: { ticketId: string; assignee: string }) => assignFn({ data: vars }),
    onSuccess: (r, vars) => { setActionError(null); setNotice(k.tk.assignedOk(r.ticket.ticket_code, vars.assignee)); void queryClient.invalidateQueries({ queryKey: ['staff_data'] }); },
    onError: (err) => setActionError(err instanceof Error ? err.message : s.flags.error),
  });

  const tickets = data?.tickets ?? [];
  const customerNames = data?.customerNames ?? {};
  const due = useMemo(() => Object.fromEntries((data?.dueSoon ?? []).map((d) => [d.customer_id, d.hours_left])), [data?.dueSoon]);
  const mine = useMemo(() => sortOldestFirst(tickets.filter((t) => t.assigned_to === actor.id && t.status !== 'closed')), [tickets, actor.id]);
  const inbox = useMemo(() => roleInbox(actor, tickets), [actor, tickets]);
  const chipCount = (c: TicketChip) => tickets.filter((t) => chipMatches(c, t, due) && (!onlyMine || t.assigned_to === actor.id)).length;

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const rows = tickets.filter((t) => {
      if (!chipMatches(chip, t, due)) return false;
      if (onlyMine && t.assigned_to !== actor.id) return false;
      if (typeFilter !== 'all' && t.ticket_type !== typeFilter) return false;
      if (customerFilter !== 'all' && t.customer_id !== customerFilter) return false;
      return !needle || `${t.ticket_code} ${t.customer_id} ${customerNames[t.customer_id] ?? ''} ${t.document_code ?? ''}`.toLowerCase().includes(needle);
    });
    return chip === 'due' ? [...rows].sort((a, b) => (due[a.customer_id] ?? 0) - (due[b.customer_id] ?? 0)) : sortOldestFirst(rows);
  }, [tickets, chip, onlyMine, typeFilter, customerFilter, q, due, customerNames, actor.id]);

  const listProps = {
    actor, s, lang, customerNames, docTypes: data?.docTypes ?? {}, due,
    busyId: mutation.isPending ? (mutation.variables?.ticketId ?? null) : null,
    onTake: (ticketId: string) => mutation.mutate({ ticketId }),
    onOpen: openTicket,
    ...(canAssign(actor) ? { assign: { staff, busyId: assign.isPending ? (assign.variables?.ticketId ?? null) : null, onAssign: (ticketId: string, assignee: string) => assign.mutate({ ticketId, assignee }) } } : {}),
  };

  const onDownloadCsv = () => {
    const blob = new Blob([ticketsToCsv(visible)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `ghaf-staff-tickets-${actor.id.toLowerCase()}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  const dueCount = tickets.filter((t) => chipMatches('due', t, due)).length;
  const lateCount = (data?.dueSoon ?? []).filter((d) => d.hours_left < 0).length;
  const newCount = tickets.filter((t) => t.status === 'new' && (actor.role !== 'service_officer' || t.ticket_type !== 'exception')).length;
  const tile = (label: string, value: number, foot: string, onClick: () => void, tone?: string) => (
    <button type="button" onClick={onClick} className="min-w-0 space-y-1 rounded-3xl border border-border bg-card p-5 text-start hover:border-primary/50 hover:bg-tint/40">
      <p className="text-[0.8125rem] font-medium text-muted-foreground">{label}</p>
      <p className="text-3xl font-extrabold tabular-nums">{value}</p>
      <p className={cn('text-[0.75rem] text-muted-foreground', tone)}>{foot}</p>
    </button>
  );
  const seeTickets = (c: TicketChip, my = false) => go('tickets', ticketFilterSearch({ chip: c, onlyMine: my }));
  const loading = isPending ? <div className="space-y-3" aria-busy="true" aria-label={s.flags.loading}><Skeleton className="h-24 w-full rounded-3xl" /><Skeleton className="h-24 w-full rounded-3xl" /></div>
    : isError ? <div role="alert" className="rounded-3xl border border-border bg-card p-8 text-center text-sm text-destructive">{s.flags.error}</div> : null;

  const navItem = (key: StaffTab, label: string, badge?: string) => (
    <button key={key} type="button" onClick={() => go(key)} aria-current={tab === key ? 'page' : undefined}
      className={cn('-mb-px inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-4 text-sm font-semibold', tab === key ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground')}>
      {label}
      {badge && <span className="rounded-full bg-lime px-2 py-0.5 text-[0.6875rem] font-bold text-lime-foreground">{badge}</span>}
    </button>
  );
  const callsWaiting = waitingCallCount(data?.tickets ?? []);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <TopBar />
      <main className="mx-auto max-w-[90rem] space-y-5 px-4 py-6 md:px-6">
        <header className="space-y-1">
          <h1 className="text-3xl font-extrabold tracking-tight">{s.heading}</h1>
          <p className="text-sm font-medium text-primary" data-testid="working-as-line">{s.workingLine(actor.id, s.roles[actor.role])}</p>
        </header>

        <nav className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-border" aria-label="Staff views">
          {navItem('workspace', k.tabs.workspace)}
          {navItem('tickets', k.tabs.tickets)}
          {navItem('customers', k.tabs.customers)}
          {navItem('insights', k.tabs.insights)}
          {navItem('calendar', k.tabs.calendar, callsWaiting ? k.cal.toConfirm(callsWaiting) : undefined)}
          {showActivity && <Link to="/staff/activity-log" className="-mb-px inline-flex min-h-11 shrink-0 items-center whitespace-nowrap border-b-2 border-transparent px-4 text-sm font-semibold text-muted-foreground hover:text-foreground" data-testid="activity-log-link">{k.tabs.activity}</Link>}
          {showMaster && navItem('master', k.tabs.master)}
        </nav>

        {tab !== 'workspace' && (
          <BackBar spaced={false} onBack={pageAbove} trail={[k.tabs.workspace, k.tabs[tab], ...(tab === 'customers' && initialCustomer ? [initialCustomer] : [])]} />
        )}

        {actionError && <p role="alert" className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{actionError}</p>}
        {notice && !actionError && <p role="status" className="rounded-2xl bg-success/15 px-4 py-3 text-sm font-medium text-success">{notice}</p>}

        {tab === 'workspace' && (
          <div className="space-y-5" data-testid="workspace">
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {tile(k.ws.mine, mine.length, k.ws.mineFoot(actor.id), () => seeTickets('open', true))}
              {tile(k.ws.newT, newCount, k.ws.newFoot, () => seeTickets('new'))}
              {tile(k.ws.due, dueCount, k.ws.dueFoot(lateCount), () => seeTickets('due'), lateCount ? 'font-semibold text-destructive' : undefined)}
              {tile(k.ws.inbox[actor.role], inbox.length, k.ws.inboxFoot[actor.role], () => seeTickets(actor.role === 'service_officer' ? 'open' : 'approval', actor.role === 'service_officer'))}
            </section>
            {loading ?? (
              <>
                <section className="space-y-3">
                  <div className="flex flex-wrap items-end justify-between gap-2">
                    <div><h2 className="text-lg font-bold">{k.ws.inboxTitle[actor.role]}</h2><p className="text-[0.8125rem] text-muted-foreground">{k.ws.oldest}</p></div>
                    {inbox.length > 6 && <Button variant="ghost" className="min-h-10 rounded-full" onClick={() => seeTickets(actor.role === 'service_officer' ? 'open' : 'approval', actor.role === 'service_officer')}>{k.ws.seeAll}<ArrowRight className="size-4 rtl:rotate-180" /></Button>}
                  </div>
                  {inbox.length ? <StaffTicketList {...listProps} tickets={inbox.slice(0, 6)} /> : <p className="rounded-3xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">{k.ws.empty}</p>}
                </section>
                <section className="space-y-3">
                  <div className="flex flex-wrap items-end justify-between gap-2">
                    <div><h2 className="text-lg font-bold">{k.ws.myTickets}</h2><p className="text-[0.8125rem] text-muted-foreground">{k.ws.myTicketsSub(actor.id)}</p></div>
                    {mine.length > 6 && <Button variant="ghost" className="min-h-10 rounded-full" onClick={() => seeTickets('open', true)}>{k.ws.seeAll}<ArrowRight className="size-4 rtl:rotate-180" /></Button>}
                  </div>
                  {mine.length ? <StaffTicketList {...listProps} tickets={mine.slice(0, 6)} /> : <p className="rounded-3xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">{k.ws.emptyMine}</p>}
                </section>
              </>
            )}
          </div>
        )}

        {tab === 'tickets' && (
          <div className="space-y-4" data-testid="tickets-tab">
            <section className="space-y-3 rounded-3xl border border-border bg-card p-4">
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label={k.tabs.tickets}>
                {TICKET_CHIPS.map((c) => (
                  <button key={c} type="button" aria-pressed={chip === c} onClick={() => setFilters({ chip: c })} data-testid={`chip-${c}`}
                    className={cn('inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-sm font-semibold',
                      chip === c ? 'border-primary bg-primary text-primary-foreground' : 'border-border hover:bg-tint/60',
                      c === 'due' && chip !== c && dueCount > 0 && 'border-warning/70')}>
                    {k.tk.chips[c]}
                    <span className={cn('rounded-full px-2 py-0.5 text-[0.75rem] tabular-nums', chip === c ? 'bg-primary-foreground/20' : 'bg-muted')}>{chipCount(c)}</span>
                  </button>
                ))}
                <label className="ms-auto inline-flex min-h-10 cursor-pointer items-center gap-2 text-sm font-medium">
                  <input type="checkbox" className="size-4" checked={onlyMine} onChange={(e) => setFilters({ onlyMine: e.target.checked })} />{k.tk.onlyMine}
                </label>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={s.filters.search} aria-label={s.filters.search}
                  className="min-h-11 min-w-[12rem] flex-1 rounded-full border border-border bg-background px-4 py-2 text-sm" />
                <select aria-label={s.cols.type} value={typeFilter} onChange={(e) => setFilters({ type: e.target.value as 'all' | TicketType })} className="min-h-11 rounded-full border border-border bg-background px-3 py-2 text-sm">
                  <option value="all">{s.filters.allTypes}</option>
                  {TICKET_TYPES.map((tp) => <option key={tp} value={tp}>{s.types[tp]}</option>)}
                </select>
                <select aria-label={s.cols.customer} value={customerFilter} onChange={(e) => setFilters({ customer: e.target.value })} className="min-h-11 max-w-[16rem] rounded-full border border-border bg-background px-3 py-2 text-sm">
                  <option value="all">{s.filters.allCustomers}</option>
                  {(data?.customerIds ?? REVIEW_CUSTOMER_IDS).map((id) => <option key={id} value={id}>{customerNames[id] ? `${customerNames[id]} · ${id}` : id}</option>)}
                </select>
                <Button type="button" variant="outline" onClick={onDownloadCsv} className="min-h-11 rounded-full"><Download className="h-4 w-4" />{s.actions.downloadCsv}</Button>
              </div>
              <p className="text-[0.8125rem] text-muted-foreground" aria-live="polite">{k.tk.count(visible.length)}{chip === 'due' && ` · ${s.dueSoon.sub}`}</p>
            </section>
            {loading ?? <StaffTicketList {...listProps} tickets={visible} />}
          </div>
        )}

        {tab === 'customers' && (
          <StaffCustomers actor={actor} s={s} onOpenHistory={openTicket} customer={initialCustomer}
            onCustomer={(id) => go('customers', { customer: id })} />
        )}

        {tab === 'calendar' && <StaffCalendar actor={actor} lang={lang} />}
        {tab === 'insights' && <StaffInsights />}

        {tab === 'master' && showMaster && (
          <StaffMasterData actor={actor} view={masterView}
            onView={(v) => go('master', v === 'rules' || v === 'approvals' ? { setup: v } : { md: v })} />
        )}
      </main>
    </div>
  );
}
