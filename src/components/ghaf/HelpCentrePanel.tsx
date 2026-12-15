import { MessageCircle } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { useAppState } from "./app-state";
import { BookCallButton } from "./BookCallDialog";
import { SourcesToggle } from "./SourcesToggle";

export function HelpCentrePanel({ total, sent, held, onPerson }: { total: number; sent: number; held: number; onPerson: () => void }) {
  const { t } = useAppState();
  return (
    <div className="space-y-6">
      <header>
        <p className="text-[0.8125rem] font-medium text-muted-foreground">{t.breadcrumb}</p>
        <h1 className="mt-2 text-3xl font-extrabold md:text-4xl">{t.nav.help}</h1>
      </header>
      <section className="rounded-3xl border border-border bg-card p-6">
        <Accordion type="single" collapsible className="border-y border-border">
          {t.helpCentre.questions.map((item, index) => (
            <AccordionItem key={item.question} value={String(index)} className="border-border last:border-b-0">
              <AccordionTrigger className="min-h-11 gap-4 py-4 text-start text-base font-semibold hover:no-underline hover:text-primary">
                <span className="min-w-0">{item.question}</span>
              </AccordionTrigger>
              <AccordionContent className="pb-4 pe-8">
                <p className="text-sm leading-relaxed">{item.answer}</p>
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
        <SourcesToggle sources={t.helpCentre.questions.map((q) => q.source)} />
      </section>
      <div className="space-y-4 rounded-3xl border border-border bg-card p-6">
        <p className="font-medium">{t.helpCentre.notHere}</p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={onPerson} className="h-auto min-h-11 max-w-full rounded-full py-2.5 text-start whitespace-normal">
            <MessageCircle className="h-4 w-4 shrink-0" />{t.helpCentre.ask}
          </Button>
          <BookCallButton sent={sent} total={total} held={held} />
        </div>
      </div>
    </div>
  );
}