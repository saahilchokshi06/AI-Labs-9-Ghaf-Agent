import { HOME_STRINGS } from "@/lib/home-i18n";
import type { Lang } from "@/lib/i18n";

const PILLS: { code: string; x: number; y: number }[] = [
  { code: "AED", x: 50, y: 6 }, { code: "EUR", x: 27, y: 18 }, { code: "GBP", x: 73, y: 18 },
  { code: "USD", x: 6, y: 46 }, { code: "SAR", x: 92, y: 46 }, { code: "INR", x: 20, y: 76 }, { code: "CNY", x: 77, y: 76 },
];

/** Decorative drawing only; it states no facts about currencies. */
export function HomeGlobe({ lang }: { lang: Lang }) {
  const h = HOME_STRINGS[lang];
  return (
    <figure className="relative mt-10 w-full max-w-[36rem]" aria-label={h.globeAlt} dir="ltr">
      <svg viewBox="0 0 400 150" className="block w-full text-primary/30" fill="none" aria-hidden="true">
        <path d="M10 150 A190 140 0 0 1 390 150" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 4" />
        <path d="M40 150 A160 115 0 0 1 360 150" stroke="currentColor" />
        {[60, 110, 160].map((r) => <path key={r} d={`M${200 - r} 150 A${r} 125 0 0 1 ${200 + r} 150`} stroke="currentColor" />)}
        <line x1="200" y1="20" x2="200" y2="150" stroke="currentColor" />
        <ellipse cx="200" cy="120" rx="165" ry="14" stroke="currentColor" />
        <ellipse cx="200" cy="80" rx="125" ry="9" stroke="currentColor" />
      </svg>
      <figcaption className="absolute inset-x-0 top-[36%] text-center text-[0.6875rem] font-semibold uppercase tracking-[0.3em] text-muted-foreground" dir="auto">{h.world}</figcaption>
      {PILLS.map((p) => (
        <span key={p.code} className="absolute inline-flex whitespace-nowrap -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 rounded-full border border-border bg-card py-1 ps-1 pe-3 text-[0.75rem] font-semibold shadow-sm" style={{ left: `${p.x}%`, top: `${p.y}%` }} aria-hidden="true">
          <span className="grid h-5 w-5 place-items-center rounded-full bg-primary text-[0.625rem] text-primary-foreground">{p.code[0]}</span>{p.code}
        </span>
      ))}
    </figure>
  );
}
