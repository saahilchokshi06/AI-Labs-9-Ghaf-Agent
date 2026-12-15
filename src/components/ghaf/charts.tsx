import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';

/* Small SVG charts for the staff Insights tab. Thin marks, 2px gaps, rounded data ends, a hover tooltip on every
   mark, and a table view for every chart, so colour is never the only way to read a value. */

export interface Tip { x: number; y: number; title: string; body: string }

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(600);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(240, el.clientWidth)));
    ro.observe(el);
    setW(Math.max(240, el.clientWidth));
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

export function useTip() {
  const [tip, setTip] = useState<Tip | null>(null);
  const on = (title: string, body: string) => ({
    onMouseMove: (e: React.MouseEvent) => setTip({ x: e.clientX, y: e.clientY, title, body }),
    onMouseLeave: () => setTip(null),
    onFocus: (e: React.FocusEvent<Element>) => { const r = e.currentTarget.getBoundingClientRect(); setTip({ x: r.left + r.width / 2, y: r.top, title, body }); },
    onBlur: () => setTip(null),
    tabIndex: 0,
    'aria-label': `${title}: ${body}`,
  });
  const node = tip ? (
    <div role="tooltip" className="pointer-events-none fixed z-50 max-w-60 rounded-xl bg-foreground px-3 py-2 text-[0.75rem] text-background shadow-lg"
      style={{ left: Math.min(tip.x + 14, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 250), top: tip.y + 14 }}>
      <p className="font-semibold">{tip.title}</p><p>{tip.body}</p>
    </div>
  ) : null;
  return { on, node };
}

export function Legend({ items }: { items: { label: string; color: string; value?: number | string }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[0.8125rem] text-muted-foreground">
      {items.map((i) => (
        <li key={i.label} className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: i.color }} aria-hidden />
          {i.label}{i.value !== undefined && <strong className="tabular-nums text-foreground">{i.value}</strong>}
        </li>
      ))}
    </ul>
  );
}

export function ChartCard({ title, sub, legend, table, tableLabel, chartLabel, children, className = '' }: {
  title: string; sub?: string; legend?: ReactNode; table: { head: string[]; rows: (string | number)[][] };
  tableLabel: string; chartLabel: string; children: ReactNode; className?: string;
}) {
  const [asTable, setAsTable] = useState(false);
  return (
    <section className={`min-w-0 space-y-3 rounded-3xl border border-border bg-card p-5 ${className}`} aria-label={title}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h2 className="text-base font-bold">{title}</h2>
          {sub && <p className="text-[0.8125rem] text-muted-foreground">{sub}</p>}
          {legend}
        </div>
        <Button type="button" variant="ghost" size="sm" className="min-h-9 shrink-0 rounded-full" aria-pressed={asTable} onClick={() => setAsTable((v) => !v)}>
          {asTable ? chartLabel : tableLabel}
        </Button>
      </div>
      {asTable ? (
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr>{table.head.map((h) => <th key={h} className="border-b border-border px-2 py-1.5 text-start text-[0.75rem] font-semibold text-muted-foreground">{h}</th>)}</tr></thead>
          <tbody>{table.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className="border-b border-border px-2 py-1.5 tabular-nums">{c}</td>)}</tr>)}</tbody>
        </table></div>
      ) : children}
    </section>
  );
}

const niceMax = (v: number) => { if (v <= 4) return 4; const step = 10 ** Math.floor(Math.log10(v)); const m = Math.ceil(v / step); const n = m <= 2 ? 2 : m <= 4 ? 4 : m <= 5 ? 5 : 10; return Math.max(4, n * step); };

