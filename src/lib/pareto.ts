import type { ParetoRow } from "../data/types";

export const DIM_NAMES: Record<string, string> = {
  assembly: "Area: assembly",
  vpps_area: "Area: VPPS area",
  supplier: "Supplier",
  driver: "Change driver",
  reason_code: "GM reason code (legacy)",
  new_category: "New reason: category (v1.0)",
  new_subreason: "New reason: sub-reason (v1.0)",
};

export const SUBSET_NAMES: Record<string, string> = {
  "": "all families with a change",
  "3+ changes": "families with 3+ changes",
  "5+ changes": "families with 5+ changes",
  "with a RUSHED change": "families with a RUSHED change",
};

export interface ParetoSel {
  dim: string;
  unit: "ECR" | "Family";
  metric: "Cost share" | "Count share";
  scope: "ITIS" | "Lineage";
  subset: string;
  bars: number;
}

export interface ParetoBar {
  label: string;
  category: string;
  count: number;
  cost: number;
  value: number;
  cum: number;
  count_share: number;
  cost_share: number;
  others?: number;
}

export interface ParetoView {
  rows: ParetoBar[]; // every category, sorted, with the cumulative share
  shown: ParetoBar[]; // the first `bars`, plus "all others (n)"
  k: number; // categories that make up 80%
  n: number;
  total: number;
  lead: ParetoBar | null;
  col: "cost_share" | "count_share";
}

/** Same rules as the real app: sort by the metric, cumulative share of the metric's sum, k = categories to 80%. */
export function paretoView(all: ParetoRow[], sel: ParetoSel): ParetoView {
  const col = sel.metric === "Cost share" ? "cost_share" : "count_share";
  const t = all.filter((r) =>
    r.dim === sel.dim &&
    (sel.unit === "ECR"
      ? r.unit === "ecr" && r.scope === (sel.scope === "ITIS" ? "itis" : "lineage")
      : r.unit === "family" && r.subset === sel.subset),
  );
  t.sort((a, b) => b[col] - a[col] || a.label.localeCompare(b.label));
  const total = t.reduce((s, r) => s + r[col], 0) || 1;
  let run = 0;
  const rows: ParetoBar[] = t.map((r) => {
    run += r[col];
    return { label: r.label, category: r.category, count: r.count, cost: r.cost, value: r[col], cum: run / total,
      count_share: r.count_share, cost_share: r.cost_share };
  });
  const k = rows.length ? rows.filter((r) => r.cum < 0.8 - 1e-12).length + 1 : 0;
  const shown = rows.slice(0, sel.bars);
  if (rows.length > sel.bars) {
    const rest = rows.slice(sel.bars);
    shown.push({
      label: `all others (${rest.length})`,
      category: "",
      count: rest.reduce((s, r) => s + r.count, 0),
      cost: rest.reduce((s, r) => s + r.cost, 0),
      value: rest.reduce((s, r) => s + r.value, 0),
      cum: 1,
      count_share: rest.reduce((s, r) => s + r.count_share, 0),
      cost_share: rest.reduce((s, r) => s + r.cost_share, 0),
      others: rest.length,
    });
  }
  const lead = rows.find((r) => !/^(\(no |\(blank|no clear|0 )/.test(r.label)) ?? null;
  return { rows, shown, k, n: rows.length, total, lead, col };
}

export function paretoCsv(v: ParetoView): string {
  const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const lines = ["label,category,count,cost,count_share,cost_share"];
  for (const r of v.rows)
    lines.push([esc(r.label), esc(r.category), r.count, r.cost.toFixed(2), r.count_share.toFixed(5), r.cost_share.toFixed(5)].join(","));
  return lines.join("\n") + "\n";
}
