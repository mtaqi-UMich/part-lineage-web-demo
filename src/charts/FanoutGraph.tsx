import type { Db } from "../data/db";
import type { BranchEdge } from "../data/types";
import { C } from "../lib/theme";
import { useWidth } from "./useWidth";

/** Parent on the left, every branch stacked on the right (as recorded; flags only colour and dash). */
export function FanoutGraph(props: { db: Db; parent: string; edges: BranchEdge[]; hide: boolean }) {
  const { db, parent, edges, hide } = props;
  const [ref, w] = useWidth<HTMLDivElement>();
  const rowH = 54;
  const h = Math.max(140, edges.length * rowH + 30);
  const px = 16, py = h / 2;
  const cx = Math.max(150, Math.min(300, w * 0.38));
  const width = Math.max(w, cx + 250);
  const color = (e: BranchEdge) => (e.label === "real" ? C.cur : e.label === "uncertain" ? C.orig : C.mid);
  const pdesc = db.scrub(db.byPn.get(parent)?.desc, hide);
  return (
    <div ref={ref} className="graph-box">
      <svg width={width} height={h} role="img" aria-label={`${db.short(parent, hide)} branches into ${edges.length} parts`}>
        {edges.map((e, i) => {
          const y = 20 + i * rowH + 8;
          const weak = e.label === "artifact";
          return (
            <path key={e.to} d={`M${px + 9},${py} C${(px + cx) / 2},${py} ${(px + cx) / 2},${y} ${cx - 10},${y}`} fill="none"
              stroke={weak ? "#4a525b" : "#7d8893"} strokeWidth={weak ? 1 : 1.6} strokeDasharray={weak ? "4 4" : undefined}>
              <title>{`${e.date} · score ${e.score.toFixed(2)} (${e.label === "artifact" ? "possible recording error" : e.label})`}</title>
            </path>
          );
        })}
        <circle cx={px + 4} cy={py} r={9} fill={C.accent} stroke="#fff" strokeWidth={2.5} />
        <text x={px - 4} y={py - 16} className="mono" fontSize={12.5} fontWeight={700} fill={C.ink}>{db.short(parent, hide)}</text>
        <text x={px - 4} y={py + 26} fontSize={11} fill={C.muted}>{pdesc.slice(0, 26)}</text>
        {edges.map((e, i) => {
          const y = 20 + i * rowH + 8;
          const d = db.scrub(db.byPn.get(e.to)?.desc, hide);
          return (
            <g key={e.to}>
              <circle cx={cx} cy={y} r={7} fill={color(e)} />
              <text x={cx + 14} y={y - 2} className="mono" fontSize={12} fontWeight={700} fill={C.ink}>
                {db.short(e.to, hide)}
                {e.onward ? <tspan fill={C.muted} fontWeight={400}>{`  +${e.onward} later`}</tspan> : null}
              </text>
              <text x={cx + 14} y={y + 13} fontSize={11} fill={C.muted}>{d.slice(0, 34)}</text>
              <title>{`${db.name(e.to, hide)}\n${d}\n${e.date} · ${e.ecr}`}</title>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
