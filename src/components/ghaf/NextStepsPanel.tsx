import { useState } from "react";
import { Check, MessageCircle, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAppState } from "./app-state";
import { BookCallButton } from "./BookCallDialog";
import { SourcesToggle } from "./SourcesToggle";
import { activeNextStep } from "@/lib/next-steps";
import { cn } from "@/lib/utils";

/** Four step cards; select one to see what happens there. Stages are presentation only, never a decision. */
export function NextStepsPanel({ total, sent, held, onPerson, onChat }: { total: number; sent: number; held: number; onPerson: () => void; onChat?: () => void }) {
  const { t } = useAppState();
  const n = t.nextSteps;
  const active = activeNextStep(total, sent);
  const [picked, setPicked] = useState<number | null>(null);
  const shown = picked ?? active;
  const row = n.rows[shown - 1]!;
  // Bar fills through step 1 as documents are sent, then sits at step 2.
  const fill = active === 1 ? (total > 0 ? sent / total : 1) / 3 : 1 / 3;
  return (
    <div className="space-y-6">
      <header>
        <p className="text-[0.8125rem] font-medium text-muted-foreground">{t.breadcrumb}</p>
        <h1 className="mt-2 text-3xl font-extrabold md:text-4xl">{t.nav.next}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{n.intro}</p>
      </header>
      <div className="h-1.5 overflow-hidden rounded-full bg-border" aria-hidden="true">
        <div className="h-full rounded-full bg-lime transition-all duration-500" style={{ width: `${Math.max(4, fill * 100)}%` }} />
      </div>
      <ol className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {n.rows.map((r, i) => {
          const num = i + 1;
          const state = num < active ? "done" : num === active ? "now" : "later";
          return (
            <li key={r.title}>
              <button type="button" onClick={() => setPicked(num)} aria-pressed={shown === num} aria-current={num === active ? "step" : undefined}
                className={cn("flex h-full min-h-32 w-full flex-col items-start gap-2 rounded-3xl border bg-card p-4 text-start transition-colors hover:bg-tint",
                  shown === num ? "border-primary ring-2 ring-primary" : "border-border")}>
                <span className={cn("grid size-9 place-items-center rounded-full border-2 text-sm font-extrabold",
                  state === "done" ? "border-primary bg-primary text-lime" : state === "now" ? "border-lime bg-lime text-lime-foreground" : "border-border text-muted-foreground")}>
                  {state === "done" ? <Check className="size-4" aria-hidden="true" /> : num}
                </span>
                <span className="font-semibold leading-snug">{r.title}</span>
                <span className={cn("mt-auto rounded-full px-2.5 py-0.5 text-[0.75rem] font-semibold",
                  state === "done" ? "bg-tint text-primary" : state === "now" ? "bg-warning/25 text-warning-foreground dark:text-warning" : "bg-muted text-muted-foreground")}>
                  {state === "done" ? n.done : state === "now" ? (num === 1 ? n.now : n.inProgress) : n.later}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <section className="rounded-3xl border border-border bg-card p-6" aria-live="polite">
        <p className="text-[0.8125rem] font-semibold text-muted-foreground">{n.stepOf(shown)} · {row.actor}</p>
        <h2 className="mt-1 text-xl font-bold">{row.title}</h2>
        <p className="mt-2">{n.details[shown - 1]}</p>
        <p className="mt-1 text-sm text-muted-foreground">{row.when}</p>
        {shown === 1 && total > 0 && <p className="mt-3 inline-block rounded-full bg-tint px-3 py-1 text-sm font-semibold text-primary">{t.sentOf(sent, total)}</p>}
        {(shown === 2 || shown === 3) && (
          <ol className="mt-4 grid gap-2 sm:grid-cols-3">
            {n.rows.slice(0, 3).map((r, i) => (
              <li key={r.actor} className={cn("rounded-2xl border p-3 text-sm", i + 1 === shown ? "border-primary bg-tint" : "border-border bg-background")}>
                <span className="block font-semibold">{r.actor}</span><span className="text-muted-foreground">{r.title}</span>
              </li>
            ))}
          </ol>
        )}
        <SourcesToggle sources={[n.source]} />
      </section>
      <section className="flex flex-wrap items-center gap-3 rounded-3xl border border-border bg-card p-5">
        <div className="min-w-0 flex-1 basis-60">
          <h2 className="font-bold">{n.requestTitle}</h2>
          <p className="text-sm text-muted-foreground">{n.requestText}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button className="min-h-11 rounded-full" onClick={onPerson}><MessageCircle className="h-4 w-4" />{t.chips.person}</Button>
          <BookCallButton sent={sent} total={total} held={held} />
          {onChat && <Button variant="outline" className="min-h-11 rounded-full" onClick={onChat}><Sparkles className="h-4 w-4" />{t.askAssistant}</Button>}
        </div>
      </section>
    </div>
  );
}
