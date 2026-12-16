import { ruleText } from '@/lib/rule-text';
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { registerUpload } from '@/lib/documents.functions';
import { safeFileName } from '@/lib/documents';
import { DOCUMENTS_STRINGS, docName } from '@/lib/documents-i18n';
import { DocumentsLibrary, documentsQueryKey, slotLabel, useMyDocuments } from './DocumentsLibrary';
import { useServerFn } from '@tanstack/react-start';
import { BackBar } from './BackBar';
import { Camera, Check, CheckCircle2, FileText, LoaderCircle, Trash2, Upload } from 'lucide-react';
import { addDays, differenceInCalendarDays, format, parseISO, subMonths } from 'date-fns';
import { cutoffFor, cutoffText } from '@/lib/cutoff';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { answersComplete, answersSchema, requirements, type CheckAnswers, type CheckResult } from '@/lib/document-check';
import { getDocumentCheckDay, submitDocumentCheck } from '@/lib/document-check.functions';
import { CHECK_STRINGS } from '@/lib/i18n';
import { expiryChipTone } from '@/lib/reminders';
import { type ReviewRow } from '@/lib/review';
import { cn } from '@/lib/utils';
import { useAppState } from './app-state';
import { OutcomeBanner } from './OutcomeBanner';
import { openExtraDocument } from '@/lib/document-setup.functions';
import { ExtraRequestInfo } from './ExtraRequestInfo';
import { getShareTargets, registerSharedUpload, type ShareTarget } from '@/lib/shared-uploads.functions';
import { BUSINESS_STRINGS, businessTypeLabel } from '@/lib/businesses-i18n';
import { saveHandover } from '@/lib/handover.functions';
import { sampleDocumentBlob } from '@/lib/sample-document';
import { SAMPLE_KINDS, SAMPLE_UPLOAD_STRINGS, sampleIsTooOld, sampleUpload, type SampleUploadKind } from '@/lib/sample-upload';
import { aiMayRead, DATE_KEYS, fillDates, type FileReading, type ReadDates } from '@/lib/file-reading';
import { prepareFile } from '@/lib/file-reading-client';
import { readUploadedFile } from '@/lib/file-reading.functions';
import { FILE_READING_STRINGS } from '@/lib/file-reading-i18n';
import { FileReadingStatus, UnclearFile } from './FileReading';
import { isSentBusinessSlot, requestedDocumentCounts, sharedFileAnswers } from '@/lib/businesses';

export function DocumentsPanel({ rows, selected, onSelect, onBack, onPerson, embedded = false }: {
  rows: ReviewRow[]; selected: string | null; onSelect: (key: string | null) => void; onBack: () => void; onPerson: () => void; embedded?: boolean;
}) {
  const { t, lang, customerId, checkResults } = useAppState();
  const c = CHECK_STRINGS[lang];
  const [code, slotText] = (selected ?? '').split(':');
  const slot = Math.max(1, Number(slotText ?? '1') || 1);
  const current = selected ? rows.find((r) => r.document_code === code) : undefined;
  const documents=useMyDocuments();
  const qc = useQueryClient();
  const openFn = useServerFn(openExtraDocument);
  const openMutation = useMutation({ mutationFn: (id: string) => openFn({ data: { id } }), onSuccess: () => { void qc.invalidateQueries({ queryKey: ['periodic_review', customerId] }); void qc.invalidateQueries({ queryKey: ['documents', customerId] }); } });
  const requestId = current?.extraRequest?.id;
  useEffect(() => { if (requestId && !current?.extraRequest?.openedAt && !current?.extraRequest?.sentAt) openMutation.mutate(requestId); }, [requestId]);
  const slots=documents.data?.slots ?? [];
  const {remaining:remainingCount} = requestedDocumentCounts(slots);
  const selectedSlot=slots.find(s=>s.documentCode===code&&s.slot===slot);
  if (!current) {
    return <section className="space-y-6">
      {!embedded && <BackBar spaced={false} inPage trail={[c.heading]} onBack={onBack} />}
      <DocumentsLibrary embedded={embedded} onUpload={(docCode, docSlot) => onSelect(`${docCode}:${docSlot}`)} onPerson={onPerson} />
    </section>;
  }
  const slotName = (current.slots ?? 1) > 1 ? slotLabel({ documentCode: current.document_code, documentType: '', slot, slots: current.slots ?? 1, held: false, latest: null }, DOCUMENTS_STRINGS[lang]) : null;
  return <section className="space-y-6">
    <BackBar spaced={false} inPage trail={[t.nav.overview, embedded ? t.nav.vault : DOCUMENTS_STRINGS[lang].heading, c.heading]} onBack={() => onSelect(null)} />
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h1 className="text-3xl font-bold">{c.heading}</h1>
      {remainingCount > 0 && (
        <span className="text-[0.8125rem] font-medium text-muted-foreground">{t.minutesLeft(remainingCount * 2)}</span>
      )}
    </div>
    <ExtraRequestInfo request={current.extraRequest} />
    {slotName && <p className="text-sm font-semibold text-primary">{slotName}</p>}
    <DocumentForm key={`${customerId}:${current.document_code}:${slot}`} row={current} slot={slot} remainingAfterPass={Math.max(0, remainingCount - (selectedSlot&&isSentBusinessSlot(selectedSlot) ? 0 : 1))} onPerson={onPerson} />
  </section>;
}

