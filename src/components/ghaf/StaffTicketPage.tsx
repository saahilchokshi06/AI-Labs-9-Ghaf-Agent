import { FILE_READING_STRINGS } from '@/lib/file-reading-i18n';
import { StaffFileReading } from './FileReading';
import { ruleText } from '@/lib/rule-text';
import { dubaiDateTime } from '@/lib/review-dates';
import { StaffAskAI } from './StaffAskAI';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { BackBar } from '@/components/ghaf/BackBar';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Check, HelpCircle, Minus, Plus, X } from 'lucide-react';
import { TopBar } from '@/components/ghaf/TopBar';
import { useAppState } from '@/components/ghaf/app-state';
import { closedAt, ownerLabel, shortDay, StatusPill, TypeIcon, WaitingChip } from '@/components/ghaf/StaffTicketList';
import { TicketCallCard } from '@/components/ghaf/TicketCallCard';
import { isCustomerReview, ticketFlow, ticketGuide } from '@/lib/ticket-guide';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { actorFromViewer, assigneeRoleFor, canAssign, canPerformAction } from '@/lib/staff';
import { assignTicket, listStaff, performTicketAction } from '@/lib/staff.functions';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DESK_STRINGS } from '@/lib/staff-desk-i18n';
import { getTicketDetail, releaseTicket, resolveTicket, type PreMark, type TicketDetail } from '@/lib/ticket.functions';
import { getDocumentPreviewForStaff } from '@/lib/documents.functions';
import { asksCustomer, canRelease, messageProblem, messageTemplate, needsNote, outcomesFor, REASONS, type Outcome, type ReasonKey } from '@/lib/resolution';
import { DOCUMENT_GROUPS } from '@/lib/documents';
import { docName } from '@/lib/documents-i18n';
import { STAFF_STRINGS, type StaffStrings } from '@/lib/staff-i18n';
import { TICKET_STRINGS, type TicketStrings } from '@/lib/ticket-i18n';
import { cn } from '@/lib/utils';
import { NOTES_STRINGS } from '@/lib/staff-notes-i18n';
import { StaffNotes, useStaffNotes } from './StaffNotes';

const CHECK_KEYS = ['rightType', 'readable', 'valid', 'matches', 'language'] as const;
const OFFICER_KEY = { rightType: 'right_type', readable: 'readable', valid: 'valid_and_current', matches: 'matches_application', language: 'language' } as const;
/** The five checks: what the officer confirmed first, otherwise what the upload check found. */
function checkMarks(d: TicketDetail): Record<(typeof CHECK_KEYS)[number], PreMark> | null {
  const pc = d.precheck;
  if (!pc) return null;
  return Object.fromEntries(CHECK_KEYS.map((key) => [key, d.ticket.checks[OFFICER_KEY[key]] ? 'pass' : pc[key]])) as Record<(typeof CHECK_KEYS)[number], PreMark>;
}
const officerChecked = (d: TicketDetail) => CHECK_KEYS.every((key) => d.ticket.checks[OFFICER_KEY[key]]);

/** A row of numbered steps, with the ones behind it filled in. */
function Steps({ labels, step, label }: { labels: string[]; step: number; label: string }) {
  return (
    <ol className="flex items-start pt-1" aria-label={label}>
      {labels.map((p, i) => (
        <li key={p} aria-current={i === step ? 'step' : undefined} className="flex min-w-0 flex-1 flex-col items-center gap-1.5 text-center">
          <div className="flex w-full items-center">
            <span className={cn('h-0.5 flex-1', i === 0 ? 'bg-transparent' : i <= step ? 'bg-primary' : 'bg-border')} />
            <span className={cn('grid h-7 w-7 shrink-0 place-items-center rounded-full text-[0.75rem] font-bold',
              i < step ? 'bg-primary text-primary-foreground' : i === step ? 'bg-lime text-foreground ring-2 ring-primary' : 'border border-border bg-background text-muted-foreground')}>
              {i < step ? <Check className="h-3.5 w-3.5" /> : i + 1}
            </span>
            <span className={cn('h-0.5 flex-1', i === labels.length - 1 ? 'bg-transparent' : i < step ? 'bg-primary' : 'bg-border')} />
          </div>
          <span className={cn('px-0.5 text-[0.75rem]', i === step ? 'font-semibold text-primary' : 'text-muted-foreground')}>{p}</span>
        </li>
      ))}
    </ol>
  );
}

/** What is pending, the next step and who acts now. */
function GuidePanel({ d, t, lang }: { d: TicketDetail; t: TicketStrings; lang: 'en' | 'ar' }) {
  const g = ticketGuide(d.ticket, d.uploads.length > 0);
  const [pending, next] = t.guide.text[g.key] as [string, string];
  const closed = closedAt(d.ticket);
  const item = (label: string, value: string | undefined) => <div className="min-w-0"><dt className="text-[0.75rem] font-semibold text-muted-foreground">{label}</dt><dd className="mt-0.5 text-sm">{value}</dd></div>;
  return (
    <dl className={cn('grid gap-x-6 gap-y-3 rounded-2xl p-4 md:grid-cols-3', closed ? 'bg-muted/50' : 'bg-tint')} data-testid="ticket-guide">
      {item(t.guide.pending, closed ? t.guide.closedOn(shortDay(closed, lang), d.ticket.decided_by) : pending)}
      {item(t.guide.next, next)}
      {item(t.guide.decides, g.key === 'callConfirmed' && d.ticket.assigned_to ? d.ticket.assigned_to : t.guide.who[g.who])}
    </dl>
  );
}

