import { chromium } from "@playwright/test";
// Screenshots of every tab at phone (390x844) and desktop (1440x900) size: npm run build && npx vite preview, then
// node scripts/screenshots.mjs [base-url]   -> docs/screenshots/
const BASE = process.argv[2] ?? "http://localhost:4173";
const b = await chromium.launch();
const S = "P-000010";
const views = [
  ["1_part_search", `/?q=${S}&present=1`],
  ["2_families", "/?tab=families&present=1"],
  ["3_branches", "/?tab=branches&br=P-000798&present=1"],
  ["4_paretos", "/?tab=paretos&dim=new_category&present=1"],
  ["5_data_quality", "/?tab=quality&present=1"],
];
for (const [size, w, h] of [["phone", 390, 844], ["desktop", 1440, 900]]) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: size === "phone" ? 2 : 1 });
  for (const [n, u] of views) {
    await p.goto(BASE + u, { waitUntil: "networkidle" });
    await p.waitForTimeout(300);
    await p.screenshot({ path: `docs/screenshots/${size}_${n}.png`, fullPage: size === "desktop" ? false : false });
  }
  if (size === "phone") {
    await p.goto(`${BASE}/?q=${S}&present=1`, { waitUntil: "networkidle" });
    await p.getByRole("button", { name: "Open search and settings" }).click();
    await p.waitForTimeout(300);
    await p.screenshot({ path: "docs/screenshots/phone_0_drawer.png" });
    await p.goto(`${BASE}/?q=${S}&present=1`, { waitUntil: "networkidle" });
    await p.evaluate(() => document.querySelector(".pl-sec:nth-of-type(1)") && window.scrollTo(0, document.querySelectorAll(".pl-sec")[1].getBoundingClientRect().top + scrollY - 90));
    await p.waitForTimeout(200);
    await p.screenshot({ path: "docs/screenshots/phone_1b_chain.png" });
    await p.getByRole("button", { name: "Expand all" }).click();
    await p.locator("details.expander").nth(7).scrollIntoViewIfNeeded();
    await p.evaluate(() => window.scrollBy(0, -60));
    await p.screenshot({ path: "docs/screenshots/phone_1c_ecr_details.png" });
  }
  await p.close();
}
await b.close();
