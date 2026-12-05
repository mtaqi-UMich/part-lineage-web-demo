// In-memory "database" over the synthetic JSON: search, part lines, scrubbing for Presentation mode.
// Every part line is shown exactly as recorded: nothing here moves, removes or adds a link.
import type { BranchEdge, BranchParent, Core, Ecr, FamilyRow, Link, Part, Story, Table } from "./types";

export function expand<T>(t: Table | T[]): T[] {
  if (Array.isArray(t)) return t;
  return t.rows.map((r) => Object.fromEntries(t.cols.map((c, i) => [c, r[i]])) as T);
}

export interface Lineage {
  part: string;
  nodes: string[];
  ancestors: Set<string>;
  descendants: Set<string>;
  steps: Link[];
  whole: boolean;
}

const PN_RE = /DEMO-\d{6}(?!\d)/g;
const ANY_PN_RE = /DEMO-[0-9A-Za-z]+/g;

export class Db {
  readonly meta: Core["meta"];
  readonly parts: Part[];
  readonly byPn = new Map<string, Part>();
  readonly byLabel = new Map<string, Part>();
  readonly links: Link[];
  readonly out = new Map<string, Link[]>();
  readonly inn = new Map<string, Link[]>();
  readonly famParts = new Map<string, string[]>();
  readonly families: FamilyRow[];
  readonly famById = new Map<string, FamilyRow>();
  readonly stories: Record<string, Story>;
  readonly branchParents: BranchParent[];
  readonly branchEdges: BranchEdge[];
  readonly flagged = new Set<string>();
  readonly ecrs: Ecr[];
  readonly byWo = new Map<string, Ecr>();
  readonly eventsByPart = new Map<string, Ecr[]>();

  constructor(core: Core, ecrs: Ecr[]) {
    this.meta = core.meta;
    this.parts = expand<Part>(core.parts as never);
    this.links = expand<Link>(core.links as never);
    this.families = expand<FamilyRow>(core.families as never);
    this.stories = core.stories;
    this.branchParents = core.branch_parents;
    this.branchEdges = core.branch_edges;
    this.ecrs = ecrs;
    for (const p of this.parts) {
      this.byPn.set(p.pn, p);
      this.byLabel.set(p.label, p);
      if (p.fam) {
        const l = this.famParts.get(p.fam) ?? [];
        l.push(p.pn);
        this.famParts.set(p.fam, l);
      }
    }
    for (const l of this.links) {
      push(this.out, l.from, l);
      push(this.inn, l.to, l);
    }
    for (const f of this.families) this.famById.set(f.family_id, f);
    for (const e of this.branchEdges) if (e.label === "artifact") this.flagged.add(`${e.parent}>${e.to}`);
    for (const e of ecrs) {
      this.byWo.set(e.wo, e);
      if (!e.new && e.scope === "event") push(this.eventsByPart, e.part, e);
    }
  }

  label(pn: string): string {
    return this.byPn.get(pn)?.label ?? "P-??????";
  }

  /** How a part is shown: the P-label only in Presentation mode, else number · label. */
  name(pn: string, hide: boolean): string {
    return hide ? this.label(pn) : `${pn} · ${this.label(pn)}`;
  }

  short(pn: string, hide: boolean): string {
    return hide ? this.label(pn) : pn;
  }

  /** Presentation mode: every part number inside free text becomes its P-label. */
  scrub(text: string | null | undefined, hide: boolean): string {
    if (!text) return "";
    if (!hide) return text;
    return text.replace(PN_RE, (m) => this.byPn.get(m)?.label ?? "(part no.)").replace(ANY_PN_RE, "(part no.)");
  }

  /** Exact part number or P-label → that part; otherwise suggestions from the description, number or label. */
  resolve(q: string): { pn: string | null; sugg: Part[] } {
    const s = q.trim().toUpperCase();
    if (!s) return { pn: null, sugg: [] };
    const exact = this.byPn.get(s) ?? this.byLabel.get(s) ?? (/^\d{6}$/.test(s) ? this.byPn.get(`DEMO-${s}`) : undefined);
    if (exact) return { pn: exact.pn, sugg: [] };
    const words = s.split(/\s+/).filter(Boolean);
    const hits = this.parts.filter((p) => {
      const hay = `${p.pn} ${p.label} ${p.desc}`.toUpperCase();
      return words.every((w) => hay.includes(w));
    });
    const depth = (p: Part) => (p.fam ? this.famById.get(p.fam)?.depth ?? 0 : -1);
    hits.sort((a, b) => depth(b) - depth(a) || a.label.localeCompare(b.label));
    if (hits.length === 1) return { pn: hits[0].pn, sugg: [] };
    return { pn: null, sugg: hits.slice(0, 40) };
  }

