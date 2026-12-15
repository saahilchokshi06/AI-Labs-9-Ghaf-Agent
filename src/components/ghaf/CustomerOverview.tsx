import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bell, Check, ChevronLeft, ChevronRight, Clock, FileText, Lightbulb, Mail, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  getCustomerExtras,
  markReviewComplete,
  recordReminderIfAllowed,
  saveReminderPrefs,
  type ReminderPrefs,
} from "@/lib/customer-extras.functions";
import type { CheckResult } from "@/lib/document-check";
import { type ReviewRow } from "@/lib/review";
import { reviewProgress } from "@/lib/review-progress";
import { addWorkingHours, dueUrgency, formatDueDateTime, workingHoursBetween } from "@/lib/working-hours";
import { cn } from "@/lib/utils";
import { useAppState } from "./app-state";
import { OutcomeBanner } from "./OutcomeBanner";
import { SourcesToggle } from "./SourcesToggle";
import { Skeleton } from "@/components/ui/skeleton";
import { DOCUMENTS_STRINGS, docName } from "@/lib/documents-i18n";
import { ExtraRequestInfo } from "./ExtraRequestInfo";
import { slotLabel } from "./DocumentsLibrary";

export function CustomerOverview({
  total,
  sent,
  step,
  toSend,
  heldDocs,
  results,
  slotOutcomes,
  inReview,
  onUpload,
  onPerson,
}: {
  total: number;
  sent: number;
  step: number;
  toSend: ReviewRow[];
  heldDocs: ReviewRow[];
  results: Record<string, CheckResult>;
  /** Latest outcome per "code:slot", from the Documents page data. */
  slotOutcomes: Record<string, string | null>;
  inReview: boolean;
  onUpload: (doc: string) => void;
  onPerson: () => void;
}) {
  const { t, lang, customerId, currentCustomer } = useAppState();
  const queryClient = useQueryClient();
  const { nothingRequested, percentage } = reviewProgress(total, sent);
  const pct = percentage ?? 0;
  const outstanding = total - sent;
  const allComplete = total === 0 || sent === total;

  const [cardIndex, setCardIndex] = useState(0);
  const touchStartX = useRef<number | null>(null);
  const [emailPreviewOpen, setEmailPreviewOpen] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [prefsSavedMsg, setPrefsSavedMsg] = useState(false);

  useEffect(() => { setCardIndex(0); setPrefsSavedMsg(false); }, [customerId]);

  const fetchExtras = useServerFn(getCustomerExtras);
  const markCompleteFn = useServerFn(markReviewComplete);
  const savePrefsFn = useServerFn(saveReminderPrefs);
  const recordRemFn = useServerFn(recordReminderIfAllowed);

  const { data: extras } = useQuery({
    queryKey: ["customer_extras", customerId],
    queryFn: () => fetchExtras({ data: { customerId: customerId } }),
    refetchOnWindowFocus: false,
  });

  const [channelMode, setChannelMode] = useState<ReminderPrefs["channel_mode"]>("in_app_only");
  const [preferredDay, setPreferredDay] = useState<ReminderPrefs["preferred_day"]>("monday");
  useEffect(() => {
    if (extras?.reminderPrefs) {
      setChannelMode(extras.reminderPrefs.channel_mode);
      setPreferredDay(extras.reminderPrefs.preferred_day);
    }
  }, [extras]);

  // Record review completion when all required docs are sent so the 72-hour clock starts
  const completedTriggered = useRef<string | null>(null);
  useEffect(() => {
    if (!allComplete || extras?.completedAt || completedTriggered.current === customerId) return;
    if (!customerId) return;
    completedTriggered.current = customerId;
    void markCompleteFn({ data: { customerId: customerId } })
      .then(() => queryClient.invalidateQueries({ queryKey: ["customer_extras", customerId] }))
      .catch(() => {});
  }, [allComplete, extras?.completedAt, customerId, markCompleteFn, queryClient]);

  // Log in-app reminder once per visit if documents are outstanding (server enforces Doc06 1/week & max 3)
  const remindedRef = useRef<string | null>(null);
  useEffect(() => {
    if (outstanding <= 0 || remindedRef.current === customerId) return;
    if (!customerId) return;
    remindedRef.current = customerId;
    void recordRemFn({
      data: {
        customerId: customerId,
        documentCode: null,
        kind: "review_outstanding",
        channel: "in_app",
      },
    }).catch(() => {});
  }, [outstanding, customerId, recordRemFn]);

  const prefsMutation = useMutation({
    mutationFn: () =>
      savePrefsFn({
        data: {
          customerId: customerId,
          channelMode,
          preferredDay,
        },
      }),
    onSuccess: () => {
      setPrefsSavedMsg(true);
      void queryClient.invalidateQueries({ queryKey: ["customer_extras", customerId] });
    },
  });

  const ds = DOCUMENTS_STRINGS[lang];
  // One line per slot: 2 owners = 2 ID lines, same as the Documents page.
  const lines = toSend.flatMap((row) => Array.from({ length: Math.max(1, row.slots ?? 1) }, (_, i) => ({ row, slot: i + 1, slots: Math.max(1, row.slots ?? 1) })));
  const lineLabel = (l: (typeof lines)[number]) => slotLabel({ documentCode: l.row.document_code, documentType: "", slot: l.slot, slots: l.slots, held: false, latest: null }, ds);
  const nextPendingLine = lines.find((l) => slotOutcomes[`${l.row.document_code}:${l.slot}`] !== "passed") ?? lines[0];
  const nextPendingDoc = nextPendingLine?.row;
  // The step-by-step card counts slots, the same as everywhere else (Document 1 of 8).
  const safeIndex = lines.length > 0 ? Math.min(cardIndex, lines.length - 1) : 0;
  const activeLine = lines[safeIndex];
  const activeDoc = activeLine?.row;

  const completedDate = extras?.completedAt ? new Date(extras.completedAt) : allComplete ? new Date() : null;
  const clockDue = completedDate ? addWorkingHours(completedDate, 72) : null;
  const clockHoursLeft = clockDue ? workingHoursBetween(new Date(), clockDue) : null;
  const clockTone = clockHoursLeft !== null ? dueUrgency(clockHoursLeft) : "normal";

  return (
    <div className="space-y-5">
      {/* Greeting & Business identity */}
      <header className="space-y-1">
        <p className="text-[0.8125rem] font-medium text-muted-foreground">{inReview ? t.breadcrumb : t.breadcrumbApp}</p>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <h1 className="text-3xl font-extrabold tracking-tight md:text-4xl">
            {currentCustomer ? t.greeting(currentCustomer.contact_name) : inReview ? t.heading : t.headingApp}
          </h1>
        </div>
        {currentCustomer && (
          <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-muted-foreground">
            <span>{currentCustomer.business_name} · {customerId}</span>
            {currentCustomer.is_sample && (
              <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-[0.75rem]">{t.sampleTag}</span>
            )}
          </p>
        )}
        <p className="max-w-2xl pt-1 text-sm text-muted-foreground">
          {t.goodNews(heldDocs.length, outstanding)}
        </p>
      </header>

      {/* In-app reminder banner while documents are outstanding (Item 10) */}
      {outstanding > 0 && (
        <section className="rounded-3xl border border-warning/45 bg-warning/15 p-4 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <Bell className="mt-0.5 h-5 w-5 shrink-0 text-warning-foreground dark:text-warning" />
              <div className="min-w-0 space-y-1">
                {extras ? <p className="text-sm font-semibold">{(inReview ? t.reminderBanner : t.reminderBannerApp)(outstanding)}</p>
                  : <Skeleton className="h-5 w-64 max-w-full" aria-label={t.loading} />}
                <p className="text-[0.8125rem] text-muted-foreground">{t.reminderServiceNote}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" onClick={() => setPrefsOpen((v) => !v)} className="min-h-11 rounded-full bg-background text-[0.8125rem]">
                {t.reminderPrefsTitle}
              </Button>
              {channelMode === "in_app_and_email" && (
                <Button type="button" variant="outline" onClick={() => setEmailPreviewOpen(true)} className="min-h-11 rounded-full bg-background text-[0.8125rem]">
                  <Mail className="h-4 w-4 shrink-0" />{t.emailPreviewBtn}
                </Button>
              )}
            </div>
          </div>
          {prefsOpen && (
            <div className="space-y-3 rounded-2xl border border-border bg-card p-4 text-sm">
              <div className="flex flex-wrap gap-2">
                {([
                  ["in_app_only", t.reminderInAppOnly],
                  ["in_app_and_email", t.reminderInAppEmail],
                ] as const).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    aria-pressed={channelMode === val}
                    onClick={() => { setChannelMode(val); setPrefsSavedMsg(false); }}
                    className={cn(
                      "min-h-11 rounded-full border px-4 py-2 text-[0.8125rem] font-semibold",
                      channelMode === val ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-foreground",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-[0.8125rem] font-medium">
                  <span>{t.reminderDay}</span>
                  <select
                    value={preferredDay}
                    onChange={(e) => { setPreferredDay(e.target.value as ReminderPrefs["preferred_day"]); setPrefsSavedMsg(false); }}
                    className="min-h-11 rounded-full border border-input bg-background px-3 py-1.5 text-[0.8125rem]"
                  >
                    {(["monday", "tuesday", "wednesday", "thursday", "friday"] as const).map((day) => (
                      <option key={day} value={day}>{t.daysOfWeek[day]}</option>
                    ))}
                  </select>
                </label>
                <Button type="button" disabled={prefsMutation.isPending} onClick={() => prefsMutation.mutate()} className="min-h-11 rounded-full">
                  {t.savePrefs}
                </Button>
                {prefsSavedMsg && <span className="text-[0.8125rem] font-medium text-success">{t.prefsSaved}</span>}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Compact Review summary strip (~120px) (Item 5) */}
      <section className="rounded-3xl bg-primary px-5 py-4 text-primary-foreground" data-testid="review-summary-strip">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[0.8125rem] font-medium text-primary-foreground/80">
              {inReview ? t.yourReview : t.appSummary}{currentCustomer ? ` · ${currentCustomer.business_name} · ${customerId}` : ""}
            </p>
            <h2 className="text-xl font-bold">{nothingRequested ? t.nothingToSend : sent === total ? t.allSent : t.onWay}</h2>
          </div>
          <span className="shrink-0 rounded-full bg-lime px-3 py-1 text-[0.8125rem] font-semibold text-lime-foreground">
            {nothingRequested ? t.withUs : step >= 2 ? t.withOfficer : t.inProgress}
          </span>
        </div>
        {total > 0 && (
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-primary-foreground/20" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-lime transition-all" style={{ width: `${pct}%` }} />
          </div>
        )}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[0.8125rem] text-primary-foreground/85">
          <span>{nothingRequested ? t.holdEverything : t.sentOf(sent, total)}</span>
          <ol className="flex items-center gap-2" aria-label={t.yourReview}>
            {(inReview ? t.steps : t.stepsApp).map((s, i) => {
              const done = i < step;
              const current = i === step;
              return (
                <li key={s} title={s} aria-current={current ? "step" : undefined} className="flex items-center gap-1">
                  <span
                    className={cn(
                      "inline-block h-2.5 w-2.5 rounded-full",
                      done ? "bg-lime" : current ? "bg-primary-foreground ring-2 ring-lime/70" : "bg-primary-foreground/30",
                    )}
                  />
                  <span className="sr-only">{s}</span>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {/* 72-hour working-hours timeline (Item 9) */}
      <section className="rounded-3xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Clock className="h-5 w-5 shrink-0 text-primary" />
            {!allComplete ? (
              <p className="text-sm font-semibold">{t.waitingOnYou(sent, total)}</p>
            ) : (
              <div>
                <p className="text-[0.8125rem] font-medium text-muted-foreground">{t.clockTitle}</p>
                <p className="text-base font-bold">{clockDue ? t.clockDueBy(formatDueDateTime(clockDue, lang)) : ""}</p>
              </div>
            )}
          </div>
          {allComplete && clockHoursLeft !== null && (
            <span
              className={cn(
                "rounded-full px-3 py-1 text-[0.8125rem] font-semibold",
                clockTone === "overdue" ? "bg-destructive/15 text-destructive"
                  : clockTone === "amber" ? "bg-warning/25 text-warning-foreground dark:text-warning"
                    : "bg-tint text-primary",
              )}
            >
              {t.clockHoursLeft(clockHoursLeft)}
            </span>
          )}
        </div>
        <SourcesToggle sources={[t.clockSource]} />
      </section>

      {/* Friendly one-document-at-a-time flow or calm thank-you (Item 6) */}
      {allComplete && total > 0 ? (
        <section className="rounded-3xl border border-success/40 bg-success/10 p-6 space-y-2">
          <h2 className="text-xl font-bold">{t.calmThanksTitle}</h2>
          <p className="text-sm text-muted-foreground">{t.calmThanksBody}</p>
        </section>
      ) : activeDoc ? (
        <section
          className="rounded-3xl border border-border bg-card p-6 space-y-4"
          onTouchStart={(e) => { touchStartX.current = e.touches[0]?.clientX ?? null; }}
          onTouchEnd={(e) => {
            if (touchStartX.current === null) return;
            const dx = (e.changedTouches[0]?.clientX ?? touchStartX.current) - touchStartX.current;
            touchStartX.current = null;
            if (Math.abs(dx) > 40) {
              if (dx < 0 && safeIndex < lines.length - 1) setCardIndex(safeIndex + 1);
              if (dx > 0 && safeIndex > 0) setCardIndex(safeIndex - 1);
            }
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[0.8125rem] font-semibold text-muted-foreground">{t.cardOf(safeIndex + 1, lines.length)}</span>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[0.8125rem] text-muted-foreground">{t.minutesLeft(Math.max(1, outstanding) * 2)}</span>
              {nextPendingDoc && (
                <Button
                  type="button"
                  onClick={() => onUpload(`${nextPendingDoc.document_code}:${nextPendingLine?.slot ?? 1}`)}
                  className="min-h-11 rounded-full bg-gold text-gold-foreground hover:bg-gold/90 font-semibold"
                >
                  {t.pickUp}
                </Button>
              )}
            </div>
          </div>

          {results[activeDoc.document_code] && (
            <OutcomeBanner result={results[activeDoc.document_code]!} onPerson={onPerson} />
          )}

          <div className="space-y-1.5">
            <h3 className="text-lg font-bold">{docName(activeDoc.document_code, activeDoc.document_type, lang)}{activeLine && lineLabel(activeLine) ? ` · ${lineLabel(activeLine)}` : ""}</h3>
            <ExtraRequestInfo request={activeDoc.extraRequest} />
            {!activeDoc.extraRequest && <p className="text-sm text-muted-foreground">{activeDoc.why_not_valid_or_current}</p>}
            {(lang === "ar" ? activeDoc.ruleTextAr : activeDoc.ruleTextEn) ? <p className="text-sm">{lang === "ar" ? activeDoc.ruleTextAr : activeDoc.ruleTextEn}</p> : activeDoc.rule && (
              <p className="text-[0.8125rem] text-muted-foreground">
                {t.needs}: {activeDoc.rule.valid_rule}. {t.issuedWithin}: {activeDoc.rule.issued_within}.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <div className="flex gap-2">
              <Button type="button" variant="outline" disabled={safeIndex === 0} onClick={() => setCardIndex((i) => Math.max(0, i - 1))} className="min-h-11 rounded-full">
                <ChevronLeft className="h-4 w-4 rtl:-scale-x-100" />{t.prevDoc}
              </Button>
              <Button type="button" variant="outline" disabled={safeIndex >= lines.length - 1} onClick={() => setCardIndex((i) => Math.min(lines.length - 1, i + 1))} className="min-h-11 rounded-full">
                {t.nextDoc}<ChevronRight className="h-4 w-4 rtl:-scale-x-100" />
              </Button>
            </div>
            <Button type="button" onClick={() => onUpload(`${activeDoc.document_code}:${activeLine?.slot ?? 1}`)} className="min-h-11 rounded-full bg-gold text-gold-foreground hover:bg-gold/90 font-semibold">
              <Upload className="h-4 w-4" />{results[activeDoc.document_code] ? t.replace : t.upload}
            </Button>
          </div>
          <SourcesToggle sources={[t.srcLists, t.srcRules]} />
        </section>
      ) : null}

      {/* Please send list with OutcomeBanner first per row */}
      <section className="rounded-3xl border border-border bg-card p-6">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xl font-bold">{t.pleaseSend}</h2>
          <span className="rounded-full bg-muted px-3 py-1 text-[0.8125rem] font-semibold text-muted-foreground">{t.toSendCount(outstanding)}</span>
        </div>
        <ul className="mt-2 divide-y divide-border">
          {nothingRequested && <li className="py-4 text-sm">{t.nothingToSendDetail}</li>}
          {lines.map((line) => {
            const d = line.row;
            const key = `${d.document_code}:${line.slot}`;
            const outcome = slotOutcomes[key] ?? null;
            const res = line.slots === 1 ? results[d.document_code] : undefined;
            const label = lineLabel(line);
            return (
              <li key={key} className="space-y-3 py-4">
                {res && <OutcomeBanner result={res} compact onPerson={onPerson} />}
                {!res && outcome && <p className="rounded-xl bg-muted px-3 py-2 text-sm font-semibold">{ds.result[outcome as keyof typeof ds.result] ?? outcome}</p>}
                <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-4 sm:flex sm:items-center">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-muted text-primary"><FileText className="h-5 w-5" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{docName(d.document_code, d.document_type, lang)}</p>
                    {label && <p className="text-[0.8125rem] font-medium text-primary">{label}</p>}
                    <ExtraRequestInfo request={d.extraRequest} />
                    {!d.extraRequest && <p className="text-sm text-muted-foreground">{d.why_not_valid_or_current}</p>}
                    {(lang === "ar" ? d.ruleTextAr : d.ruleTextEn) ? <p className="text-sm">{lang === "ar" ? d.ruleTextAr : d.ruleTextEn}</p> : d.rule && (
                      <p className="mt-1 text-[0.8125rem] text-muted-foreground">
                        {t.needs}: {d.rule.valid_rule}. {t.issuedWithin}: {d.rule.issued_within}.
                      </p>
                    )}
                  </div>
                  <Button type="button" variant="outline" onClick={() => onUpload(key)} className="col-span-2 min-h-11 shrink-0 rounded-full border-primary text-primary sm:col-span-1">
                    <Upload className="h-4 w-4" />{res || outcome ? t.replace : t.upload}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
        <SourcesToggle sources={[t.srcLists, t.srcRules]} />
      </section>

      {/* We already hold: hidden when Ghaf holds nothing */}
      {heldDocs.length > 0 && <section className="rounded-3xl border border-border bg-card p-6">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xl font-bold">{t.alreadyHold}</h2>
          <span className="rounded-full bg-muted px-3 py-1 text-[0.8125rem] font-semibold text-muted-foreground">{heldDocs.length}</span>
        </div>
        <ul className="mt-2 divide-y divide-border">
          {heldDocs.map((k) => (
            <li key={k.document_code} className="flex items-center gap-4 py-4">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-tint text-primary"><Check className="h-5 w-5" /></span>
              <p className="min-w-0 flex-1 font-semibold">{docName(k.document_code, k.document_type, lang)}</p>
              <span className="text-sm text-muted-foreground">{t.nothing}</span>
            </li>
          ))}
        </ul>
        <SourcesToggle sources={[t.srcLists]} />
      </section>}

      <div className="flex gap-4 rounded-3xl bg-tint p-5">
        <Lightbulb className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
        <div>
          <p className="text-[0.8125rem] font-semibold text-primary">{t.tipLabel}</p>
          <p className="mt-1 text-sm">{t.tip}</p>
        </div>
      </div>

      <Dialog open={emailPreviewOpen} onOpenChange={setEmailPreviewOpen}>
        <DialogContent className="max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle>{t.emailPreviewBtn}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 rounded-2xl border border-border bg-muted/40 p-4 text-sm">
            <p className="text-[0.8125rem] font-semibold text-muted-foreground">{t.emailPreviewNote}</p>
            <p className="font-semibold">{t.bank} · {currentCustomer ? `${currentCustomer.business_name} (${customerId})` : customerId}</p>
            <p>{(inReview ? t.reminderBanner : t.reminderBannerApp)(outstanding)}</p>
            <p className="text-[0.8125rem] text-muted-foreground">{t.reminderServiceNote}</p>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}