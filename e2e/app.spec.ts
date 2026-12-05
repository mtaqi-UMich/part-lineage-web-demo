import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { expand } from "../src/data/db";
import type { ParetoRow, Table } from "../src/data/types";
import { paretoView } from "../src/lib/pareto";

const core = JSON.parse(readFileSync(new URL("../public/data/core.json", import.meta.url), "utf8"));
const SHOW = core.meta.showcase.label as string;
const BANNER = "Demo with made-up data. Not GM data. Built by the IOE 424 team for GM PPCO.";
const TABS = [
  ["search", `?q=${SHOW}`, "Chain"],
  ["families", "?tab=families", "families, longest first"],
  ["branches", "?tab=branches", "parts that branch"],
  ["paretos", "?tab=paretos", "categories make up 80%"],
  ["quality", "?tab=quality", "Quarantined rows"],
] as const;

async function ready(page: Page) {
  await expect(page.getByText("Loading")).toHaveCount(0, { timeout: 15_000 });
}
const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1000) < 900;
async function openMenu(page: Page) {
  if (isPhone(page)) await page.getByRole("button", { name: "Open search and settings" }).click();
}

for (const [id, q, text] of TABS) {
  test(`tab ${id} renders, banner visible, no sideways overflow`, async ({ page }) => {
    await page.goto(`/${q}`);
    await ready(page);
    await expect(page.getByText(text, { exact: false }).first()).toBeVisible();
    await expect(page.getByRole("tab", { selected: true })).toHaveAttribute("id", `tab-${id}`);
    await expect(page.getByRole("note").filter({ hasText: BANNER })).toBeInViewport();
    await page.mouse.wheel(0, 3000);
    await expect(page.getByRole("note").filter({ hasText: BANNER })).toBeInViewport();
    const ov = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(ov).toBeLessThanOrEqual(0);
  });

  test(`Presentation mode hides every DEMO- number on ${id}`, async ({ page }) => {
    await page.goto(`/${q}${q.includes("?") ? "&" : "?"}present=1&branches=1`);
    await ready(page);
    if (id === "search") await page.getByRole("button", { name: "Expand all" }).click();
    if (id === "paretos") await page.getByText("More detail").click();
    const body = await page.evaluate(() => document.body.innerText);
    expect(body).not.toMatch(/DEMO-\d/);
    // and without Presentation mode, part numbers do show
    await openMenu(page);
    await page.getByText("Presentation mode").click();
    await expect.poll(() => page.evaluate(() => /DEMO-\d/.test(document.body.innerText))).toBe(true);
  });
}

test("QR deep link opens the showcase part with RUSHED, quick fix, revert and flagged branch", async ({ page }) => {
  await page.goto(`/?q=${SHOW}&present=1`);
  await ready(page);
  await expect(page.locator("h1.pl-pn")).toHaveText(SHOW);
  await expect(page.locator(".rushed").first()).toBeVisible();
  await expect(page.locator(".chip", { hasText: "quick fix" })).toBeVisible();
  await expect(page.locator("tr.rev")).toHaveCount(1);
  await expect(page.locator(".pl-notes")).toContainText("possible recording error");
  await openMenu(page);
  await expect(page.getByRole("switch", { name: "Presentation mode" })).toBeChecked();
  await expect(page.getByRole("switch", { name: "Show side branches" })).not.toBeChecked();
});

test("deep link with side branches draws the whole family", async ({ page }) => {
  await page.goto(`/?q=${SHOW}&present=1&branches=1`);
  await ready(page);
  const size = core.families.rows.find((r: unknown[]) => r[0] === core.meta.showcase.family)[2];
  await expect(page.locator("g.node")).toHaveCount(size);
  await expect(page.locator(".pl-notes")).toContainText("Flagged links are dashed");
});

