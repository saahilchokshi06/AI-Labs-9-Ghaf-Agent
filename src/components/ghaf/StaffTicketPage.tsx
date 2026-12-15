import { StaffAskAI } from './StaffAskAI';
import { useEffect, useMemo, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { ArrowLeft, Check, HelpCircle, Minus, Plus, X } from 'lucide-react';
import { TopBar } from '@/components/ghaf/TopBar';
import { useAppState } from '@/components/ghaf/app-state';
import { StatusPill, TypeIcon, WaitingChip } from '@/components/ghaf/StaffTicketList';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { canPerformAction, getActor, STAFF_ACTORS, type StaffActorId } from '@/lib/staff';
import { performTicketAction } from '@/lib/staff.functions';
import { getTicketDetail, releaseTicket, resolveTicket, type PreMark, type TicketDetail } from '@/lib/ticket.functions';
import { getDocumentPreviewForStaff } from '@/lib/documents.functions';
import { asksCustomer, canRelease, messageProblem, messageTemplate, needsNote, outcomesFor, REASONS, type Outcome, type ReasonKey } from '@/lib/resolution';
import { DOCUMENT_GROUPS } from '@/lib/documents';
import { docName } from '@/lib/documents-i18n';
import { STAFF_STRINGS, type StaffStrings } from '@/lib/staff-i18n';
import { TICKET_STRINGS, type TicketStrings } from '@/lib/ticket-i18n';
import { cn } from '@/lib/utils';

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

export function StaffTicketPage({ ticketCode }: { ticketCode: string }) {
  const { lang, viewer } = useAppState();
  const s = STAFF_STRINGS[lang];
  const t = TICKET_STRINGS[lang];
  const actor = getActor((STAFF_ACTORS.find((a) => a.id === viewer?.accountId)?.id ?? 'SO-01') as StaffActorId);
  const qc = useQueryClient();
  const detailFn = useServerFn(getTicketDetail);
  const q = useQuery({ queryKey: ticketKey(ticketCode), queryFn: () => detailFn({ data: { ticketCode } }), refetchOnWindowFocus: false });
  const [error, setError] = useState<string | null>(null);
  const refresh = () => { void qc.invalidateQueries({ queryKey: ticketKey(ticketCode) }); void qc.invalidateQueries({ queryKey: ['staff_data'] }); };

  const takeFn = useServerFn(performTicketAction);
  const releaseFn = useServerFn(releaseTicket);
  const take = useMutation({ mutationFn: (id: string) => takeFn({ data: { actorId: actor.id, ticketId: id, action: 'take' } }), onSuccess: () => { setError(null); refresh(); }, onError: (e) => setError(e instanceof Error ? e.message : s.flags.error) });
  const release = useMutation({ mutationFn: (id: string) => releaseFn({ data: { ticketId: id } }), onSuccess: () => { setError(null); refresh(); }, onError: (e) => setError(e instanceof Error ? e.message : s.flags.error) });

  if (q.isPending) return <Shell><div className="space-y-4" aria-busy="true" aria-label={t.loading}><Skeleton className="h-24 w-full rounded-3xl" /><Skeleton className="h-[32rem] w-full rounded-3xl" /></div></Shell>;
  if (q.isError || !q.data) return <Shell><p className="rounded-3xl border border-border bg-card p-8 text-center text-destructive">{t.notFound}</p><BackLink t={t} /></Shell>;
  const d = q.data;
  const tk = d.ticket;
  const canTake = canPerformAction(actor, tk, 'take').allowed && !tk.assigned_to;

  return (
    <Shell>
      <header className="space-y-3 rounded-3xl border border-border bg-card p-5">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              {tk.possible_alteration && <span title={s.flags.alteration} className="inline-block h-2.5 w-2.5 rounded-full bg-destructive" />}
              <h1 className="text-2xl font-extrabold">{tk.ticket_code}</h1>
              <StatusPill status={tk.status} s={s} />
              <span className="inline-flex items-center gap-1 text-[0.8125rem] text-muted-foreground"><TypeIcon type={tk.ticket_type} label={s.types[tk.ticket_type]} />{s.types[tk.ticket_type]}</span>
            </div>
            <p className="text-sm"><span className="font-semibold">{d.businessName ?? tk.customer_id}</span>{d.businessName && <span className="text-muted-foreground"> · {tk.customer_id}</span>}</p>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.8125rem] text-muted-foreground">
              <span className="inline-flex items-center gap-1">{t.waiting}: <WaitingChip fromIso={tk.registered_at} lang={lang} /></span>
              <span>{t.owner}: {tk.assigned_to ?? '—'}</span>
              <span>{t.registered}: {tk.registered_at.slice(0, 10)}</span>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {canTake && <Button type="button" disabled={take.isPending} onClick={() => take.mutate(tk.id)} className="min-h-11 rounded-full bg-gold font-semibold text-gold-foreground hover:bg-gold/90">{t.take}</Button>}
            {canRelease(actor, tk) && <Button type="button" variant="outline" disabled={release.isPending} onClick={() => release.mutate(tk.id)} className="min-h-11 rounded-full">{t.release}</Button>}
            <BackLink t={t} />
          </div>
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </header>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <main className="min-w-0 space-y-6">
          <DocumentReview d={d} t={t} lang={lang} />
          <Resolution d={d} t={t} lang={lang} actor={actor} onDone={refresh} />
        </main>
        <Sidebar d={d} t={t} s={s} lang={lang} />
      </div>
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

function BackLink({ t }: { t: TicketStrings }) {
  return (
    <Button asChild variant="outline" className="min-h-11 rounded-full">
      <Link to="/staff"><ArrowLeft className="h-4 w-4 rtl:rotate-180" />{t.back}</Link>
    </Button>
  );
}

function DocumentReview({ d, t, lang }: { d: TicketDetail; t: TicketStrings; lang: 'en' | 'ar' }) {
  const tk = d.ticket;
  const latest = d.uploads.find((u) => u.isLatest) ?? d.uploads[0];
  const slotsForDoc = d.slots.filter((sl) => sl.documentCode === tk.document_code);
  const [selected, setSelected] = useState<string | null>(null);
  const [showVersions, setShowVersions] = useState(false);
  useEffect(() => setSelected(null), [tk.id]);
  const current = d.uploads.find((u) => u.id === selected) ?? latest;

  if (!tk.document_code) {
    return (
      <section className="space-y-3 rounded-3xl border border-border bg-card p-5">
        <h2 className="text-lg font-bold">{t.exceptionTitle}</h2>
        <dl className="space-y-2 text-sm">
          {d.exception?.words && <div><dt className="text-[0.8125rem] text-muted-foreground">{t.exceptionWords}</dt><dd>{d.exception.words}</dd></div>}
          {d.exception?.checked && <div><dt className="text-[0.8125rem] text-muted-foreground">{t.exceptionChecked}</dt><dd>{d.exception.checked}</dd></div>}
          <div><dt className="text-[0.8125rem] text-muted-foreground">{t.exceptionReason}</dt><dd>{d.exception?.detail ?? '—'}</dd></div>
        </dl>
      </section>
    );
  }

  const pc = d.precheck;
  const flags: string[] = [];
  if (tk.possible_alteration) flags.push(t.flagAlteration);
  if (pc && !pc.onChecklist) flags.push(t.flagNotRequired);
  if (pc?.ruleFailed) flags.push(t.flagRuleFailed(pc.ruleFailed));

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
            <p className="truncate text-sm font-semibold" title={current.fileName}>{current.fileName} <span className="font-normal text-muted-foreground">· {current.uploadedAt.slice(0, 16).replace('T', ' ')}</span></p>
            {d.uploads.length > 1 && <Button type="button" variant="ghost" className="min-h-9 rounded-full text-[0.8125rem]" onClick={() => setShowVersions((v) => !v)}>{showVersions ? t.hideVersions : t.versions(d.uploads.length)}</Button>}
          </div>
          {showVersions && (
            <ul className="divide-y divide-border rounded-2xl border border-border text-sm">
              {d.uploads.map((u) => (
                <li key={u.id}><button type="button" onClick={() => setSelected(u.id)} className={cn('grid w-full grid-cols-[minmax(0,1fr)_auto] gap-2 px-3 py-2 text-start hover:bg-tint/60', current.id === u.id && 'bg-tint')}>
                  <span className="truncate">{u.fileName} · {u.uploadedAt.slice(0, 16).replace('T', ' ')}</span>
                  <span className="text-[0.8125rem] text-muted-foreground">{u.isLatest ? t.latest : t.earlier}</span>
                </button></li>
              ))}
            </ul>
          )}
          <Preview customerId={tk.customer_id} uploadId={current.id} mimeType={current.mimeType} pages={current.pageCount} t={t} />
        </>
      ) : <p className="text-sm text-muted-foreground">{t.noFile}</p>}

      {pc && current && (
        <div className="space-y-3 rounded-2xl border border-dashed border-border bg-muted/30 p-4" data-testid="precheck">
          <div>
            <h3 className="font-bold">{t.precheckTitle}</h3>
            <p className="text-[0.8125rem] text-muted-foreground">{t.precheckNote}</p>
          </div>
          <ul className="space-y-2 text-sm">
            {(['rightType', 'readable', 'valid', 'matches', 'language'] as const).map((k) => (
              <li key={k} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2">
                <Mark m={pc[k]} t={t} />
                <div className="min-w-0">
                  <p>{t.checks[k]}{pc[k] === 'unknown' && <span className="text-muted-foreground"> · {t.personChecks}</span>}</p>
                  {k === 'valid' && (
                    <p className="text-[0.8125rem] text-muted-foreground">
                      {pc.rule && t.rule(pc.rule.valid_rule, pc.rule.issued_within)}{pc.cutoffDate && <> {t.cutoff(pc.cutoffDate)}</>}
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

function Resolution({ d, t, lang, actor, onDone }: { d: TicketDetail; t: TicketStrings; lang: 'en' | 'ar'; actor: ReturnType<typeof getActor>; onDone: () => void }) {
  const tk = d.ticket;
  const options = useMemo(() => outcomesFor(actor, tk), [actor, tk]);
  const custLang = d.profile?.preferredLanguage ?? 'en';
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [reason, setReason] = useState<ReasonKey | null>(null);
  const [message, setMessage] = useState('');
  const [note, setNote] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const resolveFn = useServerFn(resolveTicket);
  const hasFile = d.uploads.length > 0;
  useEffect(() => { setOutcome(null); setReason(null); setMessage(''); setNote(''); setErr(null); }, [tk.id, tk.status]);

  const docLabel = tk.document_code ? docName(tk.document_code, d.slots.find((sl) => sl.documentCode === tk.document_code)?.documentType ?? null, custLang).toLowerCase() : '';
  const pickReason = (r: ReasonKey) => {
    setReason(r);
    setMessage(messageTemplate(r, custLang, { doc: custLang === 'ar' ? docLabel : docLabel, cutoffDate: d.precheck?.cutoffDate ?? null, issuedWithin: d.precheck?.rule?.issued_within ?? null, today: new Date(Date.now() + 4 * 3_600_000).toISOString().slice(0, 10) }));
  };
  const m = useMutation({
    mutationFn: () => resolveFn({ data: { ticketId: tk.id, outcome: outcome!, reasonKey: outcome && asksCustomer(outcome) ? reason : null,
      message: outcome && asksCustomer(outcome) ? message : null, note: note || null, lang: custLang } }),
    onSuccess: () => { setSent(true); setErr(null); onDone(); },
    onError: (e) => setErr(e instanceof Error ? e.message : 'Error'),
  });

  if (options.length === 0) {
    return <><section className="rounded-3xl border border-border bg-card p-5 text-sm text-muted-foreground">{sent ? t.sent : t.noOutcomes}</section><StaffAskAI key={tk.id} lang={lang} customerId={tk.customer_id} draftLang={custLang} onUse={null} /></>;
  }
  const msgProblem = outcome && asksCustomer(outcome) ? (reason ? messageProblem(message) : t.pickReason) : null;
  const noteMissing = outcome && needsNote(outcome) && !note.trim();
  return (
    <>
    <StaffAskAI key={tk.id} lang={lang} customerId={tk.customer_id} draftLang={custLang} onUse={outcome && asksCustomer(outcome) ? setMessage : null} />
    <section className="space-y-4 rounded-3xl border border-border bg-card p-5" aria-labelledby="resolution-h">
      <h2 id="resolution-h" className="text-lg font-bold">{t.resolution}</h2>
      <fieldset className="space-y-2">
        <legend className="text-[0.8125rem] font-semibold text-muted-foreground">{t.outcome}</legend>
        {options.map((o) => (
          <label key={o} className={cn(!hasFile && (o === 'pass_to_compliance' || o === 'accept_document') && 'cursor-not-allowed opacity-50', 'flex min-h-11 cursor-pointer items-center gap-3 rounded-2xl border px-4 py-2 text-sm', outcome === o ? 'border-primary bg-tint' : 'border-border')}>
            <input type="radio" name="outcome" value={o} disabled={!hasFile && (o === 'pass_to_compliance' || o === 'accept_document')} checked={outcome === o} onChange={() => { setOutcome(o); setSent(false); }} className="accent-primary" />
            <span>{t.outcomes[o]}</span>
          </label>
        ))}
      </fieldset>

      {outcome && asksCustomer(outcome) && (
        <>
          <label className="block space-y-1 text-sm">
            <span className="text-[0.8125rem] font-semibold text-muted-foreground">{t.reason}</span>
            <select value={reason ?? ''} onChange={(e) => pickReason(e.target.value as ReasonKey)} className="min-h-11 w-full rounded-full border border-border bg-background px-3 text-sm">
              <option value="" disabled>{t.pickReason}</option>
              {REASONS.map((r) => <option key={r} value={r}>{t.reasons[r]}</option>)}
            </select>
          </label>
          <label className="block space-y-1 text-sm">
            <span className="text-[0.8125rem] font-semibold text-muted-foreground">{t.message(t.langName[custLang])}</span>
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
        <span className="text-[0.8125rem] font-semibold text-muted-foreground">{outcome && needsNote(outcome) ? `${t.noteRequired} · ${t.note}` : t.note}</span>
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={2000} className="bg-muted/40" />
      </label>

      {(err || (outcome && msgProblem && message)) && <p role="alert" className="text-sm text-destructive">{err ?? msgProblem}</p>}
      {sent && <p role="status" className="text-sm font-semibold text-success">{t.sent}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[0.8125rem] text-muted-foreground">{t.resolutionSource}</span>
        <Button type="button" disabled={!outcome || !!msgProblem || !!noteMissing || m.isPending} onClick={() => m.mutate()}
          className="min-h-11 rounded-full bg-gold px-6 font-semibold text-gold-foreground hover:bg-gold/90">{t.send}</Button>
      </div>
    </section>
    </>
  );
}

function Sidebar({ d, t, s, lang }: { d: TicketDetail; t: TicketStrings; s: StaffStrings; lang: 'en' | 'ar' }) {
  const tk = d.ticket;
  const ready = d.slots.filter((sl) => sl.held || sl.latest?.reviewStatus === 'checked' || sl.latest?.reviewStatus === 'decided').length;
  const stateOf = (sl: TicketDetail['slots'][number]) => sl.held ? 'held' : (sl.documentCode === tk.document_code && tk.status === 'waiting_on_customer') ? 'requested' : !sl.latest ? 'none' : sl.latest.reviewStatus;
  return (
    <aside className="min-w-0 space-y-4" aria-label={t.where}>
      <section className="space-y-3 rounded-3xl border border-border bg-card p-5">
        <h2 className="text-lg font-bold">{t.where}</h2>
        <ol className="space-y-1.5 text-sm">
          {t.progress.map((p, i) => (
            <li key={p} aria-current={i === d.step ? 'step' : undefined} className={cn('flex items-center gap-2', i === d.step ? 'font-semibold text-primary' : i < d.step ? 'text-foreground' : 'text-muted-foreground')}>
              <span className={cn('inline-block h-2.5 w-2.5 shrink-0 rounded-full', i < d.step ? 'bg-primary' : i === d.step ? 'bg-lime ring-2 ring-primary' : 'bg-muted')} />{p}
            </li>
          ))}
        </ol>
      </section>

      <section className="space-y-3 rounded-3xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold">{t.checklist}</h2>
          <span className="text-[0.8125rem] font-semibold text-primary">{t.ready(ready, d.slots.length)}</span>
        </div>
        {DOCUMENT_GROUPS.map((g) => {
          const items = d.slots.filter((sl) => (g.codes as readonly string[]).includes(sl.documentCode));
          if (!items.length) return null;
          return (
            <div key={g.key} className="space-y-1">
              <ul className="space-y-1">
                {items.map((sl) => {
                  const mine = sl.documentCode === tk.document_code;
                  return (
                    <li key={`${sl.documentCode}:${sl.slot}`} className={cn('rounded-xl px-2.5 py-1.5 text-[0.8125rem]', mine ? 'bg-tint ring-1 ring-primary/40' : '')}>
                      <p className="font-semibold">{sl.documentCode} · {docName(sl.documentCode, sl.documentType, lang)}{sl.slots > 1 ? ` ${sl.slot}/${sl.slots}` : ''}</p>
                      <p className="text-muted-foreground">{t.itemState[stateOf(sl)]}</p>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </section>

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
          <Link to="/staff" search={{ customer: tk.customer_id }} className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">{t.fullProfile}</Link>
        </section>
      )}

      <section className="space-y-2 rounded-3xl border border-border bg-card p-5 text-sm">
        <h2 className="text-lg font-bold">{t.contact}</h2>
        <p><span className="text-muted-foreground">{t.language}: </span>{t.langName[d.profile?.preferredLanguage ?? 'en']}</p>
        <p>{t.remindersSent(d.contact.reminders, d.contact.lastReminder?.slice(0, 10) ?? null)}</p>
        <div>
          <p className="text-muted-foreground">{t.lastMessage}</p>
          <p className="whitespace-pre-wrap">{d.contact.lastMessage?.body ?? t.noMessage}</p>
        </div>
      </section>

      <section className="space-y-3 rounded-3xl border border-border bg-card p-5" data-testid="ticket-history">
        <h2 className="text-lg font-bold">{t.history}</h2>
        {d.history.length === 0 ? <p className="text-sm text-muted-foreground">{t.noHistory}</p> : (
          <ol className="relative space-y-3 border-s border-border ps-4 text-[0.8125rem]">
            {d.history.map((h) => (
              <li key={h.id} className="space-y-0.5">
                <span className="absolute -start-1.5 mt-1 h-3 w-3 rounded-full bg-primary" aria-hidden />
                <p className="font-semibold">{t.historyActions[h.action] ?? s.historyActions[h.action] ?? h.action}</p>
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
    </aside>
  );
}