  /** The searched part's own line (ancestors + descendants, as recorded), or the whole family. */
  lineage(pn: string, whole: boolean): Lineage {
    const walk = (start: string, dir: "up" | "down") => {
      const seen = new Set<string>();
      const stack = [start];
      while (stack.length) {
        const x = stack.pop()!;
        const next = dir === "up" ? (this.inn.get(x) ?? []).map((l) => l.from) : (this.out.get(x) ?? []).map((l) => l.to);
        for (const n of next) if (n !== start && !seen.has(n)) (seen.add(n), stack.push(n));
      }
      return seen;
    };
    const ancestors = walk(pn, "up");
    const descendants = walk(pn, "down");
    const fam = this.byPn.get(pn)?.fam;
    const nodes = whole && fam ? [...(this.famParts.get(fam) ?? [pn])] : [pn, ...new Set([...ancestors, ...descendants])];
    const set = new Set(nodes);
    const steps = this.links.filter((l) => set.has(l.from) && set.has(l.to)).sort((a, b) => this.stepCmp(a, b));
    return { part: pn, nodes, ancestors, descendants, steps, whole };
  }

  stepCmp(a: Link, b: Link): number {
    const g = (l: Link) => Math.min(this.byPn.get(l.from)!.gen, this.byPn.get(l.to)!.gen);
    return g(a) - g(b) || a.date.localeCompare(b.date) || a.ecrs[0].localeCompare(b.ecrs[0]);
  }

  /** Notes shown above the chain: dates out of order, branches (with flags), reverts. */
  warnings(lin: Lineage, hide: boolean): string[] {
    const out: string[] = [];
    const nodes = new Set(lin.nodes);
    lin.steps.forEach((s, i) => {
      if (s.revert) out.push(`Step ${i + 1} goes back to an earlier part number (${this.short(s.from, hide)} → ${this.short(s.to, hide)}, revert).`);
      const before = (this.inn.get(s.from) ?? []).filter((p) => nodes.has(p.from) && !p.revert && !s.revert);
      if (before.some((p) => p.date > s.date))
        out.push(`Step ${i + 1} is dated before the change that created its old part. Dates are shown as recorded.`);
    });
    for (const bp of this.branchParents) {
      if (!nodes.has(bp.part)) continue;
      const flaggedN = bp.n_artifact;
      const hidden = this.branchEdges.filter((e) => e.parent === bp.part && !nodes.has(e.to)).length;
      let msg = `${this.short(bp.part, hide)} is recorded as replaced by ${bp.n_branches} parts`;
      msg += flaggedN ? `; ${flaggedN} link${flaggedN > 1 ? "s are" : " is"} flagged as a possible recording error (Branches tab).` : ".";
      if (hidden && !lin.whole) msg += ` Turn on Show side branches to see ${hidden === 1 ? "it" : "them"}.`;
      if (lin.whole && flaggedN) msg += " Flagged links are dashed. The link is shown as recorded.";
      out.push(msg);
    }
    return out;
  }

  ecrsOf(wos: string[]): Ecr[] {
    return wos.map((w) => this.byWo.get(w)).filter((e): e is Ecr => !!e);
  }

  events(nodes: string[]): Ecr[] {
    return nodes.flatMap((n) => this.eventsByPart.get(n) ?? []).sort((a, b) => (a.created ?? "").localeCompare(b.created ?? ""));
  }

  codeLabel(code: string): string {
    const cat = code.split(".")[0];
    const catName = this.meta.codebook.categories[cat]?.replace(/^\d+ /, "") ?? "";
    return `${code} ${catName} > ${this.meta.codebook.codes[code] ?? ""}`;
  }

  isFlagged(l: Link): boolean {
    return this.flagged.has(`${l.from}>${l.to}`);
  }

  versions(fam: string | null): number {
    if (!fam) return 1;
    return (this.famById.get(fam)?.depth ?? 0) + 1;
  }
}

function push<K, V>(m: Map<K, V[]>, k: K, v: V) {
  const l = m.get(k);
  if (l) l.push(v);
  else m.set(k, [v]);
}

export async function loadDb(base = "/data"): Promise<Db> {
  const [core, ecrs] = await Promise.all([
    fetch(`${base}/core.json`).then((r) => r.json() as Promise<Core>),
    fetch(`${base}/ecrs.json`).then((r) => r.json() as Promise<{ ecrs: Table }>),
  ]);
  return new Db(core, expand<Ecr>(ecrs.ecrs));
}