test("Paretos deep link sets dimension and unit; header k is right; CSV downloads", async ({ page }) => {
  await page.goto("/?tab=paretos&dim=new_category&unit=Family");
  await ready(page);
  await expect(page.getByLabel("Dimension")).toHaveValue("new_category");
  await expect(page.getByRole("radio", { name: "Family" })).toBeChecked();
  const a = await (await page.request.get("/data/analytics.json")).json();
  const v = paretoView(expand<ParetoRow>(a.pareto as Table), { dim: "new_category", unit: "Family", metric: "Cost share", scope: "ITIS", subset: "", bars: 12 });
  await expect(page.getByTestId("pareto-head")).toContainText(`${v.k} of ${v.n} categories make up 80% of the cost`);
  await page.getByRole("radio", { name: "Count share" }).check({ force: true });
  await expect(page).toHaveURL(/metric=Count/);
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download CSV" }).click()]);
  expect(dl.suggestedFilename()).toBe("pareto_new_category_family.csv");
  await page.getByText("More detail").click();
  await expect(page.getByRole("img", { name: /Transition matrix/ })).toBeVisible();
});

test("search, Similar parts picker, back button", async ({ page }) => {
  await page.goto("/");
  await ready(page);
  await expect(page.getByText("Enter a part number in the sidebar")).toBeVisible();
  await openMenu(page);
  await page.getByLabel("Search", { exact: true }).fill("bracket bumper");
  await page.getByLabel("Search", { exact: true }).press("Enter");
  await expect(page.getByText("No part matches")).toBeVisible();
  const opt = await page.locator("#similar option").nth(1).getAttribute("value");
  await page.locator("#similar").selectOption(opt!);
  await expect(page.locator("h1.pl-pn")).toContainText(opt!);
  await page.goBack();
  await expect(page.getByText("No part matches")).toBeVisible();
  await openMenu(page);
  await page.getByLabel("Search", { exact: true }).fill("nothing-like-this");
  await page.getByLabel("Search", { exact: true }).press("Enter");
  await expect(page.getByText("No part matches")).toContainText("nothing-like-this");
});

test("families slider and row click open Part search; Expand/Collapse all", async ({ page }) => {
  await page.goto("/?tab=families");
  await ready(page);
  const cap = page.getByText(/families, longest first/);
  const before = await cap.innerText();
  await page.getByLabel(/Minimum changes in family/).fill("5");
  await expect(cap).not.toHaveText(before);
  await expect(page).toHaveURL(/minchg=5/);
  await page.locator("table.grid tbody tr").first().click();
  await expect(page.getByRole("tab", { selected: true })).toHaveAttribute("id", "tab-search");
  await page.getByRole("button", { name: "Expand all" }).click();
  await expect(page.locator("details.expander[open]")).toHaveCount(await page.locator("details.expander").count());
  await expect(page.locator("mark").first()).toBeVisible();
  await page.getByRole("button", { name: "Collapse all" }).click();
  await expect(page.locator("details.expander[open]")).toHaveCount(0);
  await page.goBack();
  await expect(page.getByRole("tab", { selected: true })).toHaveAttribute("id", "tab-families");
});

test("branches: select a part, open it in Part search with side branches on", async ({ page }) => {
  await page.goto("/?tab=branches&present=1");
  await ready(page);
  await page.locator("table.grid tbody tr").nth(2).click();
  await expect(page).toHaveURL(/br=P-/);
  await page.getByRole("button", { name: "Open this part in Part search" }).click();
  await expect(page).toHaveURL(/branches=1/);
  await expect(page.locator("h1.pl-pn")).toBeVisible();
});

test("watch list row opens Part search", async ({ page }) => {
  await page.goto("/?tab=paretos");
  await ready(page);
  await page.getByRole("region", { name: "Watch list" }).locator("tbody tr").first().click();
  await expect(page.getByRole("tab", { selected: true })).toHaveAttribute("id", "tab-search");
  await expect(page.locator("h1.pl-pn")).toBeVisible();
});
