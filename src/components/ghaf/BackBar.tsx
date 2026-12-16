import { ChevronLeft } from "lucide-react";
import { useBack } from "@/lib/back-trail";
import { useAppState } from "./app-state";

const BACK = { en: "Back", ar: "رجوع" } as const;

/**
 * The one Back control: first thing in the page content, same size and place on every inner page.
 * It returns to the page you came from. With none (a shared link, or just signed in) it goes to the page above (onBack),
 * and a page with nothing above it shows no button. inPage: onBack closes a step inside this page, so it always runs.
 * trail: where you are, last item current.
 * spaced: add the gap below (off inside a parent that already spaces its children).
 */
export function BackBar({ onBack, inPage = false, trail = [], spaced = true }: { onBack?: (() => void) | undefined; inPage?: boolean; trail?: string[]; spaced?: boolean }) {
  const { lang } = useAppState();
  const { goBack, canGoBack } = useBack(onBack);
  if (!canGoBack) return null;
  return (
    <nav aria-label={lang === "ar" ? "مسار الصفحة" : "Breadcrumb"} className={`${spaced ? "mb-5 " : ""}flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1`} data-testid="back-bar">
      <button type="button" onClick={inPage ? onBack : goBack}
        className="inline-flex min-h-10 items-center gap-1 rounded-full border border-border bg-card py-1.5 pe-4 ps-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-tint">
        <ChevronLeft className="h-4 w-4 shrink-0 rtl:-scale-x-100" aria-hidden="true" />{BACK[lang]}
      </button>
      {trail.length > 0 && (
        <ol className="flex min-w-0 flex-wrap items-center gap-1.5 text-[0.8125rem] text-muted-foreground">
          {trail.map((item, i) => (
            <li key={`${i}-${item}`} className="flex items-center gap-1.5">
              {i > 0 && <span aria-hidden="true">/</span>}
              <span aria-current={i === trail.length - 1 ? "page" : undefined} className={i === trail.length - 1 ? "font-semibold text-foreground" : undefined}>{item}</span>
            </li>
          ))}
        </ol>
      )}
    </nav>
  );
}
