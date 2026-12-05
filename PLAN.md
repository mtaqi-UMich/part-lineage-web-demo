# Part Lineage web demo: plan

Demo with synthetic data. Contains no GM data. Sources read: `gm-part-lineage/app.py`, `README.md`,
`docs/USER_GUIDE.md`, `make_demo_data.py`, `.streamlit/config.toml` (code and docs only).

## Stack
Vite + React + TypeScript, static. No chart or graph library: the chain, fan-out and all charts are hand-drawn SVG
(small bundle, phone friendly, exact theme colours). Vitest (logic) + Playwright (UI, screenshots).
`vercel.json` / `netlify.toml` with SPA fallback.

## Screens
Always visible: top bar (menu button on phones), demo banner, tab bar.

| Screen | Content |
|---|---|
| Sidebar / drawer | Title, Search, Presentation mode, Show side branches, "as recorded" note, counters (parts, links, families, ECRs, sources) |
| Part search | Header (part, P-label, description, facts) · Family story card (sentence, flag chips, episode strip + legend, running-total cost chart) · notes (date inversions, branches, reverts) · Chain (SVG, scrolls sideways) + legend · Change history table · ECR details (expanders, Expand/Collapse all, key-value table, new codes + confidence, evidence highlighted in the text) · Changes that kept the same part number · empty / no-match / Similar parts picker |
| Families | Slider (1–10, default 2), "N families, longest first", sortable table, tap → Part search |
| Branches | Caption, filters (label, min branches), parents table, selected parent: header, fan-out SVG, legend, branch table (flag, score, text similarity, VPPS match, timing, sibling coherence), Open in Part search |
| Paretos | Dimension / Unit / Metric / Scope / Families / Bars · "k of n categories make up 80%…" · Pareto SVG (bars, labels, cumulative line, dashed 80% rule) · captions · Download CSV · New reason codes: 3 tiles, repeat reasons, rushed follow-up, Where to act + watch list (tap → Part search), More detail (transition heatmap, "Other" unpacked, cost per ECR vs per line, median days to next change, quick fixes by area) · "associations, not causes" |
| Data quality | QA checks (all computed, all PASS) · quarantined rows with reasons |

URL ↔ state: `tab, q, present, branches, dim, unit, metric, scope, subset, bars, minchg`; push on navigation, back button works.

## Data (`scripts/make_data.py`, Python stdlib only, seed 427 → `public/data/*.json`)
| File | Tables |
|---|---|
| `core.json` | meta (seed, counts, sources), parts, links, families, family stories (facts, episodes, step costs), branch parents + branch edges with scores |
| `ecrs.json` | every ECR (ITIS scope): states, text, GM code, new codes + confidence + evidence, RUSHED, cost, drivers, events without a new number |
| `analytics.json` | Pareto rows (dimension × unit × scope × subset), coverage, rushed follow-up, repeat reasons, line-length buckets, watch list, transition matrix, "Other" unpacked, cost per ECR vs per line, days to next change, quick fixes by area |
| `qa.json` | QA checks, quarantined rows |

Formats: parts `DEMO-######`, labels `P-######`, ECRs `ECR-#####`, families `F#####`, suppliers `Supplier A–T`,
programs `Program 01–08`, 5 areas + "(no area)". Built-in patterns are generated, then measured and printed.
Showcase family: 10 changes, RUSHED → quick fix, one flagged branch, one revert.
