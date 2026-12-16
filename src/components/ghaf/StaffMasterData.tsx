import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Check, Copy, Plus, Undo2, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { useAppState } from './app-state';
import { DocumentSetupPanel } from './DocumentSetupPanel';
import { DESK_STRINGS } from '@/lib/staff-desk-i18n';
import { STAFF_STRINGS } from '@/lib/staff-i18n';
import { SETUP_STRINGS } from '@/lib/setup-i18n';
import { ISSUE_OPTIONS, VALID_RULE_OPTIONS } from '@/lib/document-setup';
import { requirements } from '@/lib/document-check';
import { AUDIENCE_CATEGORIES, type AudienceCategory } from '@/lib/customer-directory';
import { audienceIds, canAddDocumentType, canManageTeam, CREATABLE_ROLES, newDocumentTypeSchema, suggestCode, UNDO_MINUTES, type Audience } from '@/lib/master-data';
import { addDocumentType, createStaffUser, getDocumentTypes, getTeam, undoDocumentType } from '@/lib/master-data.functions';
import { getCustomerDirectory } from '@/lib/staff.functions';
import type { StaffActor } from '@/lib/staff';
import { cn } from '@/lib/utils';

export type MasterView = 'types' | 'team' | 'rules' | 'approvals';
const field = 'min-h-11 w-full min-w-0 rounded-xl border border-border bg-background px-3 py-2 text-sm';