const ticketKey = (code: string) => ['ticket_detail', code] as const;

function Mark({ m, t }: { m: PreMark; t: TicketStrings }) {
  if (m === 'pass') return <Check className="h-4 w-4 shrink-0 text-success" aria-label="✓" />;
  if (m === 'fail') return <X className="h-4 w-4 shrink-0 text-destructive" aria-label="✗" />;
  return <HelpCircle className="h-4 w-4 shrink-0 text-muted-foreground" aria-label={t.personChecks} />;
}

function Preview({ customerId, uploadId, mimeType, pages, t }: { customerId: string; uploadId: string; mimeType: string; pages: number | null; t: TicketStrings }) {
  const previewFn = useServerFn(getDocumentPreviewForStaff);
  const q = useQuery({ queryKey: ['staff_preview', uploadId], queryFn: () => previewFn({ data: { customerId, uploadId } }), staleTime: 240_000, retry: false });
  const [zoom, setZoom] = useState(1);
  const [page, setPage] = useState(1);
  useEffect(() => { setZoom(1); setPage(1); }, [uploadId]);
  if (q.isPending) return <Skeleton className="h-[32rem] w-full rounded-2xl" />;
  if (q.isError || !q.data) return <p className="text-sm text-destructive">{t.notFound}</p>;
  const isImage = mimeType.startsWith('image/');
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {isImage && (
          <>
            <Button type="button" variant="outline" size="sm" className="min-h-9 rounded-full" onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))} aria-label={t.zoomOut}><Minus className="h-4 w-4" /></Button>
            <span className="text-[0.8125rem] tabular-nums">{Math.round(zoom * 100)}%</span>
            <Button type="button" variant="outline" size="sm" className="min-h-9 rounded-full" onClick={() => setZoom((z) => Math.min(4, z + 0.25))} aria-label={t.zoomIn}><Plus className="h-4 w-4" /></Button>
          </>
        )}
        {!isImage && <span className="text-[0.8125rem] text-muted-foreground">{t.pdfNote}</span>}
        <a href={q.data.url} target="_blank" rel="noreferrer" className="ms-auto text-[0.8125rem] font-semibold text-primary underline underline-offset-4">{t.openNewTab}</a>
      </div>
      <div className="grid gap-3 md:grid-cols-[5rem_minmax(0,1fr)]">
        {!isImage && pages && pages > 1 ? (
          <ol className="flex gap-2 overflow-x-auto md:max-h-[36rem] md:flex-col md:overflow-y-auto" aria-label={t.page(0).replace('0', '').trim()}>
            {Array.from({ length: pages }, (_, i) => (
              <li key={i}><button type="button" onClick={() => setPage(i + 1)} aria-current={page === i + 1}
                className={cn('grid h-20 w-16 place-items-center rounded-lg border text-[0.75rem]', page === i + 1 ? 'border-primary bg-tint font-semibold text-primary' : 'border-border bg-background')}>{t.page(i + 1)}</button></li>
            ))}
          </ol>
        ) : <div className="hidden md:block" />}
        <div className="h-[36rem] overflow-auto rounded-2xl border border-border bg-muted/30">
          {isImage
            ? <img src={q.data.url} alt="" style={{ width: `${zoom * 100}%` }} className="max-w-none" />
            : <iframe key={page} src={`${q.data.url}#page=${page}`} title={t.preview} className="h-full w-full" />}
        </div>
      </div>
    </div>
  );
}

type PageTab = 'overview' | 'document' | 'customer' | 'notes' | 'history';
const PRIMARY: Outcome[] = ['pass_to_compliance', 'accept_document', 'allow_exception'];

