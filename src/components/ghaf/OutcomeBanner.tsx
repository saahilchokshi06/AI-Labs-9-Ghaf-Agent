import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertCircle, Check, CheckCircle2, Clock, HelpCircle, MessageCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getFixGuides } from "@/lib/customer-extras.functions";
import { requirements, type CheckResult } from "@/lib/document-check";
import { CHECK_STRINGS, documentMessage } from "@/lib/i18n";
import { mapRuleFailedToGuideKey } from "@/lib/reminders";
import { cn } from "@/lib/utils";
import { useAppState } from "./app-state";

export function OutcomeBanner({
  result,
  compact = false,
  onPerson,
}: {
  result: CheckResult;
  compact?: boolean;
  onPerson?: () => void;
}) {
  const { t, lang } = useAppState();
  const [guideOpen, setGuideOpen] = useState(false);
  const fetchGuides = useServerFn(getFixGuides);
  const { data: guides = [] } = useQuery({
    queryKey: ["fix_guides"],
    queryFn: () => fetchGuides(),
    staleTime: 60 * 60_000,
    enabled: result.outcome === "fix",
  });

  const guideKey = mapRuleFailedToGuideKey(result.ruleFailed);
  const matchedGuide = guides.find((g) => g.reason_key === guideKey) ?? guides[0];

  const tone =
    result.outcome === "passed"
      ? "border-success/40 bg-success/10 text-foreground"
      : result.outcome === "person"
        ? "border-warning/50 bg-warning/15 text-foreground"
        : "border-destructive/40 bg-destructive/10 text-foreground";

  const iconClass =
    result.outcome === "passed"
      ? "text-success"
      : result.outcome === "person"
        ? "text-warning-foreground dark:text-warning"
        : "text-destructive";

  const Icon = result.outcome === "passed" ? CheckCircle2 : result.outcome === "person" ? Clock : AlertCircle;
  const title =
    result.outcome === "passed"
      ? t.outcomeBanner.passed
      : result.outcome === "person"
        ? t.outcomeBanner.person
        : t.outcomeBanner.fix;

  const message = documentMessage(result, lang);
  // "What we checked": only the checks this rule really runs, marked from ruleFailed. Never shown for a person outcome.
  const c = CHECK_STRINGS[lang];
  const req = requirements(result.rule, { confirmations: {} });
  const failed = result.ruleFailed;
  const dateFail = failed === "expired" || failed === "minimum_validity" || failed === "issued_within" || failed === "tenancy_ended";
  const checks: { label: string; ok: boolean }[] = result.outcome === "person" ? [] : [
    ...(req.dates.length > 0 || req.address || req.months !== null ? [{ label: c.checks.date, ok: !dateFail }] : []),
    ...(req.confirmations.length > 0 ? [{ label: c.checks.rule, ok: !(failed && req.confirmations.includes(failed as never)) }] : []),
    { label: c.checks.language, ok: failed !== "translation" },
  ];

  return (
    <>
      <div
        role="status"
        data-testid="outcome-banner"
        className={cn("rounded-2xl border p-4 space-y-2", tone, compact && "p-3")}
      >
        <div className="flex items-start gap-3">
          <Icon className={cn("mt-0.5 h-5 w-5 shrink-0", iconClass)} />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-sm font-bold">{title}</p>
            <p className="text-sm leading-relaxed" data-testid="result-line">{message}</p>
            {!compact && checks.length > 0 && (
              <div className="pt-2">
                <p className="text-[0.8125rem] font-semibold">{c.checkedTitle}</p>
                <ul className="mt-1.5 space-y-1.5">
                  {checks.map((k) => (
                    <li key={k.label} className="flex items-center gap-2 text-sm">
                      <span className={cn("grid size-6 shrink-0 place-items-center rounded-full", k.ok ? "bg-primary text-lime" : "bg-destructive/15 text-destructive")}>
                        {k.ok ? <Check className="size-3.5" aria-hidden="true" /> : <X className="size-3.5" aria-hidden="true" />}
                      </span>{k.label}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {result.outcome !== "person" && !compact && (
              <p className="text-[0.8125rem] text-muted-foreground">{c.officer} {c.aiNote}</p>
            )}
          </div>
        </div>
        {result.outcome === "fix" && (
          <div className="pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={() => setGuideOpen(true)}
              className="min-h-11 rounded-full border-destructive/40 bg-background text-[0.8125rem] font-semibold hover:bg-destructive/10"
            >
              <HelpCircle className="h-4 w-4 shrink-0" />
              {t.howToFix}
            </Button>
          </div>
        )}
      </div>

      {result.outcome === "fix" && (
        <Dialog open={guideOpen} onOpenChange={setGuideOpen}>
          <DialogContent className="max-w-lg rounded-3xl">
            <DialogHeader>
              <DialogTitle>
                {t.howToFix}: {matchedGuide ? (lang === "ar" ? matchedGuide.title_ar : matchedGuide.title_en) : result.documentType}
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4 text-sm leading-relaxed">
              <p className="font-medium text-foreground">{message}</p>
              {matchedGuide && (
                <p className="rounded-2xl bg-muted/60 p-4 text-foreground">
                  {lang === "ar" ? matchedGuide.body_ar : matchedGuide.body_en}
                </p>
              )}
              {guides.length > 1 && (
                <details className="rounded-2xl border border-border p-3">
                  <summary className="cursor-pointer text-[0.8125rem] font-semibold text-muted-foreground">
                    {t.sourcesLabel} ({matchedGuide?.source ?? "Doc07 s3"})
                  </summary>
                  <ul className="mt-2 space-y-2 text-[0.8125rem] text-muted-foreground">
                    {guides.map((g) => (
                      <li key={g.reason_key}>
                        <span className="font-semibold text-foreground">{lang === "ar" ? g.title_ar : g.title_en}: </span>
                        {lang === "ar" ? g.body_ar : g.body_en}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              {onPerson && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
                  <span className="text-[0.8125rem] text-muted-foreground">{t.stillStuck}</span>
                  <Button
                    type="button"
                    onClick={() => { setGuideOpen(false); onPerson(); }}
                    className="min-h-11 rounded-full"
                  >
                    <MessageCircle className="h-4 w-4 shrink-0" />
                    {t.chips.person}
                  </Button>
                </div>
              )}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}