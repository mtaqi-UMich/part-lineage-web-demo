import { useEffect, useMemo, useState } from "react";
import type { Db } from "../data/db";
import type { Analytics, ParetoRow, Table } from "../data/types";
import { expand } from "../data/db";
import { GroupedBars, HBars, Heatmap, ParetoChart } from "../charts/charts";
import { DataTable } from "../components/DataTable";
import { Caption, Expander, Metric, Section, Segmented, Select, Slider } from "../components/ui";
import { pct, pts } from "../lib/format";
import { DIM_NAMES, SUBSET_NAMES, paretoCsv, paretoView } from "../lib/pareto";
import { C } from "../lib/theme";
import type { UrlState } from "../lib/url";

let cache: Promise<Analytics> | null = null;
export function loadAnalytics(): Promise<Analytics> {
  cache ??= fetch("/data/analytics.json")
    .then((r) => r.json())
    .then((a) => ({ ...a, pareto: expand<ParetoRow>(a.pareto as Table) }) as Analytics);
  return cache;
}

type Nav = (p: Partial<UrlState>, push?: boolean) => void;

export function Paretos({ db, st, nav }: { db: Db; st: UrlState; nav: Nav }) {
  const [a, setA] = useState<Analytics | null>(null);
  useEffect(() => {
    loadAnalytics().then(setA);
  }, []);
  if (!a) return <p className="muted">Loading Paretos…</p>;
  return (
    <div>
      <ParetoBlock a={a} st={st} nav={nav} />
      <ReasonCodes db={db} a={a} st={st} nav={nav} />
    </div>
  );
}

