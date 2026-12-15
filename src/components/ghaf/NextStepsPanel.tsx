import { MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAppState } from "./app-state";
import { BookCallButton } from "./BookCallDialog";
import { SourcesToggle } from "./SourcesToggle";
import { activeNextStep } from "@/lib/next-steps";
import { cn } from "@/lib/utils";

export function NextStepsPanel({ total, sent, held, onPerson }: { total: number; sent: number; held: number; onPerson: () => void }) {
  const { t } = useAppState();
  const active = activeNextStep(total, sent);
  return (
    <div className="space-y-6">
      <header>
        <p className="text-[0.8125rem] font-medium text-muted-foreground">{t.breadcrumb}</p>
        <h1 className="mt-2 text-3xl font-extrabold md:text-4xl">{t.nav.next}</h1>
      </header>
      <div className="rounded-3xl border border-border bg-card p-2">
        <ol className="divide-y divide-border">
          {t.nextSteps.rows.map((row, index) => {
            const current = index + 1 === active;
            return (
              <li key={row.title} aria-current={current ? "step" : undefined}
                className={cn("grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-4 gap-y-3 rounded-2xl p-4 md:p-5", current && "bg-tint")}>
                <span className={cn("grid h-10 w-10 place-items-center rounded-full text-sm font-bold", current ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>{index + 1}</span>
                <div className="min-w-0">
                  <h2 className="font-semibold text-lg">{row.title}</h2>
                  <p className="mt-1 text-sm text-muted-foreground">{row.when}</p>
                  <span className="mt-3 inline-block max-w-full rounded-full border border-border bg-background px-3 py-1 text-[0.8125rem] font-semibold text-primary">{row.actor}</span>
                </div>
              </li>
            );
          })}
        </ol>
        <div className="px-4 pb-2">
          <SourcesToggle sources={[t.nextSteps.source]} />
        </div>
      </div>
      <section className="rounded-3xl border border-border bg-card p-6">
        <h2 className="text-xl font-bold">{t.nextSteps.requestTitle}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{t.nextSteps.requestText}</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button className="min-h-11 rounded-full" onClick={onPerson}><MessageCircle className="h-4 w-4" />{t.chips.person}</Button>
          <BookCallButton sent={sent} total={total} held={held} />
        </div>
        <SourcesToggle sources={[t.nextSteps.requestSource]} />
      </section>
    </div>
  );
}
