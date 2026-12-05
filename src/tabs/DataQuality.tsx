import { useEffect, useState } from "react";
import type { Db } from "../data/db";
import type { QaData } from "../data/types";
import { DataTable } from "../components/DataTable";
import { Caption, Section } from "../components/ui";
import { C } from "../lib/theme";

export function DataQuality({ db, hide }: { db: Db; hide: boolean }) {
  const [qa, setQa] = useState<QaData | null>(null);
  useEffect(() => {
    fetch("/data/qa.json").then((r) => r.json()).then(setQa);
  }, []);
  if (!qa) return <p className="muted">Loading checks…</p>;
  return (
    <div>
      <Section>Checks from the last build</Section>
      <DataTable
        label="QA checks"
        rows={qa.checks}
        rowKey={(r) => r.check_name}
        maxHeight={520}
        cols={[
          { key: "check_name", label: "check_name", wrap: true },
          { key: "value", label: "value", align: "right", mono: true },
          { key: "status", label: "status", render: (r) => <b style={{ color: r.status === "PASS" ? C.cur : C.alert }}>{r.status}</b> },
        ]}
      />
      <Section>Quarantined rows</Section>
      <Caption>Rows set aside by the cleaning step. They are not used for links or Paretos.</Caption>
      <DataTable
        label="Quarantined rows"
        rows={qa.quarantine}
        rowKey={(r) => `${r.ecr}-${r.reason}-${r.part}`}
        maxHeight={420}
        cols={[
          { key: "ecr", label: "ecr_no", mono: true },
          { key: "part", label: "part_number", mono: true, value: (r) => db.scrub(r.part, hide) },
          { key: "new_part", label: "new_part_number", mono: true, value: (r) => db.scrub(r.new_part, hide) },
          { key: "created", label: "created_on", mono: true },
          { key: "state", label: "state" },
          { key: "reason", label: "reason", wrap: true },
        ]}
      />
    </div>
  );
}