function PillChoice({ label, value, options, onChange }: {
  label: string; value: string | undefined; options: { value: string; label: string }[]; onChange: (value: string) => void;
}) {
  return <fieldset className="space-y-2">
    <legend className="text-sm font-medium">{label}</legend>
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => {
        const active = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={cn(
              'min-h-11 rounded-full border px-4 py-2 text-sm font-semibold transition-colors',
              active ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-foreground hover:bg-tint',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  </fieldset>;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function DocumentForm({ row, slot, remainingAfterPass, onPerson, targetId, sharedSource, initialFile }: { row: ReviewRow; slot: number; remainingAfterPass: number; onPerson: () => void; targetId?: string; sharedSource?: { customerId: string; uploadId: string }; initialFile?: File }) {
  const queryClient = useQueryClient();
  const sendUpload = useServerFn(registerUpload);
  const d = DOCUMENTS_STRINGS[useAppState().lang];
  const { t, lang, customerId: activeCustomerId, currentCustomer, recordCheck, checkResults } = useAppState();
  const customerId = targetId ?? activeCustomerId;
  const b = BUSINESS_STRINGS[lang];
  const shareFn = useServerFn(registerSharedUpload);
  const targetsFn = useServerFn(getShareTargets);
  const personFn = useServerFn(saveHandover);
  const targetsQuery = useQuery({queryKey:["share_targets",customerId,row.document_code],queryFn:()=>targetsFn({data:{customerId,documentCode:row.document_code}}),enabled:!sharedSource});
  const [selectedTargets,setSelectedTargets]=useState<string[]>([]);
  const [submittedTargets,setSubmittedTargets]=useState<ShareTarget[]>([]);
  const [sharedResults,setSharedResults]=useState<Record<string,CheckResult>>({});
  const [sharedErrors,setSharedErrors]=useState<Record<string,boolean>>({});
  const sharedKeys=useRef(new Map<string,string>());
  const [savedUploadId,setSavedUploadId]=useState<string|null>(null);
  const c = CHECK_STRINGS[lang];
  const sendCheck = useServerFn(submitDocumentCheck);
  const getDay = useServerFn(getDocumentCheckDay);
  const { data: today } = useQuery({ queryKey: ['document-check-day'], queryFn: () => getDay(), staleTime: 0, refetchOnWindowFocus: true });
  const [answers, setAnswers] = useState<CheckAnswers>({ confirmations: {} });
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [dragOver, setDragOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<CheckResult | null>(sharedSource ? null : checkResults[row.document_code] ?? null);
  const [justPassed, setJustPassed] = useState(false);
  const [submissionKey, setSubmissionKey] = useState<string | null>(null);
  const [sample, setSample] = useState<SampleUploadKind | null>(null);
  const sm = SAMPLE_UPLOAD_STRINGS[lang];
  // The file is checked before the form: is it clear, and which dates are printed on it?
  const fr = FILE_READING_STRINGS[lang];
  const readFn = useServerFn(readUploadedFile);
  const [reading, setReading] = useState<{ key: string; from: 'ai' | 'sample'; result: FileReading | null } | null>(null);
  const [checkingFile, setCheckingFile] = useState<'photo' | 'ai' | null>(null);
  const [confirmed, setConfirmed] = useState<Partial<Record<(typeof DATE_KEYS)[number], boolean>>>({});
  const readRun = useRef(0);
  useEffect(() => () => { readRun.current++; }, []);
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!file || !file.type.startsWith('image/')) { setPreviewUrl(null); return; }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => { if (initialFile) { setFile(initialFile); setStep(2); } }, [initialFile]);
  const req = requirements(row.rule, answers);
  const options = [{ value: 'yes', label: c.yes }, { value: 'no', label: c.no }, { value: 'unsure', label: c.unsure }];
  const update = (next: CheckAnswers) => { setAnswers(next); setSubmissionKey(null); setResult(null); setJustPassed(false); setError(''); setSavedUploadId(null); setSubmittedTargets([]); setSharedResults({}); setSharedErrors({}); sharedKeys.current.clear(); };
  const firstFormStep = req.supported && (req.address || req.dates.length > 0) ? 2 : 3;
  const readDates: ReadDates = reading?.result?.status === 'read' ? reading.result.dates : {};
  const unclear = reading?.result?.status === 'read' && reading.result.clarity === 'unreadable' ? reading.result.problems : null;
  const blocked = Boolean(unclear) || checkingFile !== null;
  /** A date we filled in counts only when the customer confirms it or types another one. */
  const needsConfirm = (key: (typeof DATE_KEYS)[number]) => Boolean(readDates[key]) && answers[key] === readDates[key]?.value && !answers[`${key}Uncertain`] && !confirmed[key];
  const datesConfirmed = !req.dates.some(needsConfirm);
  const readChosen = async (chosen: File, start: CheckAnswers, sampleDates: ReadDates | null) => {
    const run = ++readRun.current, key = crypto.randomUUID();
    const stale = () => run !== readRun.current;
    setCheckingFile('photo'); setConfirmed({}); setReading(null); setStep(1);
    const ready = await prepareFile(chosen).catch(() => null);
    if (stale()) return;
    let result: FileReading;
    if (ready?.problems.length) {
      result = { status: 'read', clarity: 'unreadable', problems: ready.problems, dates: {} };
      if (customerId) void readFn({ data: { customerId, documentCode: row.document_code, readingKey: key, lang, problems: ready.problems, base64: null } }).catch(() => undefined);
    } else if (!aiMayRead(row.document_code)) result = { status: 'not_read', why: 'id_document' };
    else if (!ready?.base64 || !customerId) result = { status: 'not_read', why: ready?.tooBig ? 'too_big' : 'failed' };
    else {
      setCheckingFile('ai');
      result = await readFn({ data: { customerId, documentCode: row.document_code, readingKey: key, lang, problems: [], base64: ready.base64 } }).catch((): FileReading => ({ status: 'not_read', why: 'failed' }));
      if (stale()) return;
    }
    let from: 'ai' | 'sample' = 'ai';
    if (sampleDates && result.status === 'not_read') { from = 'sample'; result = { status: 'read', clarity: 'clear', problems: [], dates: sampleDates }; }
    setCheckingFile(null); setReading({ key, from, result });
    if (result.status === 'read' && result.clarity === 'unreadable') return;
    if (result.status === 'read') setAnswers(fillDates(start, result.dates, row.rule));
    setStep(firstFormStep);
  };
  const typeMyself = () => { readRun.current++; setCheckingFile(null); setReading(null); setStep(firstFormStep); };
  const chooseFile = (chosen: File | undefined, made?: { answers: CheckAnswers; dates: ReadDates }) => {
    if (!chosen) return;
    if (!(chosen.type.startsWith('image/') || chosen.type === 'application/pdf')) { setError(c.invalidFile); return; }
    setFile(chosen); setSample(null); setSavedUploadId(null); setSubmissionKey(null); setResult(null); setJustPassed(false); setError(''); setSubmittedTargets([]); setSharedResults({}); setSharedErrors({}); sharedKeys.current.clear();
    // Another file has its own dates. The other answers stay.
    const start: CheckAnswers = { ...(made?.answers ?? answers) };
    for (const key of DATE_KEYS) { delete start[key]; delete start[`${key}Uncertain`]; }
    setAnswers(start);
    void readChosen(chosen, start, made?.dates ?? null);
  };
  const chooseSample = async (kind: SampleUploadKind) => {
    const made = today ? sampleUpload(row.rule, kind, today) : null;
    const blob = made && await sampleDocumentBlob({
      code: row.document_code, docName: docName(row.document_code, row.document_type, lang), customerId: customerId ?? '', lang,
      business: currentCustomer?.business_name ?? null, person: currentCustomer?.contact_name ?? null, issued: made.issued, expires: made.expires, blurred: made.blurred,
    }).catch(() => null);
    if (!made || !blob) { setError(sm.error); return; }
    chooseFile(new File([blob], `sample-${row.document_code.toLowerCase()}-${kind}.png`, { type: 'image/png' }), {
      answers: made.answers, dates: Object.fromEntries(DATE_KEYS.flatMap((key) => { const value = made.answers[key]; return value ? [[key, { value, checkDayMonth: false }]] : []; })),
    });
    setSample(kind);
  };
  const cutoff = cutoffFor(row.rule, lang);
  // Live verdict for each date as it is typed: the same cutoffs evaluateDocument uses (Doc07 s3).
  const dateVerdict = (key: 'expiryDate' | 'issueDate' | 'tenancyEnd'): 'ok' | 'bad' | null => {
    const v = answers[key]; if (!v || !today || answers[`${key}Uncertain`]) return null;
    if (key === 'expiryDate') return v < format(addDays(parseISO(today), req.minimumDays), 'yyyy-MM-dd') ? 'bad' : 'ok';
    if (key === 'tenancyEnd') return v < today ? 'bad' : 'ok';
    if (req.months === null) return null;
    if (v > today) return null; // a future issue date goes to a person
    return v < format(subMonths(parseISO(today), req.months), 'yyyy-MM-dd') ? 'bad' : 'ok';
  };
  const expiryDays = today && answers.expiryDate && !answers.expiryDateUncertain
    ? differenceInCalendarDays(parseISO(answers.expiryDate), parseISO(today)) : null;
  const expiryTone = expiryDays !== null ? expiryChipTone(expiryDays, row.document_code) : null;
  const datesComplete = !req.supported || ((!req.address || Boolean(answers.addressType)) && req.dates.every((key) => Boolean(answers[key]) || Boolean(answers[`${key}Uncertain`])));
  const sendFilesToTargets = async (uploadId:string, fileAnswers:CheckAnswers, targets:ShareTarget[]) => {
    for(const target of targets){
      const id=`${target.customerId}:${target.slot}`;
      const copiedAnswers=sharedFileAnswers(target.row.rule,fileAnswers);
      if(!copiedAnswers || sharedResults[id]) continue;
      const key=sharedKeys.current.get(id) ?? crypto.randomUUID(); sharedKeys.current.set(id,key);
      setSharedErrors(prev=>({...prev,[id]:false}));
      try {
        const checked=await sendCheck({data:{customerId:target.customerId,documentCode:row.document_code,submissionKey:key,answers:copiedAnswers,fileSelected:true,lang}});
        await shareFn({data:{customerId:target.customerId,documentCode:row.document_code,slot:target.slot,submissionKey:key,sourceCustomerId:customerId,sourceUploadId:uploadId}});
        setSharedResults(prev=>({...prev,[id]:checked.result}));
        await queryClient.invalidateQueries({queryKey:documentsQueryKey(target.customerId)});
        await queryClient.invalidateQueries({queryKey:['my_messages',target.customerId]});
        await queryClient.invalidateQueries({queryKey:['periodic_review',target.customerId]});
      } catch {setSharedErrors(prev=>({...prev,[id]:true}));}
    }
    await queryClient.invalidateQueries({queryKey:['businesses']});
  };

  return <><form aria-label={`${customerId}:${row.document_code}:${slot}`} className="space-y-6 rounded-3xl border border-border bg-card p-6" onSubmit={async (event) => {
    event.preventDefault();
    const parsed = answersSchema.safeParse(answers);
    if (!file || blocked || !parsed.success || !answersComplete(row.rule, parsed.data)) { setError(c.incomplete); return; }
    if (!datesConfirmed) { setStep(2); setError(fr.confirmFirst); return; }
    if (!customerId) { setError(c.error); return; }
    const key = submissionKey ?? crypto.randomUUID();
    setSubmissionKey(key); setBusy(true); setError('');
    try {
      // File goes to the customer's private folder first; the server re-checks its real type and size.
      const path = `${customerId}/${row.document_code}/${slot}/${key}-${safeFileName(file.name)}`;
      if (!sharedSource) {
        const { error: upErr } = await supabase.storage.from('customer-documents').upload(path, file, { contentType: file.type, upsert: false });
        if (upErr && !/exists|Duplicate/i.test(upErr.message)) { setError(d.uploadError); return; }
      }
      const response = await sendCheck({ data: { customerId: customerId, documentCode: row.document_code,
        submissionKey: key, answers: parsed.data, fileSelected: true, lang, ...(reading?.from === 'ai' && reading.result?.status === 'read' ? { readingKey: reading.key } : {}) } });
      const uploaded = sharedSource ? await shareFn({data:{customerId,documentCode:row.document_code,slot,submissionKey:key,sourceCustomerId:sharedSource.customerId,sourceUploadId:sharedSource.uploadId}}) : await sendUpload({ data: { customerId, documentCode: row.document_code, slot, submissionKey: key, path, fileName: file.name.slice(0, 200) } });
      setSavedUploadId(uploaded.id);
      const targets = savedUploadId ? submittedTargets : (targetsQuery.data ?? []).filter(target=>selectedTargets.includes(`${target.customerId}:${target.slot}`));
      if (!sharedSource) setSubmittedTargets(targets);
      await queryClient.invalidateQueries({queryKey:["businesses"]});
      await queryClient.invalidateQueries({ queryKey: documentsQueryKey(customerId) });
      await queryClient.invalidateQueries({ queryKey: ["my_messages", customerId] });
      await queryClient.invalidateQueries({ queryKey: ["periodic_review", customerId] });
      setResult(response.result); recordCheck(customerId, response.result);
      setJustPassed(response.result.outcome === 'passed');
      if (!sharedSource) await sendFilesToTargets(uploaded.id, parsed.data, targets);
    } catch { setError(c.error); }
    finally { setBusy(false); }
  }}>
    {result && (
      <div className="space-y-3">
        <OutcomeBanner result={result} onPerson={sharedSource ? () => { void personFn({data:{customerId,text:t.chips.person,source:"page",lang,eventKey:crypto.randomUUID()}}).catch(()=>setError(c.error)); } : onPerson} />
        {justPassed && (
          <div className="flex items-center gap-2 rounded-2xl bg-tint px-4 py-3 text-sm font-semibold text-primary motion-safe:animate-in motion-safe:fade-in">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-success" />
            <span>{t.oneDown(remainingAfterPass)}</span>
          </div>
        )}
      </div>
    )}

    <div>
      <h2 className="text-xl font-bold">{docName(row.document_code, row.document_type, lang)}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{row.extraRequest ? (lang === "ar" ? row.extraRequest.reasonAr : row.extraRequest.reasonEn) : ruleText(row.why_not_valid_or_current, lang)}</p>
      {(lang === "ar" ? row.ruleTextAr : row.ruleTextEn) ? <p className="mt-3 text-sm">{lang === "ar" ? row.ruleTextAr : row.ruleTextEn}</p> : row.rule && <p className="mt-3 text-sm"><span className="font-medium">{t.needs}: </span>{ruleText(row.rule.valid_rule, lang)}<br />
        <span className="font-medium">{t.issuedWithin}: </span>{ruleText(row.rule.issued_within, lang)}</p>}
    </div>

    <ol className="flex flex-wrap items-center gap-3 border-y border-border py-3" aria-label="Form steps">
      {t.stepsForm.map((label, idx) => {
        const num = (idx + 1) as 1 | 2 | 3;
        const active = step === num;
        const done = (num === 1 && Boolean(file)) || (num === 2 && Boolean(file) && datesComplete && step === 3);
        return (
          <li key={label}>
            <button
              type="button"
              disabled={num > 1 && (!file || blocked)}
              onClick={() => setStep(num)}
              aria-current={active ? 'step' : undefined}
              className={cn(
                'inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-[0.8125rem] font-semibold transition-colors',
                active ? 'bg-tint text-primary' : 'text-muted-foreground hover:text-foreground disabled:opacity-50',
              )}
            >
              <span className={cn('h-2.5 w-2.5 rounded-full', active ? 'bg-primary' : done ? 'bg-success' : 'bg-border')} />
              <span>{label}</span>
            </button>
          </li>
        );
      })}
    </ol>

    <fieldset disabled={busy} className="space-y-6">
      {!sharedSource && (targetsQuery.data ?? []).map(target => { const id = `${target.customerId}:${target.slot}`; return <label key={id} className="flex min-h-11 items-start gap-3 rounded-2xl border border-border p-3 text-sm"><input type="checkbox" className="mt-1 size-5 shrink-0" checked={selectedTargets.includes(id)} disabled={!!savedUploadId} onChange={e=>setSelectedTargets(prev=>e.target.checked?[...prev,id]:prev.filter(v=>v!==id))}/><span>{b.share(target.nickname)}<br/><span className="text-muted-foreground">{businessTypeLabel(target.businessType,lang)} · {target.customerId} · {target.slot}</span></span></label>; })}
      {!sharedSource && targetsQuery.isError && <p role="alert" className="text-sm text-destructive">{b.error}</p>}
      {step === 1 && !sharedSource && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            {cutoff && (
              <div className="rounded-2xl bg-primary p-4 text-primary-foreground">
                <p className="text-[0.8125rem] text-primary-foreground/75">{cutoff.lead}</p>
                <p className="text-2xl font-extrabold text-lime" dir="auto">{cutoff.date}</p>
                {cutoff.extra && <p className="text-[0.8125rem] text-primary-foreground/75">{cutoff.extra}</p>}
              </div>
            )}
            <div className={cn('rounded-2xl border border-border bg-background p-4', !cutoff && 'sm:col-span-2')}>
              <p className="text-sm font-bold">{c.beforeTitle}</p>
              <ul className="mt-2 space-y-1.5 text-sm">
                {[...c.before, ...(row.document_code === 'IDO' || row.document_code === 'IDS' ? [] : [c.nameMatch])].map((line) => (
                  <li key={line} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />{line}</li>
                ))}
              </ul>
            </div>
          </div>
          <div
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => { e.preventDefault(); setDragOver(false); chooseFile(e.dataTransfer.files?.[0]); }}
            className={cn(
              'rounded-2xl border-2 border-dashed p-6 text-center transition-colors',
              dragOver ? 'border-primary bg-tint/60' : 'border-border bg-muted/30',
            )}
          >
            <p className="text-sm text-muted-foreground">{t.dropHint}</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Button type="button" variant="outline" className="min-h-11 rounded-full" onClick={() => fileRef.current?.click()}>
                <Upload />{file ? c.replaceFile : c.addFile}
              </Button>
              <Button type="button" variant="outline" className="min-h-11 rounded-full" onClick={() => cameraRef.current?.click()}>
                <Camera />{c.photo}
              </Button>
            </div>
          </div>
          {(!file || unclear) && today && sampleUpload(row.rule, 'clear', today) && (
            <section className="space-y-3 rounded-2xl border border-border bg-background p-4" aria-label={sm.title} data-testid="sample-files">
              <div>
                <p className="text-sm font-bold">{sm.title}</p>
                <p className="text-[0.8125rem] text-muted-foreground">{sm.body}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {SAMPLE_KINDS.filter((kind) => sampleUpload(row.rule, kind, today)).map((kind) => (
                  <Button key={kind} type="button" variant="outline" className="min-h-11 rounded-full" onClick={() => void chooseSample(kind)} data-testid={`sample-${kind}`}>
                    <FileText />{kind === 'expired' && sampleIsTooOld(row.rule) ? sm.tooOld : sm[kind]}
                  </Button>
                ))}
              </div>
              <p className="text-[0.8125rem] text-muted-foreground">{sm.blurNote}</p>
            </section>
          )}
          {file && (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-background p-3">
              {previewUrl ? (
                <img src={previewUrl} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
              ) : (
                <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-tint text-primary">
                  <FileText className="h-6 w-6" />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold break-words">{file.name}</p>
                <p className="text-[0.8125rem] text-muted-foreground">{formatBytes(file.size)}</p>
              </div>
              <Button type="button" variant="ghost" className="min-h-11 rounded-full text-destructive" onClick={() => { readRun.current++; setCheckingFile(null); setReading(null); setFile(null); setResult(null); setSubmissionKey(null); }}>
                <Trash2 className="h-4 w-4" />{t.removeFile}
              </Button>
            </div>
          )}
          {checkingFile && <FileReadingStatus onSkip={checkingFile === 'ai' ? typeMyself : undefined} />}
          {unclear && <UnclearFile problems={unclear} onPhoto={() => cameraRef.current?.click()} onFile={() => fileRef.current?.click()} onPerson={onPerson} />}
          {file && !blocked && (
            <div className="flex justify-end">
              <Button type="button" onClick={() => setStep(firstFormStep)} className="min-h-11 rounded-full bg-gold text-gold-foreground hover:bg-gold/90 font-semibold">
                {t.nextDoc}
              </Button>
            </div>
          )}
        </div>
      )}

      <input ref={fileRef} type="file" accept="image/*,application/pdf" className="sr-only" aria-label={c.addFile} disabled={!!sharedSource}
        onChange={(e) => { chooseFile(e.target.files?.[0]); e.target.value = ''; }} />
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="sr-only" aria-label={c.photo} disabled={!!sharedSource}
        onChange={(e) => { chooseFile(e.target.files?.[0]); e.target.value = ''; }} />

      {sample && file && step > 1 && req.dates.length === 0 && <p role="note" className="rounded-2xl bg-warning/15 px-4 py-3 text-sm">{sm.nothingToFill}</p>}
      {file && step > 1 && reading?.result?.status === 'read' && reading.result.clarity === 'partly' && (
        <p role="note" data-testid="reading-partly" className="rounded-2xl bg-warning/15 px-4 py-3 text-sm"><span className="font-semibold">{fr.aiLabel}: </span>{fr.partly} {reading.result.problems.map((p) => fr.problems[p]).join(' ')}</p>
      )}
      {file && step === 2 && req.dates.length > 0 && reading?.result && (reading.result.status === 'not_read' || !req.dates.some((key) => readDates[key])) && (
        <p role="note" data-testid="reading-note" className="rounded-2xl bg-muted/60 px-4 py-3 text-sm">{reading.result.status === 'not_read' ? fr.notRead[reading.result.why] : fr.noDates}</p>
      )}

      {step === 2 && file && req.supported && (
        <div className="space-y-6">
          {req.address && <PillChoice label={c.addressType} value={answers.addressType} options={[
            { value: 'utility', label: c.utility }, { value: 'tenancy', label: c.tenancy }, { value: 'unsure', label: c.unsure },
          ]} onChange={(value) => {
            const next = { ...answers, addressType: value as NonNullable<CheckAnswers['addressType']> };
            delete next.issueDate; delete next.tenancyEnd; delete next.issueDateUncertain; delete next.tenancyEndUncertain;
            setConfirmed({}); update(fillDates(next, readDates, row.rule));
          }} />}
          <div className="grid gap-4 sm:grid-cols-2">
            {req.dates.map((key) => <div key={key} className="space-y-2">
              <label htmlFor={`check-${customerId}-${slot}-${key}`} className="text-sm font-medium">{c[key]}</label>
              <Input id={`check-${customerId}-${slot}-${key}`} type="date" dir="ltr" className="min-h-11" disabled={Boolean(answers[`${key}Uncertain`])} value={answers[key] ?? ''}
                onChange={(e) => { const next = { ...answers }; if (e.target.value) next[key] = e.target.value; else delete next[key]; update(next); }} />
              {readDates[key] && !answers[`${key}Uncertain`] && (answers[key] === readDates[key]?.value ? (
                <div className="space-y-1 rounded-2xl border border-primary/30 bg-tint/50 p-3 text-[0.8125rem]" data-testid={`read-${key}`}>
                  <p><span className="me-1.5 rounded-full bg-primary px-2 py-0.5 text-[0.75rem] font-semibold text-primary-foreground">{reading?.from === 'sample' ? fr.sampleLabel : fr.aiLabel}</span>{reading?.from === 'sample' ? fr.sampleRead : fr.aiRead}{readDates[key]?.checkDayMonth ? ` ${fr.dayMonth}` : ''}</p>
                  <label className="flex min-h-11 items-center gap-2 font-semibold"><input type="checkbox" className="size-5 shrink-0" checked={confirmed[key] ?? false} onChange={(e) => { setConfirmed((prev) => ({ ...prev, [key]: e.target.checked })); setError(''); }} />{fr.confirm}</label>
                </div>
              ) : answers[key] && reading?.from === 'ai' ? <p className="text-[0.8125rem] text-muted-foreground" data-testid={`changed-${key}`}>{fr.changed}</p> : null)}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex min-h-11 items-center gap-2 text-[0.8125rem] text-muted-foreground"><input type="checkbox" className="h-4 w-4" checked={answers[`${key}Uncertain`] ?? false}
                  onChange={(e) => update({ ...answers, [`${key}Uncertain`]: e.target.checked })} />{c.unsure}</label>
                {dateVerdict(key) && (
                  <span role="status" className={cn('basis-full rounded-xl px-3 py-2 text-[0.8125rem] font-semibold', dateVerdict(key) === 'ok' ? 'bg-success/15 text-success' : 'bg-destructive/10 text-destructive')}>
                    {dateVerdict(key) === 'ok' ? c.dateOk : c.dateBad(cutoffText(row.rule, lang) ?? '')}
                  </span>
                )}
                {key === 'expiryDate' && expiryDays !== null && expiryTone && (
                  <span
                    data-testid="days-to-expiry"
                    className={cn(
                      'rounded-full px-3 py-1 text-[0.8125rem] font-semibold',
                      expiryTone === 'red' ? 'bg-destructive/15 text-destructive'
                        : expiryTone === 'amber' ? 'bg-warning/25 text-warning-foreground dark:text-warning'
                          : 'bg-success/15 text-success',
                    )}
                  >
                    {c.daysLeft(expiryDays)}
                  </span>
                )}
              </div>
            </div>)}
          </div>
          <div className="flex flex-wrap justify-between gap-2">
            <Button type="button" variant="outline" onClick={() => setStep(1)} className="min-h-11 rounded-full">{t.prevDoc}</Button>
            <Button type="button" disabled={!datesComplete || !datesConfirmed} onClick={() => setStep(3)} className="min-h-11 rounded-full bg-gold text-gold-foreground hover:bg-gold/90 font-semibold">{t.nextDoc}</Button>
          </div>
        </div>
      )}

      {step === 3 && file && (
        <div className="space-y-6">
          {req.supported && <>
            {req.confirmations.map((key) => <PillChoice key={key} label={c.questions[key]} value={answers.confirmations[key]} options={options}
              onChange={(value) => update({ ...answers, confirmations: { ...answers.confirmations, [key]: value as 'yes' | 'no' | 'unsure' } })} />)}
            <PillChoice label={c.language} value={answers.language} options={[
              { value: 'ar', label: c.arabic }, { value: 'en', label: c.english }, { value: 'other', label: c.other }, { value: 'unsure', label: c.unsure },
            ]} onChange={(value) => { const next = { ...answers, language: value as NonNullable<CheckAnswers['language']> }; delete next.translation; update(next); }} />
            {answers.language === 'other' && <PillChoice label={c.translation} value={answers.translation} options={options}
              onChange={(value) => update({ ...answers, translation: value as 'yes' | 'no' | 'unsure' })} />}
          </>}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button type="button" variant="outline" onClick={() => setStep(req.supported && (req.address || req.dates.length > 0) ? 2 : 1)} className="min-h-11 rounded-full">{t.prevDoc}</Button>
            <Button type="submit" disabled={!file || busy || blocked || !answersComplete(row.rule, answers)} className="min-h-11 rounded-full bg-gold text-gold-foreground hover:bg-gold/90 font-semibold">
              {busy ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <FileText />}{busy ? c.checking : c.check}
            </Button>
          </div>
        </div>
      )}
    </fieldset>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </form>
    {!sharedSource && savedUploadId && file && selectedTargets.length>0 && <section className="space-y-5" aria-label={b.results}>
      <h2 className="text-xl font-bold">{b.results}</h2>
      <p className="text-sm font-semibold">{customerId} · {result?.outcome === 'passed' ? t.outcomeBanner.passed : result?.outcome === 'fix' ? t.outcomeBanner.fix : t.outcomeBanner.person}</p>
      {submittedTargets.map(target=>{const id=`${target.customerId}:${target.slot}`;const sharedResult=sharedResults[id];return <section key={id} className="space-y-3" aria-label={target.customerId}>
        <h3 className="text-lg font-bold">{target.nickname}</h3><p className="text-sm">{businessTypeLabel(target.businessType,lang)} · {target.customerId} · {target.slot}</p>
        {sharedResult ? (
          <OutcomeBanner result={sharedResult} onPerson={()=>{void personFn({data:{customerId:target.customerId,text:t.chips.person,source:'page',lang,eventKey:crypto.randomUUID()}}).catch(()=>setError(c.error));}}/>
        ) : sharedFileAnswers(target.row.rule,answers) ? (
          <div role="status" className="space-y-2 rounded-2xl border border-border p-4">
            <p>{sharedErrors[id] ? b.error : c.checking}</p>
            {sharedErrors[id]&&<Button type="button" disabled={busy} className="min-h-11 rounded-full" onClick={async()=>{
              setBusy(true);
              try { await sendFilesToTargets(savedUploadId,answers,[target]); }
              finally { setBusy(false); }
            }}>{b.retry}</Button>}
          </div>
        ) : <><p className="text-sm text-muted-foreground">{b.confirm}</p><DocumentForm row={target.row} slot={target.slot} remainingAfterPass={0} onPerson={onPerson} targetId={target.customerId} sharedSource={{customerId,uploadId:savedUploadId}} initialFile={file}/></>}
      </section>;})}
    </section>}
  </>;
}
