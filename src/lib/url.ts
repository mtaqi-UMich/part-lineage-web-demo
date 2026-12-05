import { useCallback, useEffect, useRef, useState } from "react";

// Every view is a URL: links from the QR code and the back button both work.
export type TabId = "search" | "families" | "branches" | "paretos" | "quality";
export const TABS: { id: TabId; label: string }[] = [
  { id: "search", label: "Part search" },
  { id: "families", label: "Families" },
  { id: "branches", label: "Branches" },
  { id: "paretos", label: "Paretos" },
  { id: "quality", label: "Data quality" },
];

export interface UrlState {
  tab: TabId;
  q: string;
  present: boolean;
  branches: boolean;
  minchg: number;
  brlabel: string;
  brmin: number;
  br: string;
  dim: string;
  unit: "ECR" | "Family";
  metric: "Cost share" | "Count share";
  scope: "ITIS" | "Lineage";
  subset: string;
  bars: number;
}

export const DEFAULTS: UrlState = {
  tab: "search", q: "", present: false, branches: false, minchg: 2, brlabel: "All", brmin: 2, br: "",
  dim: "assembly", unit: "ECR", metric: "Cost share", scope: "ITIS", subset: "", bars: 12,
};

const clamp = (v: number, lo: number, hi: number, d: number) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);

export function parse(search: string): UrlState {
  const p = new URLSearchParams(search);
  const g = (k: string) => p.get(k);
  const tabs = TABS.map((t) => t.id) as string[];
  let tab = (g("tab") ?? "") as TabId;
  if (!tabs.includes(tab)) tab = !g("q") && (g("dim") || g("unit")) ? "paretos" : "search";
  const unit = (g("unit") ?? "").toLowerCase() === "family" ? "Family" : "ECR";
  const metric = (g("metric") ?? "").toLowerCase().startsWith("count") ? "Count share" : "Cost share";
  const scope = (g("scope") ?? "").toLowerCase() === "lineage" ? "Lineage" : "ITIS";
  return {
    tab,
    q: g("q") ?? "",
    present: g("present") === "1",
    branches: g("branches") === "1",
    minchg: clamp(Number(g("minchg") ?? 2), 1, 10, 2),
    brlabel: g("brlabel") ?? "All",
    brmin: clamp(Number(g("brmin") ?? 2), 2, 99, 2),
    br: g("br") ?? "",
    dim: g("dim") ?? DEFAULTS.dim,
    unit,
    metric,
    scope,
    subset: g("subset") ?? "",
    bars: clamp(Number(g("bars") ?? 12), 5, 30, 12),
  };
}

export function serialize(s: UrlState): string {
  const p = new URLSearchParams();
  if (s.tab !== "search") p.set("tab", s.tab);
  if (s.q) p.set("q", s.q);
  if (s.present) p.set("present", "1");
  if (s.branches) p.set("branches", "1");
  (Object.keys(DEFAULTS) as (keyof UrlState)[]).forEach((k) => {
    if (["tab", "q", "present", "branches"].includes(k)) return;
    if (s[k] !== DEFAULTS[k]) p.set(k, String(s[k]));
  });
  const out = p.toString();
  return out ? `?${out}` : location.pathname;
}

/** UI state lives in the URL. `push` adds a history entry (navigation); otherwise the entry is replaced. */
export function useUrlState(): [UrlState, (patch: Partial<UrlState>, push?: boolean) => void] {
  const [state, setState] = useState<UrlState>(() => parse(location.search));
  const ref = useRef(state);
  useEffect(() => {
    const on = () => {
      ref.current = parse(location.search);
      setState(ref.current);
    };
    window.addEventListener("popstate", on);
    return () => window.removeEventListener("popstate", on);
  }, []);
  const update = useCallback((patch: Partial<UrlState>, push = false) => {
    const next = { ...ref.current, ...patch };
    ref.current = next;
    const url = serialize(next);
    if (url !== location.search || !push) {
      if (push) history.pushState(null, "", url);
      else history.replaceState(null, "", url);
    }
    setState(next);
  }, []);
  return [state, update];
}
