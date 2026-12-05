// Shapes of the JSON written by scripts/make_data.py (synthetic data only).

export type Role = "orig" | "cur" | "mid" | "single";

export interface Part {
  pn: string;
  label: string;
  desc: string;
  area: string | null;
  asm: string | null;
  fam: string | null;
  gen: number;
  role: Role;
  first: string | null;
}

export interface Link {
  from: string;
  to: string;
  date: string;
  ecrs: string[];
  official: boolean;
  revert: boolean;
  trust: number;
  sources: string;
}

export interface FamilyRow {
  family_id: string;
  depth: number;
  size: number;
  n_changes: number;
  current: string;
  description: string;
  first_seen: string;
  last_seen: string;
}

export interface Episode {
  driver: string;
  n: number;
  start: string;
  end: string;
  cost: number;
  cost_share: number;
}

export interface Story {
  text: string;
  facts: {
    n_changes: number;
    span_years: number;
    repeat_change: boolean;
    cr_then_fix: boolean;
    n_date_inversions: number;
    branches_present: boolean;
    n_reverts: number;
    n_quick: number;
    n_rushed: number;
  };
  episodes: Episode[];
  steps: { step: number; cost: number; driver: string; date: string }[];
}

export interface BranchParent {
  part: string;
  n_branches: number;
  n_real: number;
  n_artifact: number;
  n_uncertain: number;
  mean_score: number;
  confidence: number;
  label: "mostly_real" | "mixed" | "mostly_artifact";
  first: string;
  last: string;
  programs: number;
}

export interface BranchEdge {
  parent: string;
  to: string;
  date: string;
  ecr: string;
  score: number;
  label: "real" | "artifact" | "uncertain";
  text_sim: number;
  vpps: number;
  timing_days: number;
  sibling: number;
  why: string;
  onward: number;
}

export interface Meta {
  seed: number;
  note: string;
  counts: { parts: number; links: number; families: number; ecrs: number; sources: number };
  sources: string[];
  showcase: { part: string; label: string; family: string };
  codebook: { categories: Record<string, string>; codes: Record<string, string> };
  quick_days: number;
  thresholds: { real: number; error: number };
}

export interface Core {
  meta: Meta;
  parts: Part[];
  links: Link[];
  families: FamilyRow[];
  stories: Record<string, Story>;
  branch_parents: BranchParent[];
  branch_edges: BranchEdge[];
}

export interface Ecr {
  wo: string;
  part: string;
  new: string | null;
  created: string | null;
  state: string;
  event: string | null;
  title: string;
  reason_code: string | null;
  rfc: string;
  dfc: string;
  drivers: string[];
  program: string;
  model_year: string | null;
  supplier: string;
  cost_usd: number;
  currency: string;
  cost_local: number;
  cost_type: string | null;
  is_overall: number;
  cost_comment: string | null;
  rework: number;
  codes: { c: string; p: number }[];
  primary: string;
  rushed: boolean;
  rushed_src: string | null;
  evidence: string;
  other: string | null;
  scope: "line" | "event" | "itis";
}

export interface ParetoRow {
  dim: string;
  unit: "ecr" | "family";
  scope: "" | "itis" | "lineage";
  subset: string;
  label: string;
  category: string;
  count: number;
  cost: number;
  count_share: number;
  cost_share: number;
}

export interface WatchRow {
  family_id: string;
  current_part: string;
  area: string;
  n_changes: number;
  flagged_links: number;
  span_years: number;
  main_reason: string;
  fix_changes: number;
  quick_fixes: number;
  rushed_changes: number;
  share_of_lineage_cost: number;
  cumulative_share: number;
}

export interface Analytics {
  pareto: ParetoRow[];
  coverage: { n_ecrs: number; legacy_other_or_blank: number; new_no_code: number };
  rushed_followup: { rushed: number; n_rushed: number; not_rushed: number; n_not_rushed: number };
  repeat: { category: string; n: number; same_next: number; chance: number }[];
  line_length: { bucket: string; lines: number; line_share: number; cost_share: number }[];
  watchlist: WatchRow[];
  transition: { labels: string[]; counts: number[][] };
  other_unpacked: { category: string; ecrs: number; share: number; cost_share: number }[];
  cost_per_ecr_vs_line: { category: string; per_ecr: number; per_line: number }[];
  days_to_next: { category: string; median_days: number; n: number }[];
  quick_by_area: { area: string; fixes: number; quick_fixes: number; quick_share: number }[];
}

export interface QaData {
  checks: { check_name: string; value: number; status: string }[];
  quarantine: { ecr: string; part: string; new_part: string | null; created: string | null; state: string; reason: string }[];
}

export interface Table {
  cols: string[];
  rows: unknown[][];
}
