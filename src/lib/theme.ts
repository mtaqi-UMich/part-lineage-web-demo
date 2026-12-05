// The real app's palette (gm-part-lineage/app.py + .streamlit/config.toml).
export const C = {
  bg: "#111418",
  panel: "#181c21",
  ink: "#e3e6ea",
  muted: "#8b96a1",
  rule: "#2c333b",
  accent: "#4c9be8",
  alert: "#e0664a",
  orig: "#d4a72c",
  cur: "#4fae7b",
  mid: "#59636e",
  edge: "#6b7580",
  costBar: "#DA822B",
  countBar: "#4c78c8",
};

export const DRIVER_COLORS: Record<string, string> = {
  cost_reduction: "#d4a72c", supplier_resiliency: "#4c9be8", launch_build: "#8b96a1", batch_release: "#6b7580",
  initial_release: "#a3acb5", design_update: "#7aa6c2", quality_issue: "#e0664a", spec_change: "#c05fd0",
  regulatory_safety: "#e8a04c", program_content: "#4fae7b", service: "#5fb8b0", manufacturing: "#9b8bd6",
  unknown: "#3a424b",
};

export const driverName = (d: string) => d.replace(/_/g, " ");
