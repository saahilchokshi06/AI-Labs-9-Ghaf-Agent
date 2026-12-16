import { Link } from "@tanstack/react-router";
import { UserRound } from "lucide-react";
import { docName } from "@/lib/documents-i18n";
import { useAppState } from "./app-state";
import { formatDubai } from "./DocumentsLibrary";

export interface OfficerMessage { documentCode: string | null; documentName?: string; body: string; createdAt: string }

/** Messages a service officer sent, inside Nabat. Marked as written by a person, so nobody takes them for the AI. Oldest first. */
export function OfficerMessages({ messages }: { messages: OfficerMessage[] }) {
  const { t, lang, customerId } = useAppState();
  if (!messages.length) return null;
  return (
    <div className="space-y-2" data-testid="nabat-officer-messages">
      {[...messages].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).map((m) => (
        <article key={`${m.createdAt}-${m.documentCode}`} className="max-w-[92%] space-y-1 rounded-2xl border border-warning/45 bg-warning/15 px-4 py-3">
          <p className="flex items-center gap-1.5 text-[0.8125rem] font-bold"><UserRound className="h-4 w-4 shrink-0" aria-hidden="true" />{t.officer.from}</p>
          <p className="text-[0.75rem] text-muted-foreground">{m.documentCode ? `${docName(m.documentCode, m.documentName ?? m.documentCode, lang)} · ` : ""}{formatDubai(m.createdAt, lang)}</p>
          <p dir="auto" className="whitespace-pre-wrap text-sm leading-relaxed">{m.body}</p>
        </article>
      ))}
      <p className="text-[0.75rem] text-muted-foreground">
        {t.officer.reply}{" "}
        <Link to="/vault" search={{ business: customerId }} className="font-semibold text-primary underline">{t.officer.open}</Link>
      </p>
    </div>
  );
}
