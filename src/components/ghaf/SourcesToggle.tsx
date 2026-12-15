import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useAppState } from "./app-state";
import { plainSource } from "@/lib/plain-source";

/** "Where this comes from": the same citation, in words a customer understands (no file or document codes). */
export function SourcesToggle({ sources }: { sources: string[] }) {
  const { t, lang } = useAppState();
  const [open, setOpen] = useState(false);
  const unique = [...new Set(sources.filter(Boolean).map((s) => plainSource(s, lang)).filter(Boolean))];
  if (unique.length === 0) return null;
  return (
    <div className="pt-3">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-[0.8125rem] font-medium text-muted-foreground hover:bg-muted/60 hover:text-foreground"
      >
        <span>{t.sourcesLabel}</span>
        {open ? <ChevronUp className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />}
      </button>
      {open && (
        <ul className="mt-1 space-y-1 px-2 text-[0.8125rem] text-muted-foreground">
          {unique.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