export function StackedBars({ labels, series, empty }: { labels: string[]; series: { label: string; color: string; values: number[] }[]; empty: string }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const { on, node } = useTip();
  const H = 220, P = { l: 30, r: 6, t: 14, b: 24 }, iw = w - P.l - P.r, ih = H - P.t - P.b;
  const totals = labels.map((_, i) => series.reduce((a, s) => a + (s.values[i] ?? 0), 0));
  const max = niceMax(Math.max(0, ...totals));
  if (totals.every((t) => t === 0)) return <p className="py-8 text-center text-sm text-muted-foreground">{empty}</p>;
  const slot = iw / labels.length, bw = Math.min(44, slot * 0.6);
  return (
    <div ref={ref} className="w-full">
      <svg width={w} height={H} style={{ direction: "ltr" }} role="img" aria-label={series.map((s) => s.label).join(', ')}>
        {[0, 1, 2, 3, 4].map((g) => { const y = P.t + ih - (ih * g) / 4; return <g key={g}><line x1={P.l} x2={w - P.r} y1={y} y2={y} stroke={g ? 'var(--viz-grid)' : 'var(--viz-axis)'} /><text x={P.l - 6} y={y + 4} fontSize="10.5" textAnchor="end" className="fill-muted-foreground">{(max * g) / 4}</text></g>; })}
        {labels.map((lab, i) => {
          const x = P.l + slot * i + slot / 2 - bw / 2;
          let y = P.t + ih;
          const shown = series.filter((s) => (s.values[i] ?? 0) > 0);
          return (
            <g key={lab}>
              {shown.map((s, si) => {
                const v = s.values[i] ?? 0; const h = (ih * v) / max; y -= h;
                const top = si === shown.length - 1;
                return <path key={s.label} d={barPath(x, y, bw, Math.max(h - (si ? 2 : 0), 1), top ? 4 : 0)} fill={s.color} {...on(`${lab} · ${s.label}`, String(v))} className="outline-none focus-visible:opacity-80" />;
              })}
              {(labels.length <= 10 || i % 2 === 0) && <text x={x + bw / 2} y={H - 6} fontSize="10.5" textAnchor="middle" className="fill-muted-foreground">{lab}</text>}
              {i === labels.length - 1 && totals[i]! > 0 && <text x={x + bw / 2} y={y - 5} fontSize="11" fontWeight="700" textAnchor="middle" className="fill-foreground">{totals[i]}</text>}
            </g>
          );
        })}
      </svg>
      {node}
    </div>
  );
}

/** A bar with only its top corners rounded (data end), anchored to the baseline. */
function barPath(x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}

export function Donut({ items, center, centerLabel, empty }: { items: { label: string; value: number; color: string }[]; center: string; centerLabel: string; empty: string }) {
  const { on, node } = useTip();
  const total = items.reduce((a, i) => a + i.value, 0);
  if (!total) return <p className="py-8 text-center text-sm text-muted-foreground">{empty}</p>;
  const R = 80, r = 54, cx = 100, cy = 100;
  let a0 = -Math.PI / 2;
  const pt = (a: number, rad: number) => [cx + rad * Math.cos(a), cy + rad * Math.sin(a)] as const;
  return (
    <div className="flex justify-center">
      <svg viewBox="0 0 200 200" className="w-full max-w-[15rem]" style={{ direction: "ltr" }} role="img" aria-label={items.map((i) => `${i.label} ${i.value}`).join(', ')}>
        {items.filter((i) => i.value > 0).map((i) => {
          const a1 = a0 + (2 * Math.PI * i.value) / total;
          const full = i.value === total;
          const gap = full ? 0 : 0.02, s = a0 + gap, e = a1 - gap, lg = e - s > Math.PI ? 1 : 0;
          const [x1, y1] = pt(s, R), [x2, y2] = pt(e, R), [x3, y3] = pt(e, r), [x4, y4] = pt(s, r);
          a0 = a1;
          const d = full
            ? `M${cx - R},${cy}A${R},${R} 0 1 1 ${cx + R},${cy}A${R},${R} 0 1 1 ${cx - R},${cy}ZM${cx - r},${cy}A${r},${r} 0 1 0 ${cx + r},${cy}A${r},${r} 0 1 0 ${cx - r},${cy}Z`
            : `M${x1},${y1}A${R},${R} 0 ${lg} 1 ${x2},${y2}L${x3},${y3}A${r},${r} 0 ${lg} 0 ${x4},${y4}Z`;
          return <path key={i.label} d={d} fill={i.color} fillRule="evenodd" {...on(i.label, `${i.value} · ${Math.round((i.value / total) * 100)}%`)} className="outline-none" />;
        })}
        <text x={cx} y={cy + 2} textAnchor="middle" fontSize="28" fontWeight="800" className="fill-foreground">{center}</text>
        <text x={cx} y={cy + 20} textAnchor="middle" fontSize="11" className="fill-muted-foreground">{centerLabel}</text>
      </svg>
      {node}
    </div>
  );
}

