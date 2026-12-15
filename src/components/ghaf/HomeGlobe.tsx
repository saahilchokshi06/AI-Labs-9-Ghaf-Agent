import { useEffect, useRef } from "react";
import { HOME_STRINGS } from "@/lib/home-i18n";
import type { Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";

// Drawing units: the stage is 620 x 470; everything scales with its width.
const W = 620, H = 470, CX = 300, CY = 240, R = 178, TILT = 0.38;
const DEG = Math.PI / 180;

/** Currency orbits around the globe: tilt in degrees, radii, speed (radians per second). */
const ORBITS = [
  { tilt: -11, rx: 252, ry: 74, speed: 0.19, codes: ["AED", "GBP", "INR"] },
  { tilt: 13, rx: 228, ry: 104, speed: -0.15, codes: ["EUR", "SAR", "CNY"] },
  { tilt: 3, rx: 262, ry: 48, speed: 0.11, codes: ["USD"] },
] as const;
const PILLS = ORBITS.flatMap((o, oi) => o.codes.map((code, i) => ({ code, oi, offset: (i / o.codes.length) * 2 * Math.PI + o.tilt / 40 })));

/** Rough continent outlines (longitude, latitude), turned into a dot pattern once. Decoration only. */
const LAND: [number, number][][] = [
  [[-17, 15], [-5, 35], [10, 37], [32, 31], [43, 12], [51, 11], [40, -5], [40, -15], [33, -26], [20, -35], [12, -17], [9, 4], [-8, 5]],
  [[-10, 36], [-9, 43], [-2, 48], [5, 52], [10, 57], [20, 60], [28, 70], [40, 66], [40, 45], [28, 41], [15, 40], [3, 42]],
  [[40, 45], [40, 66], [60, 70], [100, 75], [140, 72], [180, 66], [160, 58], [140, 50], [130, 40], [122, 30], [110, 20], [105, 10], [100, 2], [95, 15], [88, 22], [80, 8], [72, 20], [60, 25], [50, 30], [44, 38]],
  [[35, 30], [44, 30], [50, 26], [56, 26], [59, 22], [52, 16], [44, 12], [39, 20]],
  [[114, -22], [122, -18], [132, -12], [142, -11], [153, -27], [146, -38], [135, -34], [115, -34]],
  [[-165, 65], [-140, 70], [-95, 72], [-70, 62], [-55, 50], [-70, 42], [-80, 30], [-82, 25], [-97, 20], [-105, 22], [-118, 33], [-125, 45], [-135, 58], [-160, 58]],
  [[-97, 20], [-88, 15], [-80, 8], [-75, 10], [-60, 8], [-50, 0], [-35, -7], [-40, -22], [-58, -38], [-68, -55], [-75, -45], [-72, -20], [-80, -5]],
  [[-50, 60], [-40, 65], [-20, 72], [-30, 82], [-60, 80], [-55, 70]],
  [[95, 5], [105, -6], [120, -9], [140, -6], [125, 0], [110, 2]],
  [[-6, 50], [2, 51], [-2, 58], [-6, 56]],
  [[130, 32], [141, 36], [142, 44], [136, 38]],
];
let landDots: [number, number][] | null = null;
function getLandDots(): [number, number][] {
  if (landDots) return landDots;
  const m = document.createElement("canvas");
  m.width = 360; m.height = 180;
  const c = m.getContext("2d");
  const dots: [number, number][] = [];
  if (!c) return (landDots = dots);
  c.fillStyle = "#000";
  for (const poly of LAND) {
    c.beginPath();
    poly.forEach(([lo, la], i) => (i ? c.lineTo(lo + 180, 90 - la) : c.moveTo(lo + 180, 90 - la)));
    c.closePath(); c.fill();
  }
  const data = c.getImageData(0, 0, 360, 180).data;
  for (let la = -80; la <= 80; la += 3.2) for (let lo = -180; lo < 180; lo += 3.2) {
    const x = Math.floor(lo + 180), y = Math.floor(90 - la);
    if ((data[(y * 360 + x) * 4 + 3] ?? 0) > 0) dots.push([lo * DEG, la * DEG]);
  }
  return (landDots = dots);
}

/** Globe point -> screen point plus depth (z > 0 faces the viewer). */
function project(lo: number, la: number, rot: number): [number, number, number] {
  const x = Math.cos(la) * Math.sin(lo + rot), y = Math.sin(la), z = Math.cos(la) * Math.cos(lo + rot);
  return [CX + R * x, CY - R * (y * Math.cos(TILT) - z * Math.sin(TILT)), z * Math.cos(TILT) + y * Math.sin(TILT)];
}
function orbitPoint(o: (typeof ORBITS)[number], t: number): [number, number] {
  const a = o.tilt * DEG, px = o.rx * Math.cos(t), py = o.ry * Math.sin(t);
  return [CX + px * Math.cos(a) - py * Math.sin(a), CY + px * Math.sin(a) + py * Math.cos(a)];
}

/**
 * Decorative dotted globe that turns, with currency labels moving on three orbits. Labels behind the
 * globe pass under it. States no facts about currencies. Holds still under prefers-reduced-motion.
 */
export function HomeGlobe({ lang }: { lang: Lang }) {
  const h = HOME_STRINGS[lang];
  const stage = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const pills = useRef<(HTMLSpanElement | null)[]>([]);

  useEffect(() => {
    const el = stage.current, cv = canvas.current, ctx = cv?.getContext("2d");
    if (!el || !cv || !ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const dots = getLandDots();
    let t = 8, last: number | null = null, raf = 0, scale = 1;

    const css = getComputedStyle(el);
    const color = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
    let ink = color("--primary", "#2a5546"), card = color("--card", "#fff"), tint = color("--tint", "#e7f0e9"), gold = color("--gold", "#d8a531");

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      scale = el.clientWidth / W;
      cv.width = Math.round(W * scale * dpr); cv.height = Math.round(H * scale * dpr);
      ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
      ink = color("--primary", ink); card = color("--card", card); tint = color("--tint", tint); gold = color("--gold", gold);
    };

    const orbitLine = (o: (typeof ORBITS)[number], from: number, to: number, alpha: number) => {
      ctx.beginPath();
      for (let k = 0; k <= 80; k++) { const [x, y] = orbitPoint(o, from + ((to - from) * k) / 80); if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
      ctx.strokeStyle = ink; ctx.setLineDash([]); ctx.lineWidth = 1; ctx.globalAlpha = alpha * 0.35; ctx.stroke();
      ctx.setLineDash([0.1, 16]); ctx.lineCap = "round"; ctx.lineWidth = 4; ctx.globalAlpha = alpha; ctx.stroke();
      ctx.setLineDash([]); ctx.globalAlpha = 1;
    };
    const gridLine = (pts: [number, number, number][]) => {
      ctx.beginPath(); let on = false;
      for (const [x, y, z] of pts) { if (z > 0) { if (on) ctx.lineTo(x, y); else ctx.moveTo(x, y); on = true; } else on = false; }
      ctx.stroke();
    };

    const draw = () => {
      const rot = t * 0.12;
      ctx.clearRect(0, 0, W, H);
      ORBITS.forEach((o) => orbitLine(o, Math.PI, 2 * Math.PI, 0.28));
      const g = ctx.createRadialGradient(CX - R * 0.35, CY - R * 0.4, R * 0.1, CX, CY, R);
      g.addColorStop(0, card); g.addColorStop(1, tint);
      ctx.beginPath(); ctx.arc(CX, CY, R, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = ink; ctx.lineWidth = 1.4; ctx.globalAlpha = 0.35; ctx.stroke();
      ctx.lineWidth = 1; ctx.globalAlpha = 0.12;
      for (let la = -60; la <= 60; la += 30) gridLine(Array.from({ length: 73 }, (_, i) => project(i * 5 * DEG, la * DEG, rot)));
      for (let lo = 0; lo < 360; lo += 30) gridLine(Array.from({ length: 37 }, (_, i) => project(lo * DEG, (i * 5 - 90) * DEG, rot)));
      ctx.fillStyle = ink;
      for (const [lo, la] of dots) {
        const [x, y, z] = project(lo, la, rot);
        if (z <= 0.02) continue;
        ctx.globalAlpha = 0.18 + 0.5 * z; ctx.beginPath(); ctx.arc(x, y, 0.9 + 1.1 * z, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      const [dx, dy, dz] = project(55.3 * DEG, 25.2 * DEG, rot); // Dubai
      if (dz > 0) {
        ctx.fillStyle = gold; ctx.globalAlpha = 0.28; ctx.beginPath(); ctx.arc(dx, dy, 10, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(dx, dy, 4.5, 0, Math.PI * 2); ctx.fill();
      }
      ORBITS.forEach((o) => orbitLine(o, 0, Math.PI, 0.55));
      PILLS.forEach((p, i) => {
        const node = pills.current[i], o = ORBITS[p.oi];
        if (!node || !o) return;
        const a = p.offset + t * o.speed, [x, y] = orbitPoint(o, a), front = Math.sin(a) > 0;
        node.style.transform = `translate(${(x * scale).toFixed(1)}px, ${(y * scale).toFixed(1)}px) translate(-50%, -50%) scale(${front ? 1 : 0.86})`;
        node.style.zIndex = front ? "5" : "1"; // behind: under the canvas, so the globe hides it
        node.style.opacity = front ? "1" : "0.75";
      });
    };
    const frame = (now: number) => {
      if (last !== null && !still.matches && !document.hidden) t += Math.min(0.1, (now - last) / 1000);
      last = now; draw(); raf = requestAnimationFrame(frame);
    };
    resize();
    raf = requestAnimationFrame(frame);
    const ro = new ResizeObserver(() => { resize(); draw(); });
    ro.observe(el);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, []);

  return (
    <figure ref={stage} className="relative mt-6 aspect-[620/470] w-full max-w-[38rem]" aria-label={h.globeAlt} dir="ltr">
      <canvas ref={canvas} className="absolute inset-0 z-[2] h-full w-full" aria-hidden="true" />
      {PILLS.map((p, i) => (
        <span key={p.code} ref={(n) => { pills.current[i] = n; }} aria-hidden="true"
          className={cn("absolute start-0 top-0 inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border py-1 ps-1 pe-3 text-[0.8125rem] font-bold shadow-md will-change-transform",
            p.code === "AED" ? "border-lime bg-lime text-lime-foreground" : "border-border bg-card text-foreground")}>
          <span className="grid h-6 w-6 place-items-center rounded-full bg-primary text-[0.6875rem] text-primary-foreground">{p.code[0]}</span>{p.code}
        </span>
      ))}
    </figure>
  );
}