export function StaffTicketPage({ ticketCode }: { ticketCode: string }) {
  const { lang, viewer } = useAppState();
  const s = STAFF_STRINGS[lang];
  const t = TICKET_STRINGS[lang];
  const k = DESK_STRINGS[lang].page;
  const actor = actorFromViewer(viewer);
  const qc = useQueryClient();
  const detailFn = useServerFn(getTicketDetail);
  const q = useQuery({ queryKey: ticketKey(ticketCode), queryFn: () => detailFn({ data: { ticketCode } }), refetchOnWindowFocus: false, enabled: Boolean(actor) });
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<PageTab>('overview');
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [aiDraft, setAiDraft] = useState('');
  const [sent, setSent] = useState<string | null>(null);
  const refresh = () => { void qc.invalidateQueries({ queryKey: ticketKey(ticketCode) }); void qc.invalidateQueries({ queryKey: ['staff_data'] }); };

  const notesCount = useStaffNotes(q.data?.ticket.customer_id ?? '').data?.length ?? 0;
  const takeFn = useServerFn(performTicketAction);
  const releaseFn = useServerFn(releaseTicket);
  const assignFn = useServerFn(assignTicket);
  const staffFn = useServerFn(listStaff);
  const { data: staff = [] } = useQuery({ queryKey: ['staff_list'], queryFn: () => staffFn(), enabled: Boolean(actor && canAssign(actor)) });
  const take = useMutation({ mutationFn: (id: string) => takeFn({ data: { actorId: actor!.id, ticketId: id, action: 'take' } }), onSuccess: () => { setError(null); refresh(); }, onError: (e) => setError(e instanceof Error ? e.message : s.flags.error) });
  const release = useMutation({ mutationFn: (id: string) => releaseFn({ data: { ticketId: id } }), onSuccess: () => { setError(null); refresh(); }, onError: (e) => setError(e instanceof Error ? e.message : s.flags.error) });
  const assign = useMutation({ mutationFn: (v: { ticketId: string; assignee: string }) => assignFn({ data: v }), onSuccess: () => { setError(null); refresh(); }, onError: (e) => setError(e instanceof Error ? e.message : s.flags.error) });

  if (!actor) return <Shell><p className="text-sm text-muted-foreground">{t.loading}</p></Shell>;
  if (q.isPending) return <Shell><div className="space-y-4" aria-busy="true" aria-label={t.loading}><Skeleton className="h-40 w-full rounded-3xl" /><Skeleton className="h-[28rem] w-full rounded-3xl" /></div></Shell>;
  if (q.isError || !q.data) return <Shell><TicketBack trail={[DESK_STRINGS[lang].tabs.tickets]} /><p className="rounded-3xl border border-border bg-card p-8 text-center text-destructive">{t.notFound}</p></Shell>;
  const d = q.data;
  const tk = d.ticket;
  const canTake = canPerformAction(actor, tk, 'take').allowed && !tk.assigned_to;
  const options = outcomesFor(actor, tk);
  const hasFile = d.uploads.length > 0;
  const marks = checkMarks(d);
  const passCount = marks ? CHECK_KEYS.filter((key) => marks[key] === 'pass').length : null;
  const openCount = marks ? CHECK_KEYS.filter((key) => marks[key] === 'unknown').length : 0;
  const isCall = tk.ticket_type === 'callback';
  const label = (o: Outcome) => (isCustomerReview(tk) ? t.customerOutcomes[o] : undefined) ?? t.outcomes[o];
  const flow = ticketFlow(tk);
  const docLabel = tk.document_code ? `${tk.document_code} · ${docName(tk.document_code, d.slots.find((sl) => sl.documentCode === tk.document_code)?.documentType ?? null, lang)}` : s.types[tk.ticket_type];
  const role = assigneeRoleFor(tk);
  const assignOptions = staff.filter((m) => m.role === role);
  const decider = tk.ticket_type === 'exception' || tk.status === 'awaiting_senior' ? k.decideSCO : k.decideCO;

  const isBlocked = (o: Outcome) => Boolean(tk.document_code) && !hasFile && (o === 'pass_to_compliance' || o === 'accept_document');
  const blockedAny = options.some(isBlocked);

  const attr = (label: string, value: React.ReactNode) => (
    <div className="min-w-0"><dt className="text-[0.75rem] text-muted-foreground">{label}</dt><dd className="mt-0.5 truncate text-sm font-semibold">{value}</dd></div>
  );

  return (
    <Shell>
      <div className="pb-32 md:pb-24">
        <div className="mb-4"><TicketBack trail={[DESK_STRINGS[lang].tabs.tickets, tk.ticket_code]} /></div>

        {/* Object header */}
        <header className="space-y-4 rounded-t-3xl border border-border bg-card p-5" data-testid="object-header">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                {tk.possible_alteration && <span title={s.flags.alteration} className="inline-block h-2.5 w-2.5 rounded-full bg-destructive" />}
                <h1 className="text-2xl font-extrabold">{tk.ticket_code}</h1>
                <StatusPill status={tk.status} s={s} />
              </div>
              <p className="text-sm"><span className="font-semibold">{d.businessName ?? tk.customer_id}</span><span className="text-muted-foreground"> · {tk.customer_id} · {docLabel}</span></p>
            </div>
            {passCount !== null && (
              <div className="rounded-2xl border border-border px-4 py-2 text-end">
                <p className="text-[0.75rem] text-muted-foreground">{k.checkResult}</p>
                <p className={cn('text-xl font-extrabold tabular-nums', passCount === 5 ? 'text-success' : openCount && passCount + openCount === 5 ? 'text-foreground' : 'text-warning-foreground dark:text-warning')}>{openCount && passCount + openCount === 5 ? t.passPartly(passCount, openCount) : k.passOf(passCount)}</p>
              </div>
            )}
          </div>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-6">
            {attr(s.cols.type, <span className="inline-flex items-center gap-1"><TypeIcon type={tk.ticket_type} label={s.types[tk.ticket_type]} />{s.types[tk.ticket_type]}</span>)}
            {attr(t.waiting, <WaitingChip fromIso={tk.registered_at} lang={lang} closedAt={closedAt(tk)} />)}
            {attr(t.registered, dubaiDateTime(tk.registered_at).slice(0, 10))}
            {attr(t.language, t.langName[d.profile?.preferredLanguage ?? 'en'])}
            <div className="col-span-2 min-w-0">
              <dt className="text-[0.75rem] text-muted-foreground"><label htmlFor="assign-ticket">{DESK_STRINGS[lang].tk.assigned}</label></dt>
              <dd className="mt-0.5">
                {canAssign(actor) && role ? (
                  <select id="assign-ticket" value={tk.assigned_to ?? ''} disabled={assign.isPending} data-testid="assign-select"
                    onChange={(e) => { if (e.target.value) assign.mutate({ ticketId: tk.id, assignee: e.target.value }); }}
                    className="min-h-10 w-full max-w-[14rem] rounded-full border border-border bg-background px-3 text-sm">
                    {!tk.assigned_to && <option value="">{DESK_STRINGS[lang].tk.nobody}</option>}
                    {tk.assigned_to && !assignOptions.some((m) => m.id === tk.assigned_to) && <option value={tk.assigned_to}>{ownerLabel(tk, actor.id, lang)}</option>}
                    {assignOptions.map((m) => <option key={m.id} value={m.id}>{m.id === actor.id ? DESK_STRINGS[lang].tk.you(m.id) : m.id} · {s.roles[m.role]}</option>)}
                  </select>
                ) : <span className="text-sm font-semibold">{ownerLabel(tk, actor.id, lang)}</span>}
              </dd>
            </div>
          </dl>
          <Steps labels={flow.steps.map((key) => t.flow[key])} step={flow.step} label={k.where} />
          <GuidePanel d={d} t={t} lang={lang} />
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          {sent && <p role="status" className="text-sm font-semibold text-success">{sent}</p>}
        </header>

        {/* Anchor tabs */}
        <nav className="sticky top-0 z-10 flex gap-1 overflow-x-auto overflow-y-hidden rounded-b-3xl border border-t-0 border-border bg-card px-3" role="tablist" aria-label={tk.ticket_code}>
          {(['overview', 'document', 'customer', 'notes', 'history'] as const).filter((key) => key !== 'document' || tk.document_code).map((key) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)} data-testid={`tab-${key}`}
              className={cn('-mb-px min-h-12 shrink-0 whitespace-nowrap border-b-2 px-4 text-sm font-semibold', tab === key ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground')}>
              {key === 'history' ? `${k.history} (${d.history.length})` : key === 'notes' ? NOTES_STRINGS[lang].tab(notesCount) : k[key]}
            </button>
          ))}
        </nav>

        <div className="mt-5" role="tabpanel">
          {tab === 'overview' && (
            <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_24rem]">
              <div className="min-w-0 space-y-5">
                {tk.document_code ? <CheckSummary d={d} t={t} lang={lang} /> : isCall ? <TicketCallCard d={d} actor={actor} lang={lang} onChanged={(m) => { setSent(m); refresh(); void qc.invalidateQueries({ queryKey: ['call_calendar'] }); }} /> : <ExceptionFacts d={d} t={t} />}
                <StaffAskAI key={tk.id} lang={lang} customerId={tk.customer_id} draftLang={d.profile?.preferredLanguage ?? 'en'} onUse={options.some(asksCustomer) ? setAiDraft : null} />
              </div>
              <ChecklistCard d={d} t={t} lang={lang} />
            </div>
          )}
          {tab === 'document' && <DocumentReview d={d} t={t} lang={lang} />}
          {tab === 'customer' && <CustomerTab d={d} t={t} lang={lang} />}
          {tab === 'notes' && <StaffNotes key={tk.id} customerId={tk.customer_id} tickets={[]} current={{ id: tk.id, code: tk.ticket_code }} lang={lang} onSaved={refresh} />}
          {tab === 'history' && <HistoryCard d={d} t={t} s={s} />}
        </div>
      </div>

      {/* Footer action bar. A call has its actions on its own card. */}
      {!isCall && <footer className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-card/95 backdrop-blur" aria-label={k.actionsLabel}>
        <div className="mx-auto max-w-[90rem] px-4 py-2.5 md:flex md:flex-wrap md:items-center md:gap-2 md:px-6 md:py-3">
          <span className="block truncate text-[0.75rem] text-muted-foreground md:me-auto md:text-[0.8125rem]">{blockedAny ? t.needsFile : options.length || canTake ? decider : k.nothingToDo}</span>
          {/* On a phone the buttons sit in one row that scrolls sideways, so the bar stays short. */}
          <div className="mt-1.5 flex gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] [&>*]:shrink-0 md:mt-0 md:flex-wrap md:overflow-visible">
          {canRelease(actor, tk) && <Button type="button" variant="ghost" disabled={release.isPending} onClick={() => release.mutate(tk.id)} className="min-h-11 rounded-full">{t.release}</Button>}
          {canTake && <Button type="button" disabled={take.isPending} onClick={() => take.mutate(tk.id)} className="min-h-11 rounded-full bg-gold font-semibold text-gold-foreground hover:bg-gold/90">{t.take}</Button>}
          {[...options].sort((a, b) => Number(PRIMARY.includes(a)) - Number(PRIMARY.includes(b))).map((o) => {
            return (
              <Button key={o} type="button" disabled={isBlocked(o)} variant={PRIMARY.includes(o) ? 'default' : 'outline'} data-testid={`outcome-${o}`}
                onClick={() => { setOutcome(o); setSent(null); }} className="min-h-11 rounded-full">{label(o)}</Button>
            );
          })}
          </div>
        </div>
      </footer>}

      {outcome && (
        <ResolutionDialog key={`${tk.id}:${outcome}`} d={d} t={t} title={label(outcome)} outcome={outcome} aiDraft={aiDraft} onClose={() => setOutcome(null)}
          onDone={() => { setOutcome(null); setSent(asksCustomer(outcome) ? t.sent : t.callSaved); refresh(); }} />
      )}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <TopBar />
      <div className="mx-auto max-w-[90rem] space-y-6 px-4 py-6 md:px-6">{children}</div>
    </div>
  );
}