export function HeatMap({ rows, cols, values, fewer, more }: { rows: string[]; cols: string[]; values: number[][]; fewer: string; more: string }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const { on, node } = useTip();
  const max = Math.max(1, ...values.flat());
  const lx = 64, top = 20, ch = 28, cw = (w - lx) / cols.length;
  const step = (v: number) => (v === 0 ? 0 : Math.min(6, 1 + Math.floor(((v - 1) / max) * 6)));
  return (
    <div ref={ref} className="w-full space-y-2">
      <svg width={w} height={top + ch * rows.length + 2} style={{ direction: "ltr" }} role="img" aria-label={rows.join(', ')}>
        {cols.map((c, j) => <text key={c} x={lx + cw * j + cw / 2} y={13} fontSize="10.5" textAnchor="middle" className="fill-muted-foreground">{c}</text>)}
        {rows.map((rLabel, i) => (
          <g key={rLabel}>
            <text x={lx - 8} y={top + ch * i + ch / 2 + 4} fontSize="10.5" textAnchor="end" className="fill-muted-foreground">{rLabel}</text>
            {cols.map((c, j) => {
              const v = values[i]?.[j] ?? 0, k = step(v);
              return (
                <g key={c}>
                  <rect x={lx + cw * j + 1} y={top + ch * i + 1} width={cw - 2} height={ch - 2} rx={5} fill={`var(--heat-${k})`} {...on(`${rLabel} · ${c}`, String(v))} className="outline-none" />
                  {v > 0 && v === max && <text x={lx + cw * j + cw / 2} y={top + ch * i + ch / 2 + 4} fontSize="11" fontWeight="700" textAnchor="middle" fill="#fff" pointerEvents="none">{v}</text>}
                </g>
              );
            })}
          </g>
        ))}
      </svg>
      <div className="flex items-center gap-1.5 text-[0.75rem] text-muted-foreground" aria-hidden>
        <span>{fewer}</span>{[0, 1, 2, 3, 4, 5, 6].map((k) => <span key={k} className="inline-block h-2.5 w-5 rounded-sm" style={{ background: `var(--heat-${k})` }} />)}<span>{more}</span>
      </div>
      {node}
    </div>
  );
}

export function HBars({ items, unit = '', empty }: { items: { label: string; value: number; color?: string }[]; unit?: string; empty: string }) {
  const { on, node } = useTip();
  const max = Math.max(0, ...items.map((i) => i.value));
  if (!max) return <p className="py-8 text-center text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="space-y-2.5">
      {items.map((i) => (
        <li key={i.label} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)] items-center gap-3 text-[0.8125rem]">
          <span className="truncate" title={i.label}>{i.label}</span>
          <span className="flex min-w-0 items-center gap-2">
            <span className="h-3.5 rounded-e-[4px] outline-none" style={{ width: `${Math.max(2, (i.value / max) * 85)}%`, background: i.color ?? 'var(--viz-1)' }} {...on(i.label, `${i.value}${unit}`)} />
            <strong className="tabular-nums">{i.value}{unit}</strong>
          </span>
        </li>
      ))}
      {node}
    </ul>
  );
}

export function VBars({ items, empty }: { items: { label: string; value: number; color: string }[]; empty: string }) {
  const { on, node } = useTip();
  const max = Math.max(0, ...items.map((i) => i.value));
  if (!max) return <p className="py-8 text-center text-sm text-muted-foreground">{empty}</p>;
  return (
    <div className="grid h-48 grid-flow-col items-end gap-3" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0,1fr))` }}>
      {items.map((i) => (
        <div key={i.label} className="flex h-full min-w-0 flex-col items-center justify-end gap-1">
          <strong className="text-[0.8125rem] tabular-nums">{i.value}</strong>
          <span className="w-full max-w-12 rounded-t-[4px] outline-none" style={{ height: `${Math.max(2, (i.value / max) * 75)}%`, background: i.color }} {...on(i.label, String(i.value))} />
          <span className="truncate text-[0.75rem] text-muted-foreground" title={i.label}>{i.label}</span>
        </div>
      ))}
      {node}
    </div>
  );
}
