import type { Ecr } from "../data/types";

export const pct = (x: number, d = 0) => `${(x * 100).toFixed(d)}%`;
export const pts = (a: number, b: number) => {
  const v = Math.round(a * 100) - Math.round(b * 100); // from the rounded shares, so they agree
  return `${v > 0 ? "+" : v < 0 ? "−" : "±"}${Math.abs(v)} pts`;
};
export const num = (x: number) => x.toLocaleString("en-US");
export const usd = (x: number) => `$${Math.round(x).toLocaleString("en-US")}`;

/** "12,345.67 USD", or "…  KRW*" when the currency is inferred. */
export function money(e: Ecr | undefined): string {
  if (!e) return "—";
  const v = e.cost_local.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${v} ${e.currency}${e.currency === "USD" ? "" : "*"}`;
}

export function yearsBetween(a: string, b: string): number {
  return (Date.parse(b) - Date.parse(a)) / (365.25 * 864e5);
}
