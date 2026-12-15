import { HOME_STRINGS } from "@/lib/home-i18n";
import type { Lang } from "@/lib/i18n";

const PILLS: { code: string; sign: string; x: number; y: number; hub?: boolean }[] = [
  { code: "AED", sign: "د.إ", x: 50, y: 3, hub: true }, { code: "EUR", sign: "€", x: 9, y: 17 }, { code: "GBP", sign: "£", x: 91, y: 17 },
  { code: "USD", sign: "$", x: 5, y: 52 }, { code: "SAR", sign: "ر.س", x: 95, y: 52 }, { code: "INR", sign: "₹", x: 16, y: 88 }, { code: "CNY", sign: "¥", x: 84, y: 88 },
];
// Gold routes from the UAE hub to the other markets on the sphere.
const ROUTES = ["M240 192 Q200 110 150 128", "M240 192 Q212 120 182 112", "M240 192 Q160 120 86 160", "M240 192 Q262 170 274 222", "M240 192 Q300 130 322 178"];
const STOPS: [number, number][] = [[150, 128], [182, 112], [86, 160], [274, 222], [322, 178]];

/** Decorative drawing only; it states no facts about currencies. Motion stops under prefers-reduced-motion. */
export function HomeGlobe({ lang }: { lang: Lang }) {
  const h = HOME_STRINGS[lang];
  return (
    <figure className="ghaf-globe relative mx-auto mt-10 aspect-square w-full max-w-[26rem]" aria-label={h.globeAlt} dir="ltr">
      <svg viewBox="0 0 400 400" className="block h-full w-full overflow-visible" aria-hidden="true">
        <defs>
          <radialGradient id="gg-sphere" cx="36%" cy="30%" r="78%"><stop offset="0" stopColor="#5A9A77" /><stop offset=".5" stopColor="#1E4D3A" /><stop offset="1" stopColor="#0A2117" /></radialGradient>
          <radialGradient id="gg-glow" cx="50%" cy="50%" r="50%"><stop offset=".74" stopColor="#6FB58C" stopOpacity=".45" /><stop offset="1" stopColor="#6FB58C" stopOpacity="0" /></radialGradient>
          <pattern id="gg-dots" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.1" fill="#fff" fillOpacity=".14" /></pattern>
          <clipPath id="gg-clip"><circle cx="200" cy="200" r="150" /></clipPath>
          <clipPath id="gg-front"><rect x="0" y="200" width="400" height="200" /></clipPath>
        </defs>
        <circle cx="200" cy="200" r="198" fill="url(#gg-glow)" />
        <g transform="rotate(-14 200 200)"><ellipse className="gg-flow" cx="200" cy="200" rx="188" ry="50" fill="none" stroke="#C9F06B" strokeOpacity=".45" strokeWidth="1.4" /></g>
        <g clipPath="url(#gg-clip)">
          <circle cx="200" cy="200" r="150" fill="url(#gg-sphere)" />
          <rect x="50" y="50" width="300" height="300" fill="url(#gg-dots)" />
          <g fill="none" stroke="#fff" strokeOpacity=".14">
            <ellipse cx="200" cy="200" rx="150" ry="22" /><ellipse cx="200" cy="125" rx="130" ry="17" /><ellipse cx="200" cy="275" rx="130" ry="17" />
            <ellipse cx="200" cy="75" rx="83" ry="10" /><ellipse cx="200" cy="325" rx="83" ry="10" />
          </g>
          <g fill="none" stroke="#fff" strokeOpacity=".22">
            {[0, 1, 2, 3, 4, 5].map((i) => <ellipse key={i} className="gg-meridian" cx="200" cy="200" rx="150" ry="150" style={{ animationDelay: `${(-i * 14) / 6}s` }} />)}
          </g>
          <g fill="none" stroke="#C9F06B" strokeWidth="1.8" strokeLinecap="round">
            {ROUTES.map((d, i) => <path key={d} className="gg-flow" d={d} style={{ animationDelay: `${-i * 0.5}s` }} />)}
          </g>
          <g fill="#F2F7EE">{STOPS.map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="3.2" />)}</g>
          <ellipse cx="150" cy="125" rx="78" ry="48" fill="#fff" fillOpacity=".07" />
        </g>
        <circle cx="200" cy="200" r="150" fill="none" stroke="#A7D6B9" strokeOpacity=".6" strokeWidth="1.2" />
        <circle className="gg-pulse" cx="240" cy="192" r="6" fill="#C9F06B" />
        <circle cx="240" cy="192" r="6" fill="#C9F06B" stroke="#0F2E22" strokeWidth="2" />
        <g transform="rotate(-14 200 200)" clipPath="url(#gg-front)"><ellipse className="gg-flow" cx="200" cy="200" rx="188" ry="50" fill="none" stroke="#C9F06B" strokeWidth="1.8" /></g>
      </svg>
      <figcaption className="sr-only" dir="auto">{h.world}</figcaption>
      {PILLS.map((p, i) => (
        <span key={p.code} className="gg-float absolute inline-flex -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-card py-1 ps-1 pe-3 text-[0.75rem] font-semibold shadow-sm" style={{ left: `${p.x}%`, top: `${p.y}%`, animationDelay: `${-i * 0.9}s` }} aria-hidden="true">
          <span className={p.hub ? "grid h-6 min-w-6 place-items-center rounded-full bg-lime px-1 text-[0.6875rem] text-lime-foreground" : "grid h-6 min-w-6 place-items-center rounded-full bg-primary px-1 text-[0.6875rem] text-primary-foreground"}>{p.sign}</span>{p.code}
        </span>
      ))}
    </figure>
  );
}