function TicketBack({ trail }: { trail: string[] }) {
  const navigate = useNavigate();
  return <BackBar spaced={false} trail={trail} onBack={() => void navigate({ to: '/staff', search: { tab: 'tickets' }, replace: true })} />;
}

function DocumentReview({ d, t, lang }: { d: TicketDetail; t: TicketStrings; lang: 'en' | 'ar' }) {
  const tk = d.ticket;
  const latest = d.uploads.find((u) => u.isLatest) ?? d.uploads[0];
  const slotsForDoc = d.slots.filter((sl) => sl.documentCode === tk.document_code);
  const [selected, setSelected] = useState<string | null>(null);
  const [showVersions, setShowVersions] = useState(false);
  useEffect(() => setSelected(null), [tk.id]);
  const current = d.uploads.find((u) => u.id === selected) ?? latest;
  if (!tk.document_code) return null;

  const pc = d.precheck;
  const marks = checkMarks(d);
  const flags: string[] = [];
  if (tk.possible_alteration) flags.push(t.flagAlteration);
  if (pc && !pc.onChecklist) flags.push(t.flagNotRequired);
  if (pc?.ruleFailed) flags.push(t.flagRuleFailed(t.ruleNames[pc.ruleFailed] ?? pc.ruleFailed));

  return (
    <section className="space-y-4 rounded-3xl border border-border bg-card p-5">
      <div role="tablist" className="flex flex-wrap gap-2">
        <span role="tab" aria-selected="true" className="rounded-full bg-tint px-3 py-1.5 text-sm font-semibold text-primary">
          {tk.document_code} · {docName(tk.document_code, slotsForDoc[0]?.documentType ?? null, lang)}
        </span>
      </div>
      {current ? (
        <>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
            <p className="truncate text-sm font-semibold" title={current.fileName}>{current.fileName} <span className="font-normal text-muted-foreground">· {dubaiDateTime(current.uploadedAt)}</span></p>
            {d.uploads.length > 1 && <Button type="button" variant="ghost" className="min-h-9 rounded-full text-[0.8125rem]" onClick={() => setShowVersions((v) => !v)}>{showVersions ? t.hideVersions : t.versions(d.uploads.length)}</Button>}
          </div>
          {showVersions && (
            <ul className="divide-y divide-border rounded-2xl border border-border text-sm">
              {d.uploads.map((u) => (
                <li key={u.id}><button type="button" onClick={() => setSelected(u.id)} className={cn('grid w-full grid-cols-[minmax(0,1fr)_auto] gap-2 px-3 py-2 text-start hover:bg-tint/60', current.id === u.id && 'bg-tint')}>
                  <span className="truncate">{u.fileName} · {dubaiDateTime(u.uploadedAt)}</span>
                  <span className="text-[0.8125rem] text-muted-foreground">{u.isLatest ? t.latest : t.earlier}</span>
                </button></li>
              ))}
            </ul>
          )}
          <Preview customerId={tk.customer_id} uploadId={current.id} mimeType={current.mimeType} pages={current.pageCount} t={t} />
          {d.fileReading && current.isLatest && <StaffFileReading reading={d.fileReading} />}
        </>
      ) : <p className="text-sm text-muted-foreground">{t.noFile}</p>}

      {pc && marks && current && (
        <div className="space-y-3 rounded-2xl border border-dashed border-border bg-muted/30 p-4" data-testid="precheck">
          <div>
            <h3 className="font-bold">{t.precheckTitle}</h3>
            <p className="text-[0.8125rem] text-muted-foreground">{d.fileReading ? FILE_READING_STRINGS[lang].staff.precheckNote : t.precheckNote}</p>
          </div>
          <ul className="space-y-2 text-sm">
            {CHECK_KEYS.map((k) => (
              <li key={k} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2">
                <Mark m={marks[k]} t={t} />
                <div className="min-w-0">
                  <p>{t.checks[k]}{marks[k] === 'unknown' && <span className="text-muted-foreground"> · {t.personChecks}</span>}</p>
                  {k === 'valid' && (
                    <p className="text-[0.8125rem] text-muted-foreground">
                      {pc.rule && t.rule(ruleText(pc.rule.valid_rule, lang) || null, ruleText(pc.rule.issued_within, lang) || null)}{pc.cutoffDate && <> {t.cutoff(pc.cutoffDate)}</>}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <p className="text-[0.8125rem]"><span className="font-semibold">{t.flags}: </span>{flags.length ? flags.join(' · ') : t.noFlags}</p>
          <p className="text-[0.8125rem] text-muted-foreground">{t.source}</p>
        </div>
      )}
    </section>
  );
}

function ExceptionFacts({ d, t }: { d: TicketDetail; t: TicketStrings }) {
  return (
    <section className="space-y-3 rounded-3xl border border-border bg-card p-5">
      <h2 className="text-lg font-bold">{isCustomerReview(d.ticket) ? t.customerTitle : t.exceptionTitle}</h2>
      <dl className="space-y-2 text-sm">
        {d.exception?.words && <div><dt className="text-[0.8125rem] text-muted-foreground">{t.exceptionWords}</dt><dd>{d.exception.words}</dd></div>}
        {d.exception?.checked && <div><dt className="text-[0.8125rem] text-muted-foreground">{t.exceptionChecked}</dt><dd>{d.exception.checked}</dd></div>}
        <div><dt className="text-[0.8125rem] text-muted-foreground">{t.exceptionReason}</dt><dd>{d.exception?.detail ?? '—'}</dd></div>
      </dl>
    </section>
  );
}

/** The five checks at a glance (Doc07 s3). A person decides; this is only what the upload check found. */
function CheckSummary({ d, t, lang }: { d: TicketDetail; t: TicketStrings; lang: "en" | "ar" }) {
  const pc = d.precheck;
  const marks = checkMarks(d);
  const tk = d.ticket;
  if (!pc || !marks) return <section className="rounded-3xl border border-border bg-card p-5 text-sm text-muted-foreground">{t.noFile}</section>;
  const flags: string[] = [];
  if (tk.possible_alteration) flags.push(t.flagAlteration);
  if (!pc.onChecklist) flags.push(t.flagNotRequired);
  if (pc.ruleFailed) flags.push(t.flagRuleFailed(t.ruleNames[pc.ruleFailed] ?? pc.ruleFailed));
  return (
    <section className="space-y-3 rounded-3xl border border-border bg-card p-5" data-testid="precheck-summary">
      <div><h2 className="text-lg font-bold">{t.precheckTitle}</h2><p className="text-[0.8125rem] text-muted-foreground">{d.fileReading ? FILE_READING_STRINGS[lang].staff.precheckNote : t.precheckNote}</p></div>
      <ul className="grid gap-2 sm:grid-cols-5">
        {CHECK_KEYS.map((key) => (
          <li key={key} className={cn('flex items-center gap-2 rounded-2xl border px-3 py-2.5 text-[0.8125rem] font-medium',
            marks[key] === 'pass' ? 'border-success/40 bg-success/10' : marks[key] === 'fail' ? 'border-destructive/40 bg-destructive/10' : 'border-border bg-muted/40')}>
            <Mark m={marks[key]} t={t} /><span className="min-w-0">{t.checks[key]}</span>
          </li>
        ))}
      </ul>
      {officerChecked(d) && tk.taken_by && <p className="text-sm font-semibold text-success">{t.checkedBy(tk.taken_by)}</p>}
      {pc.rule && <p className="text-[0.8125rem] text-muted-foreground">{t.rule(ruleText(pc.rule.valid_rule, lang) || null, ruleText(pc.rule.issued_within, lang) || null)}{pc.cutoffDate && <> {t.cutoff(pc.cutoffDate)}</>}</p>}
      <p className={cn('rounded-xl px-3 py-2 text-[0.8125rem]', flags.length ? 'bg-warning/15' : 'bg-muted/40')}><span className="font-semibold">{t.flags}: </span>{flags.length ? flags.join(' · ') : t.noFlags}</p>
      <p className="text-[0.75rem] text-muted-foreground">{t.source}</p>
    </section>
  );
}

function ResolutionDialog({ d, t, title, outcome, aiDraft, onClose, onDone }: { d: TicketDetail; t: TicketStrings; title: string; outcome: Outcome; aiDraft: string; onClose: () => void; onDone: () => void }) {
  const tk = d.ticket;
  const { lang } = useAppState();
  const custLang = d.profile?.preferredLanguage ?? 'en';
  const [reason, setReason] = useState<ReasonKey | null>(null);
  const [message, setMessage] = useState('');
  const [note, setNote] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const resolveFn = useServerFn(resolveTicket);
  const asks = asksCustomer(outcome);
  const docLabel = tk.document_code ? docName(tk.document_code, d.slots.find((sl) => sl.documentCode === tk.document_code)?.documentType ?? null, custLang).toLowerCase() : '';
  const pickReason = (r: ReasonKey) => {
    setReason(r);
    setMessage(messageTemplate(r, custLang, { doc: docLabel, cutoffDate: d.precheck?.cutoffDate ?? null, issuedWithin: d.precheck?.rule?.issued_within ?? null, today: new Date(Date.now() + 4 * 3_600_000).toISOString().slice(0, 10) }));
  };
  const m = useMutation({
    mutationFn: () => resolveFn({ data: { ticketId: tk.id, outcome, reasonKey: asks ? reason : null, message: asks ? message : null, note: note || null, lang: custLang } }),
    onSuccess: () => { setErr(null); onDone(); },
    onError: (e) => setErr(e instanceof Error ? e.message : 'Error'),
  });
  const msgProblem = asks ? (reason ? messageProblem(message) : t.pickReason) : null;
  const noteMissing = needsNote(outcome) && !note.trim();
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl" data-testid="resolution-dialog">
        <DialogHeader>
          <p className="text-[0.75rem] font-semibold uppercase tracking-wide text-muted-foreground">{tk.ticket_code} · {t.resolution}</p>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{t.resolutionSource}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {asks && (
            <>
              <label className="block space-y-1 text-sm">
                <span className="text-[0.8125rem] font-semibold text-muted-foreground">{t.reason}</span>
                <select value={reason ?? ''} onChange={(e) => pickReason(e.target.value as ReasonKey)} className="min-h-11 w-full rounded-full border border-border bg-background px-3 text-sm">
                  <option value="" disabled>{t.pickReason}</option>
                  {REASONS.map((r) => <option key={r} value={r}>{t.reasons[r]}</option>)}
                </select>
              </label>
              <label className="block space-y-1 text-sm">
                <span className="flex items-center justify-between gap-2 text-[0.8125rem] font-semibold text-muted-foreground">{t.message(t.langName[custLang])}
                  {aiDraft && <button type="button" className="font-semibold text-primary underline" onClick={() => setMessage(aiDraft)}>AI draft</button>}</span>
                <Textarea dir={custLang === 'ar' ? 'rtl' : 'ltr'} value={message} onChange={(e) => setMessage(e.target.value)} rows={4} maxLength={2000} />
                <span className="text-[0.75rem] text-muted-foreground">{t.serviceOnly}</span>
              </label>
              {message.trim() && (
                <div className="space-y-1 rounded-2xl border border-warning/40 bg-warning/10 p-4" data-testid="customer-preview">
                  <p className="text-[0.8125rem] font-semibold text-muted-foreground">{t.preview}</p>
                  <p dir={custLang === 'ar' ? 'rtl' : 'ltr'} className="whitespace-pre-wrap text-sm">{message}</p>
                </div>
              )}
            </>
          )}
          <label className="block space-y-1 text-sm">
            <span className="text-[0.8125rem] font-semibold text-muted-foreground">{needsNote(outcome) ? `${t.noteRequired} · ${t.note}` : t.note}</span>
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={2000} className="bg-muted/40" />
          </label>
          {(err || (msgProblem && message)) && <p role="alert" className="text-sm text-destructive">{err ?? msgProblem}</p>}
          <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="ghost" className="min-h-11 rounded-full" onClick={onClose}>{DESK_STRINGS[lang].md.cancel}</Button>
            <Button type="button" disabled={!!msgProblem || noteMissing || m.isPending} onClick={() => m.mutate()}
              className="min-h-11 rounded-full bg-gold px-6 font-semibold text-gold-foreground hover:bg-gold/90">{t.send}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ChecklistCard({ d, t, lang }: { d: TicketDetail; t: TicketStrings; lang: 'en' | 'ar' }) {
  const tk = d.ticket;
  const ready = d.slots.filter((sl) => sl.held || sl.latest?.reviewStatus === 'checked' || sl.latest?.reviewStatus === 'decided').length;
  const stateOf = (sl: TicketDetail['slots'][number]) => sl.held ? 'held' : (sl.documentCode === tk.document_code && tk.status === 'waiting_on_customer') ? 'requested' : !sl.latest ? 'none' : sl.latest.reviewStatus;
  return (
    <section className="h-fit space-y-3 rounded-3xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold">{t.checklist}</h2>
        <span className="text-[0.8125rem] font-semibold text-primary">{t.ready(ready, d.slots.length)}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden><div className="h-full rounded-full bg-primary" style={{ width: `${d.slots.length ? (ready / d.slots.length) * 100 : 0}%` }} /></div>
      <ul className="space-y-1">
        {DOCUMENT_GROUPS.flatMap((g) => d.slots.filter((sl) => (g.codes as readonly string[]).includes(sl.documentCode))).map((sl) => {
          const st = stateOf(sl);
          return (
            <li key={`${sl.documentCode}:${sl.slot}`} className={cn('grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2 rounded-xl px-2.5 py-1.5 text-[0.8125rem]', sl.documentCode === tk.document_code && 'bg-tint ring-1 ring-primary/40')}>
              <span className={cn('h-2 w-2 rounded-full', st === 'held' || st === 'decided' || st === 'checked' ? 'bg-success' : st === 'none' ? 'bg-muted-foreground/40' : 'bg-warning')} aria-hidden />
              <span className="min-w-0 truncate"><span className="font-semibold">{sl.documentCode}</span> · {docName(sl.documentCode, sl.documentType, lang)}{sl.slots > 1 ? ` ${sl.slot}/${sl.slots}` : ''} <span className="text-muted-foreground">· {t.itemState[st]}</span></span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function CustomerTab({ d, t, lang }: { d: TicketDetail; t: TicketStrings; lang: 'en' | 'ar' }) {
  const tk = d.ticket;
  return (
    <div className="grid gap-5 lg:grid-cols-2 xl:grid-cols-3">
      {d.profile && (
        <section className="space-y-2 rounded-3xl border border-border bg-card p-5 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold">{t.profile}</h2>
            {d.profile.higherRisk && <span className="rounded-full bg-warning/25 px-2.5 py-0.5 text-[0.8125rem] font-semibold text-warning-foreground dark:text-warning">{t.higherRisk}</span>}
          </div>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
            <dt className="text-muted-foreground">{t.businessType}</dt><dd>{d.profile.businessType ?? t.none}</dd>
            <dt className="text-muted-foreground">{t.country}</dt><dd>{d.profile.country ?? t.none}</dd>
            <dt className="text-muted-foreground">{t.licence}</dt><dd>{d.profile.licensed === null ? t.none : d.profile.licensed ? t.yes : t.no}</dd>
            <dt className="text-muted-foreground">{t.sectors}</dt><dd>{d.profile.sectors.length ? d.profile.sectors.join(', ') : t.none}</dd>
          </dl>
          <Link to="/staff" search={{ tab: 'customers', customer: tk.customer_id }} className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">{t.fullProfile}</Link>
        </section>
      )}
      <section className="space-y-2 rounded-3xl border border-border bg-card p-5 text-sm">
        <h2 className="text-lg font-bold">{t.contact}</h2>
        <p><span className="text-muted-foreground">{t.language}: </span>{t.langName[d.profile?.preferredLanguage ?? 'en']}</p>
        <p>{t.remindersSent(d.contact.reminders, d.contact.lastReminder ? dubaiDateTime(d.contact.lastReminder).slice(0, 10) : null)}</p>
        <div>
          <p className="text-muted-foreground">{t.lastMessage}</p>
          <p className="whitespace-pre-wrap">{d.contact.lastMessage?.body ?? t.noMessage}</p>
        </div>
      </section>
      <ChecklistCard d={d} t={t} lang={lang} />
      <section className="space-y-3 rounded-3xl border border-border bg-card p-5 lg:col-span-2 xl:col-span-3">
        <h2 className="text-lg font-bold">{t.where}</h2>
        <Steps labels={t.progress} step={d.step} label={t.where} />
      </section>
    </div>
  );
}

function HistoryCard({ d, t, s }: { d: TicketDetail; t: TicketStrings; s: StaffStrings }) {
  return (
    <section className="space-y-3 rounded-3xl border border-border bg-card p-5" data-testid="ticket-history">
      <h2 className="text-lg font-bold">{t.history}</h2>
      {d.history.length === 0 ? <p className="text-sm text-muted-foreground">{t.noHistory}</p> : (
        <ol className="relative space-y-4 border-s border-border ps-5 text-[0.8125rem]">
          {d.history.map((h) => (
            <li key={h.id} className="relative space-y-0.5">
              <span className="absolute -start-[1.6rem] top-1 h-3 w-3 rounded-full bg-primary ring-4 ring-card" aria-hidden />
              <p className="font-semibold">{(isCustomerReview(d.ticket) ? t.customerHistory[h.action] : undefined) ?? t.historyActions[h.action] ?? s.historyActions[h.action] ?? h.action}</p>
              <p className="text-muted-foreground">{h.actor_id} · {new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dubai', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(h.created_at))} · {(s.statuses as Record<string, string>)[h.to_status] ?? h.to_status}</p>
              {h.reason_key && <p>{t.reason}: {t.reasons[h.reason_key as ReasonKey] ?? h.reason_key}</p>}
              {h.customer_message && <p className="whitespace-pre-wrap">{t.messageLabel}: {h.customer_message}</p>}
              {h.internal_note && <p className="whitespace-pre-wrap text-muted-foreground">{t.noteLabel}: {h.internal_note}</p>}
              {!h.customer_message && !h.internal_note && h.detail && <p className="text-muted-foreground">{h.detail}</p>}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

