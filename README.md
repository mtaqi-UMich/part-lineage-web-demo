Demo with synthetic data. Contains no GM data.

# Part Lineage: web demo

A public, phone-friendly copy of the IOE 424 team's Part Lineage app for GM PPCO, built for the Design Expo. Search a
part and see what it replaced, what replaced it, and why. It looks and behaves like the real app (five tabs, the same
colours and the same rules), but every part, ECR, supplier, cost and reason here is **made up** by a seeded script.

- Every value comes from [`scripts/make_data.py`](scripts/make_data.py) (seed 427). Same seed, same data.
- Identifiers are obviously fake: parts `DEMO-######`, labels `P-######`, ECRs `ECR-#####`, families `F#####`,
  `Supplier A`–`T`, `Program 01`–`08`. The script refuses to write anything else.
- Static site: no backend, no API keys, no analytics, no cookies.

Start here: `/?q=P-000010&present=1` (the showcase part: 10+ changes, RUSHED changes followed by quick fixes, a revert
and a branch flagged as a possible recording error).

## Run it

Needs Node 20+ and Python 3.9+ (standard library only).

```bash
npm install
npm run data        # regenerate public/data/*.json and print the summary + pattern checks (optional: files are committed)
npm run dev         # http://localhost:5173
```

## Test

```bash
npm test                       # Vitest: identifiers, evidence quotes, Pareto 80% rule, search, scrub, URL state
npx playwright install chromium
npm run test:e2e               # Playwright at 390x844 and 1440x900: every tab, deep links, Presentation mode,
                               # Pareto header, CSV download, row clicks, back button, no sideways overflow
```

## Deploy

Vercel: import the repository (framework Vite, build `npm run build`, output `dist`); `vercel.json` adds the SPA
fallback and headers. Netlify works the same way with `netlify.toml`.

QR code for the poster, once the site has a URL:

```bash
node scripts/make_qr.mjs "https://<site>/?q=P-000010&present=1"   # writes ../qr_part_lineage_demo.png and .svg
```

## Links

| Link | Opens |
|---|---|
| `?q=P-000010&present=1` | the showcase part, Presentation mode on |
| `?q=P-000123&present=1&branches=1` | any part, with Presentation mode and side branches |
| `?tab=paretos&dim=new_category&unit=Family` | Paretos by new reason category, one family per count |
| `?tab=families`, `?tab=branches`, `?tab=quality` | the other tabs |

Other Pareto settings in the URL: `metric=Count share`, `scope=Lineage`, `subset=5+ changes`, `bars=20`.

## How the data is made

`scripts/make_data.py` builds about 300 part families (most with 1–2 changes, a few long lines and one showcase line),
about 1,100 parts and 1,500 ECRs dated 2021–2026, then computes every table the app shows with the real app's
definitions: generations, families, family stories, branch scores (text similarity, VPPS area, timing, siblings),
Paretos (ECR and family units, ITIS and lineage scopes), the new reason-code views (repeat reasons, rushed follow-up,
transition matrix, watch list) and QA checks. Patterns are built in so the analytics have something to show: a fix
follows a RUSHED change more often than a normal one, Supply & Sourcing and Data & Release repeat more than chance,
and long part lines carry far more than their share of cost. The ECR text is template sentences, and every evidence
quote is a sentence from its own ECR.

Part lines are shown exactly as recorded: the branch check only flags links, it never moves, removes or adds one.

## Files

| Path | What |
|---|---|
| `scripts/make_data.py` | the seeded data generator (the only source of data) |
| `public/data/` | its output: `core.json`, `ecrs.json`, `analytics.json`, `qa.json` |
| `src/data/db.ts` | search, part lines, warnings, Presentation-mode scrubbing |
| `src/tabs/` | Part search, Families, Branches, Paretos, Data quality |
| `src/charts/` | hand-drawn SVG chain, branch fan-out and charts |
| `tests/`, `e2e/` | Vitest and Playwright tests |
| `scripts/screenshots.mjs`, `scripts/make_qr.mjs` | screenshots, poster QR code |
| `docs/screenshots/` | every tab at phone and desktop size |

IOE 424, University of Michigan, Fall 2026, for GM PPCO. This demo is not affiliated with or endorsed by GM.
