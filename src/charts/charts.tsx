import { useState } from "react";
import type { ParetoBar } from "../lib/pareto";
import { C } from "../lib/theme";
import { pct, usd } from "../lib/format";
import { useWidth } from "./useWidth";

const trunc = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
const ticks = [0, 0.2, 0.4, 0.6, 0.8, 1];

/** A round axis: step from 1/2/2.5/5 × 10^k, about four steps. */
export function niceAxis(maxVal: number): { max: number; ticks: number[] } {
  const raw = Math.max(maxVal, 1e-9) / 4;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw)!;
  const n = Math.ceil(maxVal / step - 1e-9);
  return { max: n * step, ticks: Array.from({ length: n + 1 }, (_, i) => +(i * step).toFixed(10)) };
}

function YAxis({ x, y0, h, max = 1, fmt = (v: number) => pct(v), width }: { x: number; y0: number; h: number; max?: number; fmt?: (v: number) => string; width: number }) {
  const ts = max === 1 ? ticks : niceAxis(max).ticks;
  return (
    <g>
      {ts.map((t) => {
        const y = y0 + h - (t / max) * h;
        return (
          <g key={t}>
            <line x1={x} x2={width} y1={y} y2={y} stroke={C.rule} strokeWidth={1} />
            <text x={x - 6} y={y + 4} textAnchor="end" fontSize={10.5} fill={C.muted}>{fmt(t)}</text>
          </g>
        );
      })}
    </g>
  );
}

function XLabels({ labels, xs, y, rotate, max = 26 }: { labels: string[]; xs: number[]; y: number; rotate: boolean; max?: number }) {
  return (
    <g>
      {labels.map((l, i) => (
        <text key={i} x={xs[i]} y={y} fontSize={11} fill={C.ink} textAnchor={rotate ? "end" : "middle"}
          transform={rotate ? `rotate(-40 ${xs[i]} ${y})` : undefined}>
          <title>{l}</title>
          {trunc(l, max)}
        </text>
      ))}
    </g>
  );
}

/** Bars sorted descending with value labels, cumulative-share line, dashed 80% rule (like the Altair chart). */
export function ParetoChart({ bars, col, height = 380 }: { bars: ParetoBar[]; col: "cost_share" | "count_share"; height?: number }) {
  const [ref, cw] = useWidth<HTMLDivElement>();
  const R = 10, T = 16, B = 118;
  const width = Math.max(cw, 44 + R + bars.length * 30);
  // a rotated first label hangs to the left of its bar: leave room for it
  const first = Math.min(24, bars[0]?.label.length ?? 0) * 6.2 * 0.77;
  const bw0 = (width - 44 - R) / Math.max(1, bars.length);
  const L = Math.max(44, first - bw0 / 2 + 4);
  const plotW = width - L - R, plotH = height - T - B;
  const bw = plotW / Math.max(1, bars.length);
  const y = (v: number) => T + plotH - Math.min(1, v) * plotH;
  const xs = bars.map((_, i) => L + bw * i + bw / 2);
  const line = bars.filter((b) => !b.others);
  const color = col === "cost_share" ? C.costBar : C.countBar;
  return (
    <div ref={ref} className="graph-box plain">
      <svg width={width} height={height} role="img" aria-label="Pareto chart: bars sorted by share, cumulative line and 80% rule">
        <YAxis x={L} y0={T} h={plotH} width={width - R} />
        <text x={12} y={T + plotH / 2} fontSize={10.5} fill={C.muted} transform={`rotate(-90 12 ${T + plotH / 2})`} textAnchor="middle">share</text>
        {bars.map((b, i) => (
          <g key={b.label}>
            <rect x={L + bw * i + bw * 0.12} y={y(b.value)} width={bw * 0.76} height={T + plotH - y(b.value)} fill={color}>
              <title>{`${b.label}\n${pct(b.value, 1)} · ${b.count.toLocaleString()} · ${usd(b.cost)} (masked)`}</title>
            </rect>
            <text x={xs[i]} y={y(b.value) - 5} textAnchor="middle" fontSize={10.5} fill={C.ink}>{pct(b.value)}</text>
          </g>
        ))}
        <polyline points={line.map((b, i) => `${xs[i]},${y(b.cum)}`).join(" ")} fill="none" stroke={C.ink} strokeWidth={1.6} />
        {line.map((b, i) => (
          <circle key={b.label} cx={xs[i]} cy={y(b.cum)} r={3} fill={C.ink}>
            <title>{`cumulative ${pct(b.cum)}`}</title>
          </circle>
        ))}
        <line x1={L} x2={width - R} y1={y(0.8)} y2={y(0.8)} stroke={C.muted} strokeDasharray="4 4" strokeWidth={1.2} />
        <XLabels labels={bars.map((b) => b.label)} xs={xs} y={T + plotH + 14} rotate max={24} />
      </svg>
    </div>
  );
}