function ParetoBlock({ a, st, nav }: { a: Analytics; st: UrlState; nav: Nav }) {
  const dims = Object.keys(DIM_NAMES);
  const dim = dims.includes(st.dim) ? st.dim : "assembly";
  const subsets = Object.keys(SUBSET_NAMES);
  const subset = subsets.includes(st.subset) ? st.subset : "";
  const v = useMemo(
    () => paretoView(a.pareto, { dim, unit: st.unit, metric: st.metric, scope: st.scope, subset, bars: st.bars }),
    [a, dim, st.unit, st.metric, st.scope, subset, st.bars],
  );
  const word = st.metric === "Cost share" ? "cost" : "count";
  const download = () => {
    const blob = new Blob([paretoCsv(v)], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const el = document.createElement("a");
    el.href = url;
    el.download = `pareto_${dim}_${st.unit.toLowerCase()}.csv`;
    el.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <section aria-label="Pareto">
      <div className="controls">
        <Select label="Dimension" value={dim} options={dims} format={(d) => DIM_NAMES[d]} onChange={(d) => nav({ dim: d })} />
        <Segmented label="Unit" value={st.unit} options={["ECR", "Family"]} onChange={(u) => nav({ unit: u })} />
        <Segmented label="Metric" value={st.metric} options={["Cost share", "Count share"]} onChange={(m) => nav({ metric: m })} />
        {st.unit === "ECR" ? (
          <Segmented label="Scope" value={st.scope} options={["ITIS", "Lineage"]} onChange={(s) => nav({ scope: s })} />
        ) : (
          <Select label="Families" value={subset} options={subsets} format={(s) => SUBSET_NAMES[s]} onChange={(s) => nav({ subset: s })} />
        )}
      </div>
      <div style={{ maxWidth: 360 }}>
        <Slider label="Bars" min={5} max={30} value={st.bars} onChange={(b) => nav({ bars: b })} />
      </div>
      <p className="pareto-head" data-testid="pareto-head">
        <b>
          {v.k} of {v.n} categories make up 80% of the {word}
          {v.lead ? `; ${v.lead.label} leads with ${pct(v.lead.value / v.total)}` : ""}
        </b>
      </p>
      <Caption>
        {st.unit === "ECR"
          ? st.scope === "ITIS"
            ? "Scope ITIS: every ECR, in every state."
            : "Scope Lineage: only ECRs that changed a part number on a part line."
          : "Family: each family is counted once, in the category with the most cost among its ECRs; cost = the family total."}{" "}
        Masked $: read the shares, not the dollar values.
      </Caption>
      <ParetoChart bars={v.shown} col={v.col} />
      {dim === "driver" && st.unit === "ECR" && (
        <Caption>
          Multi-label: an ECR counts in every driver it has (count shares add up to more than 100%); its cost is split
          equally across them.
        </Caption>
      )}
      <div className="btn-row">
        <button type="button" className="btn" onClick={download}>
          Download CSV
        </button>
      </div>
    </section>
  );
}

function ReasonCodes({ db, a, st, nav }: { db: Db; a: Analytics; st: UrlState; nav: Nav }) {
  const hide = st.present;
  const [more, setMore] = useState(false);
  const cov = a.coverage, rr = a.rushed_followup;
  const many = a.line_length.filter((r) => r.bucket === "3-4 changes" || r.bucket === "5+ changes");
  const manyLines = many.reduce((s, r) => s + r.line_share, 0), manyCost = many.reduce((s, r) => s + r.cost_share, 0);
  const watchCost = a.watchlist.reduce((s, r) => s + r.share_of_lineage_cost, 0);
  const short = (c: string) => c.replace(/^(\d) /, "$1 ");
  return (
    <section aria-label="New reason codes along part lines">
      <Section>New reason codes along part lines (codebook v1.0, provisional)</Section>
      <div className="metrics">
        <Metric
          label="Part-line ECRs with no clear reason: GM code → new codes"
          value={`${pct(cov.legacy_other_or_blank)} → ${pct(cov.new_no_code)}`}
          delta={pts(cov.new_no_code, cov.legacy_other_or_blank)}
          good={cov.new_no_code <= cov.legacy_other_or_blank}
        />
        <Metric
          label="Next change is a fix, after a RUSHED change"
          value={pct(rr.rushed)}
          delta={`${pts(rr.rushed, rr.not_rushed)} vs normal (${pct(rr.not_rushed)})`}
          good={rr.rushed <= rr.not_rushed}
        />
        <Metric label="Part lines with 3+ changes: share of lines → share of cost" value={`${pct(manyLines)} → ${pct(manyCost)}`} />
      </div>

      <div className="two-col">
        <div>
          <h3 className="chart-title">Part lines keep changing for the same reason</h3>
          <Caption>How often the next change on the same line has the same category, against chance.</Caption>
          <GroupedBars
            label="Repeat reasons by category"
            cats={a.repeat.map((r) => short(r.category))}
            series={[
              { name: "next change, same category", color: C.accent, values: a.repeat.map((r) => r.same_next) },
              { name: "chance", color: C.mid, values: a.repeat.map((r) => r.chance) },
            ]}
            labelMax={22}
          />
        </div>
        <div>
          <h3 className="chart-title">Rushed changes get re-done</h3>
          <Caption>Share of next changes that are a fix (Build & Fit, Quality, Requirements).</Caption>
          <GroupedBars
            label="Fix share of the next change, after a RUSHED change and after a normal one"
            cats={[`after RUSHED (n=${rr.n_rushed})`, `after normal (n=${rr.n_not_rushed})`]}
            series={[{ name: "next change is a fix", color: C.alert, values: [rr.rushed, rr.not_rushed] }]}
            max={0.6}
            height={240}
          />
        </div>
      </div>

      <Section>Where to act</Section>
      <div className="two-col wide-right">
        <div>
          <h3 className="chart-title">Long part lines carry the cost</h3>
          <GroupedBars
            label="Share of part lines and share of cost by line length"
            cats={a.line_length.map((r) => r.bucket)}
            series={[
              { name: "share of lines", color: C.mid, values: a.line_length.map((r) => r.line_share) },
              { name: "share of cost", color: C.costBar, values: a.line_length.map((r) => r.cost_share) },
            ]}
            height={260}
          />
        </div>
        <div>
          <p>
            <b>
              Watch list: {a.watchlist.length} part lines with 3+ changes ({pct(watchCost)} of part-line cost)
            </b>
          </p>
          <Caption>
            Costliest first, part lines exactly as recorded. Tap a row to open the line in Part search.
            quick_fixes = fixes within {db.meta.quick_days} days of the previous change. flagged_links = links that look
            like recording errors (Branches tab).
          </Caption>
          <DataTable
            label="Watch list"
            rows={a.watchlist}
            rowKey={(r) => r.family_id}
            maxHeight={340}
            onRowClick={(r) => nav({ tab: "search", q: db.label(r.current_part) }, true)}
            cols={[
              { key: "current_part", label: "current_part", mono: true, value: (r) => db.name(r.current_part, hide) },
              { key: "area", label: "area" },
              { key: "n_changes", label: "n_changes", align: "right", mono: true },
              { key: "flagged_links", label: "flagged_links", align: "right", mono: true },
              { key: "span_years", label: "span_years", align: "right", mono: true, value: (r) => r.span_years, render: (r) => r.span_years.toFixed(1) },
              { key: "main_reason", label: "main_reason" },
              { key: "fix_changes", label: "fix_changes", align: "right", mono: true },
              { key: "quick_fixes", label: "quick_fixes", align: "right", mono: true },
              { key: "rushed_changes", label: "rushed_changes", align: "right", mono: true },
              { key: "share_of_lineage_cost", label: "share_of_lineage_cost", align: "right", mono: true, value: (r) => r.share_of_lineage_cost, render: (r) => pct(r.share_of_lineage_cost, 1) },
              { key: "cumulative_share", label: "cumulative_share", align: "right", mono: true, value: (r) => r.cumulative_share, render: (r) => pct(r.cumulative_share, 1) },
            ]}
          />
        </div>
      </div>

      <Expander
        open={more}
        onToggle={setMore}
        title="More detail: what follows what, per-ECR vs per-line cost, time to next change, quick fixes by area"
      >
        <p>
          <b>What follows what</b> (row = this change's reason, column = the next change's; rows add to 100%)
        </p>
        <Heatmap labels={a.transition.labels} counts={a.transition.counts} />
        <p style={{ marginTop: "1.2rem" }}>
          <b>What "Reqmts Not Met - Other" really holds</b> (part-line ECRs)
        </p>
        <DataTable
          label="What the legacy Other code holds"
          rows={a.other_unpacked}
          rowKey={(r) => r.category}
          maxHeight={320}
          cols={[
            { key: "category", label: "category" },
            { key: "ecrs", label: "ecrs", align: "right", mono: true },
            { key: "share", label: "share", align: "right", mono: true, value: (r) => r.share, render: (r) => pct(r.share, 1) },
            { key: "cost_share", label: "cost_share", align: "right", mono: true, value: (r) => r.cost_share, render: (r) => pct(r.cost_share, 1) },
          ]}
        />
        <div className="two-col" style={{ marginTop: "1.2rem" }}>
          <div>
            <h3 className="chart-title">Cost by new category: per ECR vs per part line</h3>
            <GroupedBars
              label="Cost share by new category per ECR and per part line"
              cats={a.cost_per_ecr_vs_line.map((r) => short(r.category))}
              series={[
                { name: "per ECR", color: C.countBar, values: a.cost_per_ecr_vs_line.map((r) => r.per_ecr) },
                { name: "per part line", color: C.costBar, values: a.cost_per_ecr_vs_line.map((r) => r.per_line) },
              ]}
              labelMax={22}
            />
          </div>
          <div>
            <h3 className="chart-title">Median days to the next change, by reason</h3>
            <HBars
              label="Median days to the next change by reason"
              rows={a.days_to_next.map((r) => ({ label: r.category, value: r.median_days, note: `n=${r.n}` }))}
              fmt={(v) => `${v} d`}
            />
            <h3 className="chart-title" style={{ marginTop: "1.2rem" }}>Quick fixes by area</h3>
            <GroupedBars
              label="Fixes and quick fixes by area"
              cats={a.quick_by_area.map((r) => r.area.replace(/^Area (\d+) \((.*)\)$/, "$1 $2"))}
              series={[
                { name: "fixes", color: C.mid, values: a.quick_by_area.map((r) => r.fixes) },
                { name: `quick fixes (≤ ${db.meta.quick_days} days)`, color: C.alert, values: a.quick_by_area.map((r) => r.quick_fixes) },
              ]}
              fmt={(v) => String(Math.round(v))}
              max={Math.max(...a.quick_by_area.map((r) => r.fixes)) * 1.15}
              height={250}
            />
          </div>
        </div>
      </Expander>
      <Caption>
        The codes in this demo are made up. "Next change" = the change that replaced this change's new part (part lines as
        recorded). These are associations, not causes: for example, rushed changes cluster around launch, when fixes are
        common anyway.
      </Caption>
    </section>
  );
}
