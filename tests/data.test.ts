import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Db, expand } from "../src/data/db";
import type { Analytics, Core, Ecr, ParetoRow, Table } from "../src/data/types";
import { DIM_NAMES, SUBSET_NAMES, paretoView } from "../src/lib/pareto";
import { parse } from "../src/lib/url";
import { niceAxis } from "../src/charts/charts";

const read = (f: string) => JSON.parse(readFileSync(new URL(`../public/data/${f}`, import.meta.url), "utf8"));
const core: Core = read("core.json");
const ecrs = expand<Ecr>(read("ecrs.json").ecrs as Table);
const analytics: Analytics = read("analytics.json");
const pareto = expand<ParetoRow>(analytics.pareto as unknown as Table);
const db = new Db(core, ecrs);

describe("synthetic data", () => {
  it("uses only made-up identifiers", () => {
    expect(db.parts.length).toBeGreaterThan(1000);
    for (const p of db.parts) {
      expect(p.pn).toMatch(/^DEMO-\d{6}$/);
      expect(p.label).toMatch(/^P-\d{6}$/);
    }
    expect(new Set(db.parts.map((p) => p.label)).size).toBe(db.parts.length);
    for (const e of ecrs) expect(e.wo).toMatch(/^ECR-\d{5}$/);
    const strings: string[] = [];
    const walk = (o: unknown): void => {
      if (typeof o === "string") strings.push(o);
      else if (Array.isArray(o)) o.forEach(walk);
      else if (o && typeof o === "object") Object.entries(o).forEach(([k, v]) => (strings.push(k), walk(v)));
    };
    walk([core, read("ecrs.json"), analytics, read("qa.json")]);
    const bad = strings.filter((s) => /\d{7,}/.test(s) || (s.match(/\b[A-Z]{1,6}-\d+\w*/g) ?? []).some((t) => !/^(DEMO-\d+|P-\d{6}|ECR-\d{5})$/.test(t)));
    expect(bad).toEqual([]);
  });

  it("every evidence quote is word for word in its ECR text", () => {
    for (const e of ecrs) {
      expect(e.evidence.length).toBeGreaterThan(5);
      expect(`${e.title} ${e.rfc} ${e.dfc}`).toContain(e.evidence);
    }
  });

  it("every ECR has 1-3 new codes with one primary", () => {
    for (const e of ecrs) {
      expect(e.codes.length).toBeGreaterThanOrEqual(1);
      expect(e.codes.length).toBeLessThanOrEqual(3);
      expect(e.codes[0].c).toBe(e.primary);
      for (const c of e.codes) expect(c.p).toBeGreaterThanOrEqual(0.5);
    }
  });

  it("all QA checks pass", () => {
    for (const c of read("qa.json").checks) expect(c.status).toBe("PASS");
  });
});

describe("showcase part", () => {
  const sc = core.meta.showcase;
  it("has 6+ changes, a RUSHED change, a quick fix, a revert and a flagged branch", () => {
    const pn = db.resolve(sc.label).pn!;
    expect(pn).toBe(sc.part);
    const lin = db.lineage(pn, false);
    expect(lin.steps.length).toBeGreaterThanOrEqual(6);
    expect(lin.steps.some((s) => s.revert)).toBe(true);
    expect(lin.steps.some((s) => db.byWo.get(s.ecrs[0])!.rushed)).toBe(true);
    const f = db.stories[sc.family].facts;
    expect(f.n_quick).toBeGreaterThan(0);
    const whole = db.lineage(pn, true);
    expect(whole.steps.some((s) => db.isFlagged(s))).toBe(true);
    expect(db.warnings(lin, true).join(" ")).toMatch(/possible recording error/);
  });
});

describe("search and scrub", () => {
  const p = db.parts[5];
  it("resolves part numbers, P-labels, bare digits and descriptions", () => {
    expect(db.resolve(p.pn).pn).toBe(p.pn);
    expect(db.resolve(p.label.toLowerCase()).pn).toBe(p.pn);
    expect(db.resolve(p.pn.slice(5)).pn).toBe(p.pn);
    const r = db.resolve("bracket");
    expect(r.pn).toBeNull();
    expect(r.sugg.length).toBeGreaterThan(1);
    expect(db.resolve("zzzz-nothing").sugg).toEqual([]);
  });
  it("Presentation mode replaces every part number in text", () => {
    const t = `Replace ${p.pn} with DEMO-12 now`;
    expect(db.scrub(t, true)).toBe(`Replace ${p.label} with (part no.) now`);
    expect(db.scrub(t, false)).toBe(t);
    for (const e of ecrs) expect(db.scrub(`${e.dfc} ${e.cost_comment ?? ""}`, true)).not.toMatch(/DEMO-/);
  });
});

describe("Pareto", () => {
  it("k = the fewest categories whose cumulative share reaches 80%", () => {
    let n = 0;
    for (const dim of Object.keys(DIM_NAMES))
      for (const metric of ["Cost share", "Count share"] as const) {
        const sels = [
          ...(["ITIS", "Lineage"] as const).map((scope) => ({ unit: "ECR" as const, scope, subset: "" })),
          ...Object.keys(SUBSET_NAMES).map((subset) => ({ unit: "Family" as const, scope: "ITIS" as const, subset })),
        ];
        for (const s of sels) {
          const v = paretoView(pareto, { dim, metric, bars: 12, ...s });
          expect(v.n).toBeGreaterThan(0);
          const sum = v.rows.reduce((a, r) => a + r.value, 0);
          const firstK = v.rows.slice(0, v.k).reduce((a, r) => a + r.value, 0) / sum;
          const firstK1 = v.rows.slice(0, v.k - 1).reduce((a, r) => a + r.value, 0) / sum;
          expect(firstK).toBeGreaterThanOrEqual(0.8 - 1e-9);
          expect(firstK1).toBeLessThan(0.8);
          expect(v.shown.length).toBe(Math.min(12, v.n) + (v.n > 12 ? 1 : 0));
          n++;
        }
      }
    expect(n).toBe(7 * 2 * 6);
  });
  it("works on a hand-made example", () => {
    const rows = [50, 20, 15, 10, 5].map((c, i) => ({
      dim: "x", unit: "ecr", scope: "itis", subset: "", label: `c${i}`, category: "", count: c, cost: c, count_share: c / 100, cost_share: c / 100,
    })) as ParetoRow[];
    const v = paretoView(rows, { dim: "x", unit: "ECR", metric: "Cost share", scope: "ITIS", subset: "", bars: 3 });
    expect(v.k).toBe(3); // 50 + 20 = 70% < 80%, + 15 = 85%
    expect(v.shown.map((b) => b.label)).toEqual(["c0", "c1", "c2", "all others (2)"]);
  });
});

describe("URL state", () => {
  it("parses the deep links", () => {
    const a = parse("?q=P-000123&present=1&branches=1");
    expect([a.tab, a.q, a.present, a.branches]).toEqual(["search", "P-000123", true, true]);
    const b = parse("?tab=paretos&dim=new_category&unit=Family");
    expect([b.tab, b.dim, b.unit]).toEqual(["paretos", "new_category", "Family"]);
    expect(parse("?dim=new_category&unit=Family").tab).toBe("paretos");
    expect(parse("?bars=99").bars).toBe(30);
  });
  it("nice axis", () => {
    expect(niceAxis(0.47).max).toBeGreaterThanOrEqual(0.47);
    expect(niceAxis(37).ticks).toEqual([0, 10, 20, 30, 40]);
  });
});
