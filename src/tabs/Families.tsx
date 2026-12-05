import { useMemo } from "react";
import type { Db } from "../data/db";
import { DataTable } from "../components/DataTable";
import { Caption, Slider } from "../components/ui";
import type { UrlState } from "../lib/url";

export function Families({ db, st, nav }: { db: Db; st: UrlState; nav: (p: Partial<UrlState>, push?: boolean) => void }) {
  const hide = st.present;
  const rows = useMemo(() => db.families.filter((f) => f.depth >= st.minchg), [db, st.minchg]);
  return (
    <div>
      <div style={{ maxWidth: 420 }}>
        <Slider label="Minimum changes in family" min={1} max={10} value={st.minchg} onChange={(v) => nav({ minchg: v })} />
      </div>
      <Caption>
        {rows.length.toLocaleString()} families, longest first. Tap a row to open its current part.
      </Caption>
      <DataTable
        label="Families"
        rows={rows}
        rowKey={(f) => f.family_id}
        onRowClick={(f) => nav({ tab: "search", q: db.label(f.current) }, true)}
        maxHeight={560}
        cols={[
          { key: "family_id", label: "family_id", mono: true },
          { key: "depth", label: "depth", align: "right", mono: true },
          { key: "size", label: "size", align: "right", mono: true },
          { key: "current", label: "current", mono: true, value: (f) => db.name(f.current, hide) },
          { key: "description", label: "description", value: (f) => db.scrub(f.description, hide) },
          { key: "first_seen", label: "first_seen", mono: true },
          { key: "last_seen", label: "last_seen", mono: true },
        ]}
      />
    </div>
  );
}
