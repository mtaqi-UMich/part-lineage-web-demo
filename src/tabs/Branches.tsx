import { useMemo } from "react";
import type { Db } from "../data/db";
import type { BranchEdge } from "../data/types";
import { FanoutGraph } from "../charts/FanoutGraph";
import { DataTable } from "../components/DataTable";
import { Caption, Legend, Section, Segmented, Slider, Swatch } from "../components/ui";
import { C } from "../lib/theme";
import type { UrlState } from "../lib/url";

const LABEL_TXT = { mostly_real: "mostly real", mixed: "mixed", mostly_artifact: "mostly possible recording errors" } as const;
const FILTERS = ["All", "Mostly real", "Mixed", "Mostly possible errors"] as const;
const FILTER_KEY: Record<string, string> = { "Mostly real": "mostly_real", Mixed: "mixed", "Mostly possible errors": "mostly_artifact" };
const EDGE_TXT = { real: "looks real", artifact: "possible recording error", uncertain: "uncertain" } as const;

export function Branches({ db, st, nav }: { db: Db; st: UrlState; nav: (p: Partial<UrlState>, push?: boolean) => void }) {
  const hide = st.present;
  const top = Math.max(...db.branchParents.map((b) => b.n_branches));
  const filter = (FILTERS as readonly string[]).includes(st.brlabel) ? (st.brlabel as (typeof FILTERS)[number]) : "All";
  const rows = useMemo(
    () => db.branchParents
      .filter((b) => b.n_branches >= st.brmin && (filter === "All" || b.label === FILTER_KEY[filter]))
      .sort((a, b) => b.n_branches - a.n_branches || a.mean_score - b.mean_score),
    [db, st.brmin, filter],
  );
  const selPn = rows.find((r) => db.label(r.part) === st.br)?.part ?? rows[0]?.part;
  const sel = rows.find((r) => r.part === selPn);
  const edges = useMemo(
    () => db.branchEdges.filter((e) => e.parent === selPn).sort((a, b) => a.date.localeCompare(b.date)),
    [db, selPn],
  );
  const part = selPn ? db.byPn.get(selPn) : undefined;
  const fam = part?.fam ? db.famById.get(part.fam) : undefined;

  return (
    <div>
      <Caption>
        Parts that the ECR records show as replaced by more than one part, exactly as recorded. Some ECRs list an
        unrelated part as the "old part" (for example a placeholder part reused on unrelated changes), so one part looks
        replaced by many. Each branch gets a score (0–1, higher = looks real) from its ECR text against the original part,
        the VPPS area, the timing and its sibling branches. The score is only a flag: nothing is ever moved, removed or
        added.
      </Caption>
      <div className="controls">
        <Segmented label="Show" value={filter} options={[...FILTERS]} onChange={(v) => nav({ brlabel: v, br: "" })} />
        <div style={{ minWidth: 200, flex: "0 1 260px" }}>
          <Slider label="Minimum branches" min={2} max={top} value={Math.min(st.brmin, top)} onChange={(v) => nav({ brmin: v, br: "" })} />
        </div>
      </div>

      <Section>{rows.length} parts that branch</Section>
      {!rows.length ? (
        <p className="muted">No parts match these filters.</p>
      ) : (
        <>
          <DataTable
            label="Parts with branches"
            rows={rows}
            rowKey={(r) => r.part}
            selected={selPn}
            onRowClick={(r) => nav({ br: db.label(r.part) })}
            maxHeight={290}
            cols={[
              { key: "part", label: "part", mono: true, value: (r) => db.name(r.part, hide) },
              { key: "description", label: "description", value: (r) => db.scrub(db.byPn.get(r.part)?.desc, hide) },
              { key: "n_branches", label: "n_branches", align: "right", mono: true },
              { key: "n_real", label: "n_real", align: "right", mono: true },
              { key: "n_artifact", label: "n_artifact", align: "right", mono: true },
              { key: "n_uncertain", label: "n_uncertain", align: "right", mono: true },
              { key: "mean_score", label: "mean_score", align: "right", mono: true, value: (r) => r.mean_score, render: (r) => r.mean_score.toFixed(2) },
              { key: "confidence", label: "confidence", align: "right", mono: true, value: (r) => r.confidence, render: (r) => r.confidence.toFixed(2) },
              { key: "label", label: "label", value: (r) => LABEL_TXT[r.label] },
            ]}
          />
          {sel && part && (
            <section aria-label="Selected part's branches">
              <h2 className="pl-pn" style={{ marginTop: "1.2rem" }}>
                {db.short(sel.part, hide)}
                {!hide && <span className="pl-lab">{part.label}</span>}
              </h2>
              <div className="pl-desc">{db.scrub(part.desc, hide)}</div>
              <div className="pl-facts">
                Branches into <b>{sel.n_branches}</b> parts · <b>{LABEL_TXT[sel.label]}</b> · {sel.n_real} real,{" "}
                {sel.n_artifact} possible recording error, {sel.n_uncertain} uncertain · shown as recorded · version {part.gen}
                {fam && <> · Family {fam.family_id}, {fam.size} parts</>}
              </div>
              <Section>Branches</Section>
              <FanoutGraph db={db} parent={sel.part} edges={edges} hide={hide} />
              <Legend>
                <Swatch color={C.accent} />original part
                <Swatch color={C.cur} />looks real
                <Swatch color={C.orig} />uncertain
                <Swatch color={C.mid} />possible recording error (dashed) &nbsp; · +N later = the branch goes on N more versions
              </Legend>
              <BranchTable db={db} edges={edges} hide={hide} />
              <Legend style={{ marginTop: ".4rem" }}>
                Evidence: text = similarity of the new part's description and ECR title to the original part (0–1) ·
                VPPS = 1 same assembly, 0.5 same area, 0 other area · timing = days from the median date of the branches ·
                siblings = how alike the branches are (0–1). Score ≥ {db.meta.thresholds.real} looks real, below{" "}
                {db.meta.thresholds.error} possible recording error.
              </Legend>
              <div className="btn-row" style={{ marginTop: ".8rem" }}>
                <button type="button" className="btn primary" onClick={() => nav({ tab: "search", q: part.label, branches: true }, true)}>
                  Open this part in Part search
                </button>
              </div>
              <Caption>Opens Part search with Show side branches on, so every branch shows in the chain.</Caption>
            </section>
          )}
        </>
      )}
    </div>
  );
}