export function StaffMasterData({ actor, view, onView }: { actor: StaffActor; view: MasterView; onView: (v: MasterView) => void }) {
  const { lang } = useAppState();
  const m = DESK_STRINGS[lang].md;
  const isSco = actor.role === 'senior_compliance_officer';
  const views: [MasterView, string][] = [['types', m.types], ...(isSco ? [['team', m.team] as [MasterView, string]] : []), ['rules', m.rules], ...(isSco ? [['approvals', SETUP_STRINGS[lang].approvals] as [MasterView, string]] : [])];
  const shown = views.some(([v]) => v === view) ? view : 'types';
  return (
    <div className="space-y-4" data-testid="master-data">
      <section className="rounded-3xl border border-border bg-card p-5">
        <h1 className="text-2xl font-extrabold">{m.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{m.sub}</p>
        <nav className="mt-4 flex flex-wrap gap-1 overflow-hidden border-b border-border" aria-label={m.title}>
          {views.map(([v, label]) => (
            <button key={v} type="button" onClick={() => onView(v)} aria-current={shown === v ? 'page' : undefined}
              className={cn('-mb-px min-h-11 border-b-2 px-4 text-sm font-semibold', shown === v ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground')}>
              {label}
            </button>
          ))}
        </nav>
      </section>
      {shown === 'types' && <DocumentTypes actor={actor} />}
      {shown === 'team' && isSco && <Team />}
      {shown === 'rules' && <DocumentSetupPanel actor={actor} />}
      {shown === 'approvals' && isSco && <DocumentSetupPanel actor={actor} approvals />}
    </div>
  );
}

function useCountdown(until: string | null) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (!until) return; const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, [until]);
  return until ? Math.max(0, Math.round((Date.parse(until) - now) / 1000)) : 0;
}

function DocumentTypes({ actor }: { actor: StaffActor }) {
  const { lang } = useAppState();
  const m = DESK_STRINGS[lang].md;
  const qc = useQueryClient();
  const fetchTypes = useServerFn(getDocumentTypes);
  const undoFn = useServerFn(undoDocumentType);
  const { data, isPending, isError } = useQuery({ queryKey: ['master_document_types'], queryFn: () => fetchTypes() });
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [err, setErr] = useState('');
  const left = useCountdown(data?.undo?.effectiveAt ?? null);
  const undo = useMutation({
    mutationFn: (batchId: string) => undoFn({ data: { batchId } }),
    onSuccess: () => { setNotice(m.undone); setErr(''); void qc.invalidateQueries({ queryKey: ['master_document_types'] }); void qc.invalidateQueries({ queryKey: ['customer_directory'] }); },
    onError: (e) => setErr(e instanceof Error ? e.message : String(e)),
  });
  const canAdd = canAddDocumentType(actor.role);
  const timeFmt = (iso: string) => new Intl.DateTimeFormat(lang === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Dubai' }).format(new Date(iso));

  return (
    <section className="space-y-4 rounded-3xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted-foreground">{m.typesSub}</p>
        {canAdd ? <Button className="min-h-11 rounded-full" onClick={() => { setOpen(true); setNotice(''); }}><Plus className="size-4" />{m.add}</Button>
          : <p className="text-[0.8125rem] text-muted-foreground">{m.readOnly}</p>}
      </div>
      {data?.undo && left > 0 && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-tint px-4 py-3 text-sm">
          <span><strong>{data.undo.code}</strong> · {m.willAsk(data.undo.count)}. {m.undoUntil(timeFmt(data.undo.effectiveAt))} <span className="tabular-nums">({Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')})</span></span>
          <Button variant="outline" className="min-h-10 rounded-full" disabled={undo.isPending} onClick={() => undo.mutate(data.undo!.batchId)}><Undo2 className="size-4" />{m.undo}</Button>
        </div>
      )}
      {notice && <p role="status" className="rounded-2xl bg-success/15 px-4 py-3 text-sm font-medium text-success">{notice}</p>}
      {err && <p role="alert" className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{err}</p>}
      {isPending ? <Skeleton className="h-60 w-full rounded-2xl" /> : isError ? <p role="alert" className="text-sm text-destructive">{STAFF_STRINGS[lang].flags.error}</p> : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[52rem] border-collapse text-sm">
            <thead><tr className="border-b border-border text-[0.8125rem] text-muted-foreground">
              {[m.cols.code, m.cols.name, m.cols.valid, m.cols.within, m.cols.who, m.cols.asked].map((h) => <th key={h} className="whitespace-nowrap px-3 py-2.5 text-start font-semibold">{h}</th>)}
            </tr></thead>
            <tbody className="divide-y divide-border">
              {(data?.types ?? []).map((t) => (
                <tr key={t.document_code} data-testid="doc-type-row">
                  <td className="whitespace-nowrap px-3 py-2.5"><span className="rounded-md bg-muted px-2 py-0.5 font-mono text-[0.8125rem] font-bold">{t.document_code}</span></td>
                  <td className="px-3 py-2.5 font-medium">{t.document_type ?? '—'}{t.addedHere && <span className="ms-2 rounded-full bg-tint px-2 py-0.5 text-[0.75rem] font-semibold text-primary">{m.addedHere}</span>}</td>
                  <td className="px-3 py-2.5 text-muted-foreground">{t.valid_rule ?? '—'}</td>
                  <td className="px-3 py-2.5 text-muted-foreground">{t.issued_within ?? '—'}</td>
                  <td className="max-w-[16rem] truncate px-3 py-2.5 text-muted-foreground" title={t.who_sends_it ?? ''}>{t.who_sends_it ?? '—'}</td>
                  <td className="px-3 py-2.5 tabular-nums">{t.openRequests || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-[0.75rem] text-muted-foreground">Source: document_rules, customer_document_requests (Doc07 s3, s6)</p>
        </div>
      )}
      {canAdd && open && (
        <NewTypeWizard taken={new Set((data?.types ?? []).map((t) => t.document_code))} onClose={() => setOpen(false)}
          onSaved={(code, n) => { setOpen(false); setNotice(m.saved(code, n)); void qc.invalidateQueries({ queryKey: ['master_document_types'] }); void qc.invalidateQueries({ queryKey: ['customer_directory'] }); }} />
      )}
    </section>
  );
}

function NewTypeWizard({ taken, onClose, onSaved }: { taken: Set<string>; onClose: () => void; onSaved: (code: string, n: number) => void }) {
  const { lang } = useAppState();
  const k = DESK_STRINGS[lang]; const m = k.md;
  const [step, setStep] = useState(1);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [codeTouched, setCodeTouched] = useState(false);
  const [whyEn, setWhyEn] = useState('');
  const [whyAr, setWhyAr] = useState('');
  const [source, setSource] = useState('');
  const [validRule, setValidRule] = useState<(typeof VALID_RULE_OPTIONS)[number]>('Not expired');
  const [issuedWithin, setIssuedWithin] = useState<(typeof ISSUE_OPTIONS)[number]>('No limit');
  const [kind, setKind] = useState<Audience['kind']>('all');
  const [cats, setCats] = useState<AudienceCategory[]>([]);
  const [idsText, setIdsText] = useState('');
  const [err, setErr] = useState('');
  const fetchDir = useServerFn(getCustomerDirectory);
  const { data: dir = [] } = useQuery({ queryKey: ['customer_directory'], queryFn: () => fetchDir() });
  const addFn = useServerFn(addDocumentType);
  const shownCode = codeTouched ? code : suggestCode(name, taken);
  const ids = [...new Set(idsText.toUpperCase().split(/[\s,;]+/).filter((x) => /^CU-\d{5}$/.test(x)))];
  const audience: Audience = kind === 'all' ? { kind: 'all' } : kind === 'categories' ? { kind: 'categories', categories: cats } : { kind: 'customers', ids };
  const count = useMemo(() => (kind === 'categories' && !cats.length) || (kind === 'customers' && !ids.length) ? 0 : audienceIds(dir, audience).length, [dir, kind, cats, idsText]); // eslint-disable-line react-hooks/exhaustive-deps
  const payload = { code: shownCode, name, whyEn, whyAr, source, validRule, issuedWithin, audience };
  const parsed = newDocumentTypeSchema.safeParse(payload);
  const issues = parsed.success ? [] : parsed.error.issues.map((i) => String(i.path[0] ?? ''));
  const step1ok = !['code', 'name', 'whyEn', 'whyAr', 'source'].some((p) => issues.includes(p)) && !taken.has(shownCode);
  const req = requirements({ valid_rule: validRule, issued_within: issuedWithin }, { confirmations: {} });
  const save = useMutation({
    mutationFn: () => addFn({ data: payload }),
    onSuccess: (r) => onSaved(r.code, r.count),
    onError: (e) => setErr(e instanceof Error ? e.message : String(e)),
  });
  const titles = [m.s1, m.s2, m.s3];
  const subs = [m.s1sub, m.s2sub, m.s3sub];
  const tests = [m.basics, ...(req.dates.includes('expiryDate') ? [`${m.valid}: ${validRule}`] : []), ...(req.months ? [`${m.within}: ${issuedWithin}`] : []), ...(req.confirmations.length || req.address ? [validRule] : [])];
  const radio = (v: Audience['kind'], title: string, sub: string) => (
    <label className={cn('flex cursor-pointer gap-3 rounded-2xl border p-4', kind === v ? 'border-primary bg-tint/50' : 'border-border')}>
      <input type="radio" name="audience" className="mt-1 size-4 accent-[var(--primary)]" checked={kind === v} onChange={() => setKind(v)} />
      <span><span className="block font-semibold">{title}</span><span className="text-[0.8125rem] text-muted-foreground">{sub}</span></span>
    </label>
  );

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <p className="text-[0.75rem] font-semibold uppercase tracking-wide text-muted-foreground">{m.step(step)}</p>
          <DialogTitle>{titles[step - 1]}</DialogTitle>
          <DialogDescription>{subs[step - 1]}</DialogDescription>
        </DialogHeader>
        <ol className="grid grid-cols-3 gap-2" aria-hidden>{[1, 2, 3].map((n) => <li key={n} className={cn('h-1.5 rounded-full', n <= step ? 'bg-primary' : 'bg-muted')} />)}</ol>

        {step === 1 && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-[1fr_9rem]">
              <label className="space-y-1 text-sm font-medium">{m.name}<input className={field} value={name} maxLength={120} placeholder={m.namePh} onChange={(e) => setName(e.target.value)} /></label>
              <label className="space-y-1 text-sm font-medium">{m.code}<input className={cn(field, 'font-mono uppercase')} value={shownCode} maxLength={3}
                onChange={(e) => { setCodeTouched(true); setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, '')); }} aria-describedby="code-help" /></label>
            </div>
            <p id="code-help" className={cn('-mt-2 text-[0.75rem]', taken.has(shownCode) ? 'text-destructive' : 'text-muted-foreground')}>{m.codeHelp}</p>
            <label className="block space-y-1 text-sm font-medium">{m.whyEn}<textarea className={cn(field, 'min-h-20')} value={whyEn} maxLength={600} placeholder={m.whyPh} onChange={(e) => setWhyEn(e.target.value)} /></label>
            <label className="block space-y-1 text-sm font-medium">{m.whyAr}<textarea dir="rtl" className={cn(field, 'min-h-20')} value={whyAr} maxLength={600} placeholder={m.whyPh} onChange={(e) => setWhyAr(e.target.value)} /></label>
            <label className="block space-y-1 text-sm font-medium">{m.source}<input className={field} value={source} maxLength={200} placeholder={m.sourcePh} onChange={(e) => setSource(e.target.value)} /></label>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <label className="block space-y-1 text-sm font-medium">{m.valid}<select className={field} value={validRule} onChange={(e) => setValidRule(e.target.value as typeof validRule)}>{VALID_RULE_OPTIONS.map((o) => <option key={o}>{o}</option>)}</select></label>
            <label className="block space-y-1 text-sm font-medium">{m.within}<select className={field} value={issuedWithin} onChange={(e) => setIssuedWithin(e.target.value as typeof issuedWithin)}>{ISSUE_OPTIONS.map((o) => <option key={o}>{o}</option>)}</select></label>
            <div className="rounded-2xl border border-border bg-muted/40 p-4 text-sm">
              <p className="font-semibold">{m.willTest}</p>
              <ul className="mt-2 space-y-1">{tests.map((t) => <li key={t} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />{t}</li>)}</ul>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-3">
            {radio('all', m.all, m.allSub)}
            {radio('categories', m.some, m.someSub)}
            {kind === 'categories' && (
              <div className="flex flex-wrap gap-2 ps-7">
                {AUDIENCE_CATEGORIES.map((c) => {
                  const on = cats.includes(c);
                  return <button key={c} type="button" aria-pressed={on} onClick={() => setCats((p) => on ? p.filter((x) => x !== c) : [...p, c])}
                    className={cn('min-h-9 rounded-full border px-3 text-[0.8125rem] font-medium', on ? 'border-primary bg-primary text-primary-foreground' : 'border-border')}>{k.cats[c]}</button>;
                })}
              </div>
            )}
            {radio('customers', m.chosen, m.chosenSub)}
            {kind === 'customers' && <textarea className={cn(field, 'ms-7 min-h-16 w-[calc(100%-1.75rem)] font-mono')} placeholder="CU-00436, CU-00512" value={idsText} onChange={(e) => setIdsText(e.target.value)} aria-label={m.chosen} />}
            <div className="space-y-2 rounded-2xl border border-dashed border-border p-4 text-sm">
              <p className="text-[0.75rem] font-semibold uppercase tracking-wide text-muted-foreground">{m.preview}</p>
              <p className="font-semibold">{shownCode} · {name || m.namePh}</p>
              <p className="text-muted-foreground">{lang === 'ar' ? whyAr : whyEn}</p>
            </div>
            <p className="text-sm"><strong className="tabular-nums">{m.willAsk(count)}</strong>. {m.goesLive(UNDO_MINUTES)}</p>
          </div>
        )}

        {err && <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">{err}</p>}
        <div className="flex flex-wrap justify-between gap-2 border-t border-border pt-4">
          <Button variant="ghost" className="min-h-11 rounded-full" onClick={step === 1 ? onClose : () => setStep(step - 1)}>{step === 1 ? m.cancel : m.back}</Button>
          {step < 3 ? <Button className="min-h-11 rounded-full" disabled={step === 1 && !step1ok} onClick={() => setStep(step + 1)}>{m.next}</Button>
            : <Button className="min-h-11 rounded-full" disabled={!parsed.success || count === 0 || save.isPending} onClick={() => { setErr(''); save.mutate(); }}>{m.save}</Button>}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Team() {
  const { lang } = useAppState();
  const m = DESK_STRINGS[lang].md; const s = STAFF_STRINGS[lang];
  const qc = useQueryClient();
  const teamFn = useServerFn(getTeam);
  const createFn = useServerFn(createStaffUser);
  const { data = [], isPending } = useQuery({ queryKey: ['staff_team'], queryFn: () => teamFn() });
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState<(typeof CREATABLE_ROLES)[number]>('service_officer');
  const [made, setMade] = useState<{ id: string; password: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState('');
  const create = useMutation({
    mutationFn: () => createFn({ data: { role } }),
    onSuccess: (r) => { setMade(r); setErr(''); void qc.invalidateQueries({ queryKey: ['staff_team'] }); void qc.invalidateQueries({ queryKey: ['staff_list'] }); },
    onError: (e) => setErr(e instanceof Error ? e.message : String(e)),
  });
  const close = () => { setOpen(false); setMade(null); setCopied(false); setErr(''); };
  const dateFmt = (iso: string) => new Intl.DateTimeFormat(lang === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Dubai' }).format(new Date(iso));
  return (
    <section className="space-y-4 rounded-3xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="text-sm text-muted-foreground">{m.teamSub}</p>
        {canManageTeam('senior_compliance_officer') && <Button className="min-h-11 rounded-full" onClick={() => setOpen(true)}><UserPlus className="size-4" />{m.createUser}</Button>}
      </div>
      {isPending ? <Skeleton className="h-40 w-full rounded-2xl" /> : (
        <table className="w-full border-collapse text-sm">
          <thead><tr className="border-b border-border text-[0.8125rem] text-muted-foreground">{[m.teamCols.id, m.teamCols.role, m.teamCols.since, m.teamCols.open].map((h) => <th key={h} className="whitespace-nowrap px-3 py-2.5 text-start font-semibold">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-border">
            {data.map((p) => (
              <tr key={p.id} data-testid="team-row">
                <td className="px-3 py-2.5 font-mono font-bold">{p.id}</td>
                <td className="px-3 py-2.5 capitalize">{s.roles[p.role]}</td>
                <td className="px-3 py-2.5 text-muted-foreground">{p.createdAt ? dateFmt(p.createdAt) : '—'}</td>
                <td className="px-3 py-2.5 tabular-nums">{p.openTickets}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Dialog open={open} onOpenChange={(o) => { if (!o) close(); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>{made ? m.created(made.id) : m.newUser}</DialogTitle><DialogDescription>{made ? m.pwNote : m.newUserSub}</DialogDescription></DialogHeader>
          {made ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-border bg-muted/40 px-4 py-3">
                <div><p className="text-[0.75rem] text-muted-foreground">{m.teamCols.id}</p><p className="font-mono text-lg font-bold">{made.id}</p></div>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-warning/60 bg-warning/10 px-4 py-3">
                <code className="break-all font-mono text-base font-bold" data-testid="one-time-password">{made.password}</code>
                <Button variant="outline" size="sm" className="min-h-9 shrink-0 rounded-full" onClick={() => { void navigator.clipboard?.writeText(made.password); setCopied(true); }}>{copied ? <Check className="size-4" /> : <Copy className="size-4" />}{copied ? m.copied : m.copy}</Button>
              </div>
              <div className="flex justify-end"><Button className="min-h-11 rounded-full" onClick={close}>{m.done}</Button></div>
            </div>
          ) : (
            <div className="space-y-3">
              <fieldset className="space-y-2"><legend className="text-sm font-medium">{m.role}</legend>
                {CREATABLE_ROLES.map((r) => (
                  <label key={r} className={cn('flex cursor-pointer gap-3 rounded-2xl border p-3', role === r ? 'border-primary bg-tint/50' : 'border-border')}>
                    <input type="radio" name="new-role" className="mt-1 size-4" checked={role === r} onChange={() => setRole(r)} />
                    <span><span className="block font-semibold capitalize">{s.roles[r]}</span><span className="text-[0.8125rem] text-muted-foreground">{m.roleHelp[r]}</span></span>
                  </label>
                ))}
              </fieldset>
              {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
              <div className="flex justify-end gap-2"><Button variant="ghost" className="min-h-11 rounded-full" onClick={close}>{m.cancel}</Button><Button className="min-h-11 rounded-full" disabled={create.isPending} onClick={() => create.mutate()}>{m.create}</Button></div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
