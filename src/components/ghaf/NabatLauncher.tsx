import { useAppState } from "./app-state";
import { HOME_STRINGS } from "@/lib/home-i18n";

/** Nabat's face: a small robot with a ghaf sprout. Decorative. */
export function NabatMark({ className = "h-10 w-11" }: { className?: string }) {
  return (
    <svg viewBox="0 0 54 50" className={className} aria-hidden="true">
      <path d="M27 10c0-5 3-8 8-8 0 5-3 8-8 8zM27 10c0-4-3-6-7-6 0 4 3 6 7 6z" fill="#7cb342" />
      <path d="M27 10v5" stroke="#4e7d2a" strokeWidth="2" />
      <rect x="5" y="14" width="44" height="32" rx="14" fill="#e9eee6" />
      <rect x="10" y="19" width="34" height="22" rx="10" fill="#1d2b27" />
      <circle cx="20" cy="29" r="3.2" fill="#9be15d" />
      <circle cx="34" cy="29" r="3.2" fill="#9be15d" />
      <path d="M23 35q4 3 8 0" stroke="#9be15d" strokeWidth="2" fill="none" strokeLinecap="round" />
      <rect x="1" y="25" width="5" height="10" rx="2.5" fill="#cfd8cc" />
      <rect x="48" y="25" width="5" height="10" rx="2.5" fill="#cfd8cc" />
    </svg>
  );
}

/**
 * The one way into the assistant on every customer-facing page: fixed to the bottom corner
 * (bottom-left in Arabic), so it never scrolls away. Phones show the face only.
 */
export function NabatLauncher({ onOpen, messages = 0 }: { onOpen: () => void; messages?: number }) {
  const { t, lang } = useAppState();
  const h = HOME_STRINGS[lang];
  return (
    <button type="button" onClick={onOpen} aria-label={messages ? `${h.openNabat}. ${t.officer.count(messages)}` : h.openNabat} data-testid="nabat-launcher"
      className="fixed bottom-5 end-5 z-40 flex items-center gap-3 rounded-2xl border border-border bg-card p-2 text-start text-foreground shadow-lg transition-transform hover:-translate-y-0.5 sm:pe-5">
      <NabatMark />
      {messages > 0 && <span aria-hidden="true" data-testid="nabat-badge" className="absolute -end-1.5 -top-1.5 grid h-6 min-w-6 place-items-center rounded-full bg-gold px-1.5 text-[0.75rem] font-extrabold text-gold-foreground">{messages}</span>}
      <span className="hidden leading-tight sm:block">
        <span className="block font-bold">{h.bubbleTitle}</span>
        <span className="block text-[0.8125rem] text-muted-foreground">{messages ? t.officer.count(messages) : h.bubbleSub}</span>
      </span>
    </button>
  );
}
