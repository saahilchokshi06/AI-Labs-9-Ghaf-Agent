import { useEffect, useRef } from "react";
import { HOME_STRINGS } from "@/lib/home-i18n";
import type { Lang } from "@/lib/i18n";

const PILLS = ["AED", "EUR", "GBP", "SAR", "CNY", "INR", "USD"];
const C = 200, R = 140;                               // sphere centre and radius (viewBox units)
const OX = 188, OY = 56, TILT = (-14 * Math.PI) / 180; // currency orbit and its tilt
const VB_Y = 30;                                      // viewBox starts at y=30 (crops empty space)
const PARALLELS = [-0.72, -0.4, 0, 0.4, 0.72];

const orbitPoint = (a: number): [number, number] => {
  const x = OX * Math.cos(a), y = OY * Math.sin(a);
  return [C + x * Math.cos(TILT) - y * Math.sin(TILT), C + x * Math.sin(TILT) + y * Math.cos(TILT)];
};
const arc = (a0: number, a1: number) =>
  Array.from({ length: 61 }, (_, i) => orbitPoint(a0 + ((a1 - a0) * i) / 60)).map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
const BACK = arc(Math.PI, 2 * Math.PI);
const FRONT = arc(0, Math.PI);

/**
 * Decorative line globe: a full sphere whose meridians turn, with currency labels revolving on a tilted orbit
 * (smaller and fainter behind the sphere). States no facts about currencies. Still under prefers-reduced-motion.
 */
export function HomeGlobe({ lang }: { lang: Lang }) {
  const h = HOME_STRINGS[lang];
  const stage = useRef<HTMLDivElement>(null);
  const meridians = useRef<(SVGEllipseElement | null)[]>([]);
  const pills = useRef<(HTMLSpanElement | null)[]>([]);

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let t = 0, last: number | null = null, raf = 0;
    const draw = () => {
      const w = el.clientWidth / 400;
      meridians.current.forEach((m, i) => m?.setAttribute("rx", String(Math.abs(Math.sin(t * 0.35 + (i * Math.PI) / 6)) * R)));
      pills.current.forEach((p, i) => {
        if (!p) return;
        const a = t * 0.22 + (i * 2 * Math.PI) / PILLS.length;
        const [x, y] = orbitPoint(a), z = Math.sin(a); // z > 0: in front of the sphere
        p.style.transform = `translate(${x * w}px, ${(y - VB_Y) * w}px) translate(-50%, -50%) scale(${(0.82 + 0.09 * (z + 1)).toFixed(3)})`;
        p.style.opacity = (0.55 + 0.225 * (z + 1)).toFixed(2);
        p.style.zIndex = z > 0 ? "5" : "1";
      });
    };
    const frame = (now: number) => {
      if (last !== null && !still.matches) t += (now - last) / 1000;
      last = now; draw(); raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    const ro = new ResizeObserver(draw);
    ro.observe(el);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, []);

  const orbit = (d: string, z: string) => (
    <svg viewBox={`0 ${VB_Y} 400 340`} className={`absolute inset-0 h-full w-full overflow-visible text-primary/30 ${z}`} aria-hidden="true">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.6" strokeDasharray="2 5" strokeLinecap="round" />
    </svg>
  );

  return (
    <figure ref={stage} className="relative mx-auto mt-8 aspect-[400/340] w-full max-w-[36rem]" aria-label={h.globeAlt} dir="ltr">
      {orbit(BACK, "z-0")}
      <svg viewBox={`0 ${VB_Y} 400 340`} className="absolute inset-0 z-[2] h-full w-full overflow-visible text-primary/25" aria-hidden="true">
        <g fill="none" stroke="currentColor" strokeWidth="1.2">
          <circle cx={C} cy={C} r={R} />
          {PARALLELS.map((f) => { const rx = R * Math.sqrt(1 - f * f); return <ellipse key={f} cx={C} cy={C + f * R} rx={rx} ry={rx * 0.16} />; })}
          {Array.from({ length: 6 }, (_, i) => <ellipse key={i} ref={(n) => { meridians.current[i] = n; }} cx={C} cy={C} rx={R * Math.abs(Math.sin((i * Math.PI) / 6))} ry={R} />)}
          <line x1={C} y1={C - R} x2={C} y2={C + R} />
        </g>
      </svg>
      <figcaption className="absolute inset-x-0 top-[2%] z-[3] text-center text-[0.75rem] font-semibold uppercase tracking-[0.3em] text-muted-foreground" dir="auto">{h.world}</figcaption>
      {orbit(FRONT, "z-[4] pointer-events-none")}
      {PILLS.map((code, i) => (
        <span key={code} ref={(n) => { pills.current[i] = n; }} aria-hidden="true"
          className="absolute start-0 top-0 inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-card py-1 ps-1 pe-3 text-[0.8125rem] font-semibold shadow-md will-change-transform">
          <span className="grid h-6 w-6 place-items-center rounded-full bg-primary text-[0.6875rem] text-primary-foreground">{code[0]}</span>{code}
        </span>
      ))}
    </figure>
  );
}
