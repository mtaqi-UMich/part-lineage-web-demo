import { useEffect, useMemo, useRef, useState } from "react";
import type { Db, Lineage } from "../data/db";
import type { Link } from "../data/types";
import { C } from "../lib/theme";

const COL_W = 148, BOX_W = 118, BOX_H = 40, LANE_H = 62, PAD = 14;

interface Pos { x: number; y: number }

/** Left-to-right chain, as recorded. Lanes: the longest continuation keeps the row; other children open a new row. */
export function layoutChain(db: Db, nodes: string[], steps: Link[]) {
  const set = new Set(nodes);
  const kids = new Map<string, Link[]>();
  const hasParent = new Set<string>();
  for (const l of steps) {
    if (l.revert || !set.has(l.from) || !set.has(l.to)) continue;
    (kids.get(l.from) ?? kids.set(l.from, []).get(l.from)!).push(l);
    hasParent.add(l.to);
  }
  const size = new Map<string, number>();
  const subtree = (n: string, seen = new Set<string>()): number => {
    if (size.has(n)) return size.get(n)!;
    seen.add(n);
    let s = 1;
    for (const l of kids.get(n) ?? []) if (!seen.has(l.to)) s += subtree(l.to, seen);
    size.set(n, s);
    return s;
  };
  const gen = (n: string) => db.byPn.get(n)?.gen ?? 1;
  const lane = new Map<string, number>();
  let next = 0;
  const place = (n: string, ln: number) => {
    if (lane.has(n)) return;
    lane.set(n, ln);
    const ch = [...(kids.get(n) ?? [])].sort((a, b) => subtree(b.to) - subtree(a.to) || a.date.localeCompare(b.date));
    ch.forEach((l, i) => place(l.to, i === 0 && !lane.has(l.to) ? ln : lane.has(l.to) ? 0 : next++));
  };
  const roots = nodes.filter((n) => !hasParent.has(n)).sort((a, b) => gen(a) - gen(b) || subtree(b) - subtree(a));
  for (const r of roots) if (!lane.has(r)) place(r, next++);
  for (const n of nodes) if (!lane.has(n)) lane.set(n, next++);
  const minGen = Math.min(...nodes.map(gen));
  const maxGen = Math.max(...nodes.map(gen));
  const pos = new Map<string, Pos>();
  for (const n of nodes) pos.set(n, { x: PAD + (gen(n) - minGen) * COL_W, y: PAD + lane.get(n)! * LANE_H });
  const anyRevert = steps.some((l) => l.revert);
  return {
    pos,
    width: PAD * 2 + (maxGen - minGen) * COL_W + BOX_W,
    height: PAD * 2 + (next - 1) * LANE_H + BOX_H + (anyRevert ? 30 : 0),
  };
}

export function ChainGraph(props: { db: Db; lin: Lineage; hide: boolean; onOpen: (pn: string) => void }) {
  const { db, lin, hide } = props;
  const [picked, setPicked] = useState<string | null>(null);
  const { pos, width, height } = useMemo(() => layoutChain(db, lin.nodes, lin.steps), [db, lin]);
  const fill = (pn: string) => {
    if (pn === lin.part) return C.accent;
    const r = db.byPn.get(pn)?.role;
    return r === "cur" ? C.cur : r === "orig" ? C.orig : C.mid;
  };
  const p = picked ? db.byPn.get(picked) : null;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {   // open with the searched part in view
    const el = box.current, me = pos.get(lin.part);
    if (el && me) el.scrollLeft = Math.max(0, me.x + BOX_W / 2 - el.clientWidth / 2);
  }, [pos, lin.part]);

  return (
    <div>
      <div ref={box} className="graph-box" role="group" aria-label="Chain diagram, scrolls sideways">
        <svg width={width} height={height} role="img" aria-label={`Chain of ${lin.nodes.length} parts and ${lin.steps.length} changes`}>
          <defs>
            {[["grey", C.edge], ["alert", C.alert], ["dim", "#4a525b"]].map(([id, col]) => (
              <marker key={id} id={`arr-${id}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M0,0 L10,5 L0,10 z" fill={col} />
              </marker>
            ))}
          </defs>
          {lin.steps.map((l, i) => {
            const a = pos.get(l.from), b = pos.get(l.to);
            if (!a || !b) return null;
            const flagged = db.isFlagged(l);
            const title = `${l.date} · ${l.sources}${l.revert ? " · revert" : ""}${flagged ? " · flagged: possible recording error" : ""}`;
            if (l.revert) {
              const sx = a.x + BOX_W / 2, sy = a.y + BOX_H, tx = b.x + BOX_W / 2, ty = b.y + BOX_H;
              const low = Math.max(sy, ty) + 26;
              return (
                <path key={i} d={`M${sx},${sy} C${sx},${low} ${tx},${low} ${tx},${ty + 2}`} fill="none" stroke={C.alert}
                  strokeWidth={1.8} strokeDasharray="5 4" markerEnd="url(#arr-alert)">
                  <title>{title}</title>
                </path>
              );
            }
            const x1 = a.x + BOX_W, y1 = a.y + BOX_H / 2, x2 = b.x - 2, y2 = b.y + BOX_H / 2;
            const xm = (x1 + x2) / 2;
            const d = y1 === y2 ? `M${x1},${y1} L${x2},${y2}` : `M${x1},${y1} C${xm},${y1} ${xm},${y2} ${x2},${y2}`;
            return (
              <path key={i} d={d} fill="none" stroke={flagged ? "#4a525b" : C.edge} strokeWidth={l.trust === 1 ? 2.8 : 1.3}
                strokeDasharray={flagged ? "4 4" : undefined} markerEnd={`url(#arr-${flagged ? "dim" : "grey"})`}>
                <title>{title}</title>
              </path>
            );
          })}
          {lin.nodes.map((n) => {
            const q = pos.get(n)!;
            const me = n === lin.part;
            const f = fill(n);
            const dark = f !== C.mid;
            const part = db.byPn.get(n)!;
            return (
              <g key={n} transform={`translate(${q.x},${q.y})`} className="node" tabIndex={0} role="button"
                aria-label={`${db.short(n, hide)} v${part.gen}${me ? ", searched part" : ""}`}
                onClick={() => setPicked(n === picked ? null : n)}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setPicked(n === picked ? null : n))}>
                <title>{`${db.name(n, hide)}\n${db.scrub(part.desc, hide)}\nFirst seen ${part.first ?? "—"}`}</title>
                <rect width={BOX_W} height={BOX_H} rx={2} fill={f} stroke={me ? "#ffffff" : picked === n ? C.ink : f} strokeWidth={me ? 2.5 : 1.5} />
                <text x={BOX_W / 2} y={17} textAnchor="middle" className="mono" fontWeight={700} fontSize={12.5} fill={dark ? C.bg : C.ink}>
                  {db.short(n, hide)}
                </text>
                <text x={BOX_W / 2} y={32} textAnchor="middle" className="mono" fontSize={11} fill={dark ? "#1d2228" : "#cfd5db"}>
                  v{part.gen}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      {p && (
        <div className="node-info">
          <span className="mono">{db.name(p.pn, hide)}</span> · {db.scrub(p.desc, hide)} · v{p.gen} · first seen {p.first ?? "—"}
          {p.pn !== lin.part && (
            <button type="button" className="link-btn" onClick={() => props.onOpen(p.pn)}>
              Open this part
            </button>
          )}
        </div>
      )}
    </div>
  );
}