function BranchTable({ db, edges, hide }: { db: Db; edges: BranchEdge[]; hide: boolean }) {
  return (
    <div className="table-box" role="region" aria-label="Branch evidence" tabIndex={0} style={{ marginTop: ".8rem", maxHeight: "none" }}>
      <table className="pl-log">
        <thead>
          <tr>
            <th>Date</th><th>New part</th><th>Description</th><th>ECR title</th><th>ECR</th><th>Flag · score</th>
            <th className="r">Text</th><th className="r">VPPS</th><th className="r">Timing (d)</th><th className="r">Siblings</th><th className="r">Later</th>
          </tr>
        </thead>
        <tbody>
          {edges.map((e) => {
            const ecr = db.byWo.get(e.ecr);
            const col = e.label === "real" ? C.ink : e.label === "artifact" ? C.alert : C.muted;
            return (
              <tr key={e.to}>
                <td className="m">{e.date}</td>
                <td className="m">{db.short(e.to, hide)}</td>
                <td>{db.scrub(db.byPn.get(e.to)?.desc, hide)}</td>
                <td>{db.scrub(ecr?.title, hide)}</td>
                <td className="m">{e.ecr}</td>
                <td><span style={{ color: col }}>{EDGE_TXT[e.label]}</span> <span className="pl-legend mono">{e.score.toFixed(2)}</span></td>
                <td className="r">{e.text_sim.toFixed(2)}</td>
                <td className="r">{e.vpps.toFixed(1)}</td>
                <td className="r">{e.timing_days}</td>
                <td className="r">{e.sibling.toFixed(2)}</td>
                <td className="r">{e.onward || ""}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