/** Running total of a family's cost by step (share, 0–100%). */
export function RunningTotal({ values }: { values: number[] }) {
  const [ref, cw] = useWidth<HTMLDivElement>();
  const L = 40, R = 12, T = 10, B = 24, H = 140;
  const width = Math.max(cw, 260);
  const pw = width - L - R, ph = H - T - B;
  const x = (i: number) => L + (values.length === 1 ? pw / 2 : (i / (values.length - 1)) * pw);
  const y = (v: number) => T + ph - v * ph;
  return (
    <div ref={ref} className="graph-box plain">
      <svg width={width} height={H} role="img" aria-label="Running total of the family's cost by step">
        {[0, 0.5, 1].map((t) => (
          <g key={t}>
            <line x1={L} x2={width - R} y1={y(t)} y2={y(t)} stroke={C.rule} />
            <text x={L - 6} y={y(t) + 4} textAnchor="end" fontSize={10.5} fill={C.muted}>{pct(t)}</text>
          </g>
        ))}
        <polyline points={values.map((v, i) => `${x(i)},${y(v)}`).join(" ")} fill="none" stroke={C.accent} strokeWidth={2} />
        {values.map((v, i) => (
          <g key={i}>
            <circle cx={x(i)} cy={y(v)} r={3.2} fill={C.accent}>
              <title>{`step ${i + 1}: ${pct(v)}`}</title>
            </circle>
            {(values.length <= 14 || i % 2 === 0) && (
              <text x={x(i)} y={H - 7} textAnchor="middle" fontSize={10.5} fill={C.muted}>{i + 1}</text>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}

export interface Series { name: string; color: string; values: number[] }

/** Vertical grouped bars with value labels (shares by default). */
export function GroupedBars(props: { cats: string[]; series: Series[]; height?: number; fmt?: (v: number) => string; max?: number; label: string; labelMax?: number }) {
  const { cats, series, height = 280, fmt = (v: number) => pct(v), label } = props;
  const [ref, cw] = useWidth<HTMLDivElement>();
  const L = 44, R = 8, T = 16;
  const width = Math.max(cw, L + R + cats.length * series.length * 18 + cats.length * 10);
  const gw0 = (width - L - R) / cats.length;
  const rotate = cats.some((c) => Math.min(c.length, props.labelMax ?? 24) * 6.3 > gw0 - 6);
  const B = rotate ? 104 : 30;
  const top = Math.max(...series.flatMap((s) => s.values)) * 1.08;
  const max = niceAxis(props.max ?? top).max;
  const pw = width - L - R, ph = height - T - B;
  const gw = pw / cats.length;
  const bw = (gw * 0.8) / series.length;
  const y = (v: number) => T + ph - (Math.min(v, max) / max) * ph;
  return (
    <div>
      <div ref={ref} className="graph-box plain">
        <svg width={width} height={height} role="img" aria-label={label}>
          <YAxis x={L} y0={T} h={ph} max={max} fmt={fmt} width={width - R} />
          {cats.map((c, i) =>
            series.map((s, j) => {
              const x = L + gw * i + gw * 0.1 + bw * j;
              const v = s.values[i] ?? 0;
              return (
                <g key={`${c}-${s.name}`}>
                  <rect x={x} y={y(v)} width={bw * 0.92} height={T + ph - y(v)} fill={s.color}>
                    <title>{`${c} · ${s.name}: ${fmt(v)}`}</title>
                  </rect>
                  {bw > 13 && <text x={x + bw * 0.46} y={y(v) - 4} textAnchor="middle" fontSize={9.5} fill={C.ink}>{fmt(v)}</text>}
                </g>
              );
            }),
          )}
          <XLabels labels={cats} xs={cats.map((_, i) => L + gw * i + gw / 2)} y={T + ph + 14} rotate={rotate} max={props.labelMax ?? 24} />
        </svg>
      </div>
      <div className="pl-legend">
        {series.map((s) => (
          <span key={s.name}>
            <span className="sw" style={{ background: s.color, borderRadius: 1 }} aria-hidden="true" />
            {s.name}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Horizontal bars, one per row (e.g. median days to the next change). */
export function HBars(props: { rows: { label: string; value: number; note?: string }[]; color?: string; fmt?: (v: number) => string; label: string }) {
  const { rows, color = C.accent, fmt = (v) => String(v), label } = props;
  const [ref, cw] = useWidth<HTMLDivElement>();
  const L = Math.min(190, cw * 0.45), R = 50, rowH = 24;
  const width = Math.max(cw, 300);
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <div ref={ref} className="graph-box plain">
      <svg width={width} height={rows.length * rowH + 8} role="img" aria-label={label}>
        {rows.map((r, i) => {
          const w = ((width - L - R) * r.value) / max;
          return (
            <g key={r.label} transform={`translate(0, ${i * rowH + 4})`}>
              <text x={L - 8} y={14} textAnchor="end" fontSize={11} fill={C.ink}>
                <title>{r.label}</title>
                {trunc(r.label, Math.floor(L / 6.2))}
              </text>
              <rect x={L} y={3} width={w} height={rowH - 8} fill={color}>
                <title>{`${r.label}: ${fmt(r.value)}${r.note ? ` (${r.note})` : ""}`}</title>
              </rect>
              <text x={L + w + 6} y={14} fontSize={10.5} fill={C.muted}>{fmt(r.value)}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** This reason → next reason; rows add to 100%. */
export function Heatmap({ labels, counts }: { labels: string[]; counts: number[][] }) {
  const [ref, cw] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<string>("");
  const L = Math.min(178, Math.max(120, cw * 0.34)), T = 26;
  const cell = Math.max(30, Math.min(52, (cw - L - 8) / labels.length));
  const width = L + cell * labels.length + 8;
  const shares = counts.map((r) => {
    const s = r.reduce((a, b) => a + b, 0);
    return r.map((v) => (s ? v / s : 0));
  });
  const mix = (t: number) => {
    const a = [0x18, 0x1c, 0x21], b = [0x4c, 0x9b, 0xe8];
    return `rgb(${a.map((x, i) => Math.round(x + (b[i] - x) * Math.min(1, t * 1.6))).join(",")})`;
  };
  return (
    <div>
      <div ref={ref} className="graph-box plain">
        <svg width={width} height={T + cell * labels.length + 4} role="img" aria-label="Transition matrix: this change's reason by the next change's reason">
          {labels.map((l, j) => (
            <text key={l} x={L + cell * j + cell / 2} y={T - 8} textAnchor="middle" fontSize={11} fill={C.muted}>
              <title>{l}</title>
              {l.split(" ")[0]}
            </text>
          ))}
          {labels.map((l, i) => (
            <g key={l}>
              <text x={L - 8} y={T + cell * i + cell / 2 + 4} textAnchor="end" fontSize={11} fill={C.ink}>
                {trunc(l, Math.floor(L / 6.4))}
              </text>
              {shares[i].map((v, j) => (
                <g key={j} onMouseEnter={() => setHover(`${l} → ${labels[j]}: ${pct(v)} (${counts[i][j]})`)} onClick={() => setHover(`${l} → ${labels[j]}: ${pct(v)} (${counts[i][j]})`)}>
                  <rect x={L + cell * j} y={T + cell * i} width={cell - 2} height={cell - 2} fill={mix(v)} />
                  <text x={L + cell * j + cell / 2 - 1} y={T + cell * i + cell / 2 + 3} textAnchor="middle" fontSize={10} fill={v > 0.35 ? C.bg : C.ink}>
                    {counts[i][j] ? pct(v) : ""}
                  </text>
                </g>
              ))}
            </g>
          ))}
        </svg>
      </div>
      <div className="pl-legend">{hover || "Columns = the next change's category (by code number). Tap a cell for detail."}</div>
    </div>
  );
}
