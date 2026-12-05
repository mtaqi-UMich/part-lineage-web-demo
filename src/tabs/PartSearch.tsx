import { useMemo, useState, type ReactNode } from "react";
import type { Db } from "../data/db";
import type { Ecr, Link } from "../data/types";
import { ChainGraph } from "../charts/ChainGraph";
import { RunningTotal } from "../charts/charts";
import { DataTable } from "../components/DataTable";
import { Expander, Legend, Section, Swatch } from "../components/ui";
import { money, pct } from "../lib/format";
import { C, DRIVER_COLORS, driverName } from "../lib/theme";
import type { UrlState } from "../lib/url";

type Nav = (patch: Partial<UrlState>, push?: boolean) => void;

export function PartSearch({ db, st, nav }: { db: Db; st: UrlState; nav: Nav }) {
  const hide = st.present;
  const q = st.q.trim();
  const { pn, sugg } = useMemo(() => db.resolve(q), [db, q]);
  const open = (p: string) => nav({ q: db.label(p), tab: "search" }, true);

  if (!q)
    return (
      <div className="empty-state">
        <p className="muted">Enter a part number in the sidebar, or open a family from the Families tab.</p>
        <button type="button" className="btn" onClick={() => nav({ q: db.meta.showcase.label }, true)}>
          Show an example part ({db.meta.showcase.label})
        </button>
      </div>
    );

  if (!pn)
    return (
      <div>
        <p>
          No part matches <b>{q}</b>.
        </p>
        {sugg.length > 0 && (
          <div className="field" style={{ maxWidth: 560 }}>
            <label htmlFor="similar" className="field-label">
              Similar parts ({sugg.length}
              {sugg.length === 40 ? "+" : ""})
            </label>
            <select id="similar" value="" onChange={(e) => e.target.value && open(e.target.value)}>
              <option value=""></option>
              {sugg.map((p) => (
                <option key={p.pn} value={p.pn}>
                  {db.name(p.pn, hide)} · {p.desc}
                  {p.fam ? ` · ${db.versions(p.fam)} versions` : ""}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
    );

  return <PartView key={`${pn}-${st.branches}`} db={db} pn={pn} hide={hide} whole={st.branches} open={open} />;
}

function PartView({ db, pn, hide, whole, open }: { db: Db; pn: string; hide: boolean; whole: boolean; open: (p: string) => void }) {
  const lin = useMemo(() => db.lineage(pn, whole), [db, pn, whole]);
  const part = db.byPn.get(pn)!;
  const fam = part.fam ? db.famById.get(part.fam) : undefined;
  const warnings = db.warnings(lin, hide);
  const details = lin.steps.map((s) => ({ step: s, ecrs: db.ecrsOf(s.ecrs) }));
  const events = db.events(lin.nodes);

  return (
    <article>
      <h1 className="pl-pn">
        {db.short(pn, hide)}
        {!hide && <span className="pl-lab">{part.label}</span>}
      </h1>
      <div className="pl-desc">{db.scrub(part.desc, hide) || "No description"}</div>
      <div className="pl-facts">
        Version <b>{part.gen}</b> of <b>{db.versions(part.fam)}</b> · <b>{lin.ancestors.size}</b> earlier ·{" "}
        <b>{lin.descendants.size}</b> later · {fam ? <>Family {fam.family_id}, {fam.size} parts</> : "no recorded part-number changes"}
      </div>

      {fam && <StoryCard db={db} famId={fam.family_id} />}

      {warnings.length > 0 && (
        <div className="pl-notes" role="note">
          {warnings.map((w, i) => (
            <div key={i}>{w}</div>
          ))}
        </div>
      )}

      <Section>Chain</Section>
      <ChainGraph db={db} lin={lin} hide={hide} onOpen={open} />
      <Legend>
        <Swatch color={C.accent} />
        searched
        <Swatch color={C.orig} />
        original
        <Swatch color={C.cur} />
        current
        <Swatch color={C.mid} />
        in between &nbsp; · &nbsp; heavy arrow = official source · <span style={{ color: C.alert }}>dashed red = revert</span>
        {whole && " · dashed grey = flagged link"} · tap a box for details, scroll sideways
      </Legend>

      <Section>Change history</Section>
      {!lin.steps.length ? (
        <p className="muted">No recorded part-number changes.</p>
      ) : (
        <>
          <History db={db} hide={hide} details={details} />
          <Legend style={{ marginTop: ".3rem" }}>* local amount, currency inferred from a made-up exchange rate.</Legend>
          <EcrDetails db={db} hide={hide} details={details} />
        </>
      )}

      {events.length > 0 && (
        <>
          <Section>Changes that kept the same part number</Section>
          <DataTable
            label="Changes that kept the same part number"
            rows={events}
            rowKey={(e) => e.wo}
            maxHeight={300}
            cols={[
              { key: "part", label: "part", mono: true, value: (e) => db.name(e.part, hide) },
              { key: "created", label: "created_on", mono: true },
              { key: "event", label: "event_type" },
              { key: "reason_code", label: "reason_code" },
              { key: "title", label: "title", value: (e) => db.scrub(e.title, hide) },
              { key: "state", label: "state" },
              { key: "wo", label: "ecr_no", mono: true },
            ]}
          />
        </>
      )}
    </article>
  );
}

function StoryCard({ db, famId }: { db: Db; famId: string }) {
  const s = db.stories[famId];
  const [ep, setEp] = useState<number | null>(null);
  if (!s) return null;
  const f = s.facts;
  const chips: string[] = [];
  if (f.repeat_change) chips.push("repeat change");
  if (f.cr_then_fix) chips.push("cost reduction → fix");
  if (f.n_quick) chips.push(`${f.n_quick} quick fix${f.n_quick > 1 ? "es" : ""}`);
  if (f.n_date_inversions) chips.push(`${f.n_date_inversions} date inversion${f.n_date_inversions > 1 ? "s" : ""}`);
  if (f.branches_present) chips.push("branches");
  if (f.n_reverts) chips.push("revert");
  const total = s.episodes.reduce((a, e) => a + e.n, 0);
  const used = [...new Set(s.episodes.map((e) => e.driver))];
  const costTotal = s.steps.reduce((a, x) => a + x.cost, 0);
  let run = 0;
  const cum = s.steps.map((x) => (run += x.cost) / (costTotal || 1));
  const epText = (i: number) => {
    const e = s.episodes[i];
    return `${driverName(e.driver)} · ${e.n} step${e.n > 1 ? "s" : ""} · ${e.start} to ${e.end} · ${pct(e.cost_share)} of cost`;
  };
  return (
    <section aria-label="Family story">
      <Section>Family story · {famId}</Section>
      <p className="story">{s.text}</p>
      <Legend style={{ marginBottom: ".6rem" }}>Template story, written from the facts</Legend>
      {chips.length > 0 && (
        <div className="chips">
          {chips.map((c) => (
            <span key={c} className="chip">
              {c}
            </span>
          ))}
        </div>
      )}
      <div className="strip" role="group" aria-label="Episodes by change driver">
        {s.episodes.map((e, i) => (
          <button
            type="button"
            key={i}
            title={epText(i)}
            aria-label={epText(i)}
            className={ep === i ? "on" : ""}
            style={{ flex: e.n, background: DRIVER_COLORS[e.driver] ?? C.mid }}
            onClick={() => setEp(ep === i ? null : i)}
            onMouseEnter={() => setEp(i)}
          />
        ))}
      </div>
      <Legend>
        {ep !== null && <div className="ep-detail">{epText(ep)}</div>}
        {used.map((d) => (
          <span key={d}>
            <Swatch color={DRIVER_COLORS[d] ?? C.mid} round={false} />
            {driverName(d)}
          </span>
        ))}
        &nbsp; · &nbsp;episodes in version order, width = number of changes ({total})
      </Legend>
      {costTotal > 0 && (
        <>
          <Legend style={{ marginTop: ".7rem" }}>Running total of the family's cost (share, masked $), by step</Legend>
          <RunningTotal values={cum} />
        </>
      )}
    </section>
  );
}

function History({ db, hide, details }: { db: Db; hide: boolean; details: { step: Link; ecrs: Ecr[] }[] }) {
  return (
    <div className="table-box" role="region" aria-label="Change history" tabIndex={0} style={{ maxHeight: "none" }}>
      <table className="pl-log">
        <thead>
          <tr>
            <th>#</th>
            <th>Date</th>
            <th>Change</th>
            <th>Ver.</th>
            <th>Reason code (GM)</th>
            <th>New reason (v1.0)</th>
            <th>ECR title</th>
            <th className="r">Cost</th>
          </tr>
        </thead>
        <tbody>
          {details.map(({ step: s, ecrs }, i) => {
            const e = ecrs[0];
            const fg = db.byPn.get(s.from)!.gen, tg = db.byPn.get(s.to)!.gen;
            return (
              <tr key={i} className={s.revert ? "rev" : ""}>
                <td className="m">{i + 1}</td>
                <td className="m">{s.date}</td>
                <td className="m">
                  {db.short(s.from, hide)} → {db.short(s.to, hide)}
                </td>
                <td className="m">
                  v{fg}→v{tg}
                </td>
                <td>
                  {e?.reason_code ?? <span className="muted">—</span>}
                  {s.revert ? " (revert)" : ""}
                </td>
                <td>
                  {e ? db.codeLabel(e.primary) : "—"}
                  {e?.rushed && <b className="rushed"> RUSHED</b>}
                </td>
                <td>{db.scrub(e?.title, hide)}</td>
                <td className="r">{money(e)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function highlight(text: string, quote: string): ReactNode {
  const i = quote ? text.indexOf(quote) : -1;
  if (i < 0) return text;
  return (
    <>
      {text.slice(0, i)}
      <mark>{quote}</mark>
      {text.slice(i + quote.length)}
    </>
  );
}

function EcrDetails({ db, hide, details }: { db: Db; hide: boolean; details: { step: Link; ecrs: Ecr[] }[] }) {
  const [openSet, setOpen] = useState<Set<number>>(new Set());
  const all = () => setOpen(new Set(details.map((_, i) => i)));
  const none = () => setOpen(new Set());
  return (
    <section aria-label="ECR details">
      <Section>ECR details</Section>
      <div className="btn-row">
        <button type="button" className="btn" onClick={all}>
          Expand all
        </button>
        <button type="button" className="btn" onClick={none}>
          Collapse all
        </button>
      </div>
      {details.map(({ step: s, ecrs }, i) => (
        <Expander
          key={i}
          open={openSet.has(i)}
          onToggle={(o) => setOpen((prev) => {
            const n = new Set(prev);
            if (o) n.add(i);
            else n.delete(i);
            return n;
          })}
          title={
            <span>
              <span className="mono">
                {i + 1}. {db.short(s.from, hide)} → {db.short(s.to, hide)}
              </span>
              <span className="muted">
                {" "}
                · {ecrs.length} ECR{ecrs.length !== 1 ? "s" : ""}
                {s.revert ? " · revert" : ""}
              </span>
            </span>
          }
        >
          <Legend style={{ marginBottom: ".4rem" }}>Source: {s.sources}</Legend>
          {ecrs.map((e) => (
            <EcrTable key={e.wo} db={db} e={e} hide={hide} />
          ))}
        </Expander>
      ))}
    </section>
  );
}

function EcrTable({ db, e, hide }: { db: Db; e: Ecr; hide: boolean }) {
  const quote = db.scrub(e.evidence, hide);
  const rows: [string, ReactNode][] = [
    ["ECR", <span className="mono">{e.wo}</span>],
    ["Created", e.created],
    ["State", e.state],
    ["Title", highlight(db.scrub(e.title, hide), quote)],
    ["Reason code (GM)", e.reason_code],
    ["Reason for change", highlight(db.scrub(e.rfc, hide), quote)],
    ["Description", highlight(db.scrub(e.dfc, hide), quote)],
    ["Driver", e.drivers.map(driverName).join(", ")],
    ["Program", e.program],
    ["Model year", e.model_year],
    ["Supplier", e.supplier],
    ["Cost (local)", money(e)],
    ["Cost (USD, masked)", `$${e.cost_usd.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`],
    ["Cost type", e.cost_type],
    ["IS_OVERALL", String(e.is_overall)],
    ["Cost comment", db.scrub(e.cost_comment, hide)],
    ["Rework count", String(e.rework)],
    ["New reason, primary (v1.0)", <b>{db.codeLabel(e.primary)}</b>],
    [
      "New reasons, all",
      <ul className="codes">
        {e.codes.map((c) => (
          <li key={c.c}>
            {db.codeLabel(c.c)} <span className="muted mono">{pct(c.p)}</span>
          </li>
        ))}
      </ul>,
    ],
    ["Confidence (primary)", pct(e.codes[0].p)],
    ["RUSHED", e.rushed ? <span className="rushed">yes ({e.rushed_src})</span> : "no"],
    ["Evidence (quote)", <q className="quote">{quote}</q>],
    ["Other reason (0.2)", e.other ? db.scrub(e.other, hide) : null],
  ];
  return (
    <table className="pl-kv">
      <tbody>
        {rows.map(([k, v]) => (
          <tr key={k}>
            <td>{k}</td>
            <td>{v === null || v === undefined || v === "" ? <span className="muted">—</span> : v}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
