import { useMemo, useState, type ReactNode } from "react";

export interface Col<T> {
  key: string;
  label: string;
  value?: (r: T) => string | number | null | undefined; // sort value (and text when no render)
  render?: (r: T) => ReactNode;
  align?: "right";
  mono?: boolean;
  wrap?: boolean;
}

/** Sortable table: sticky header, scrolls inside its own box, optional clickable rows. */
export function DataTable<T>(props: {
  cols: Col<T>[];
  rows: T[];
  rowKey: (r: T) => string;
  onRowClick?: (r: T) => void;
  selected?: string;
  maxHeight?: number;
  label: string;
  initialSort?: { key: string; dir: 1 | -1 };
}) {
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(props.initialSort ?? null);
  const rows = useMemo(() => {
    if (!sort) return props.rows;
    const col = props.cols.find((c) => c.key === sort.key);
    if (!col) return props.rows;
    const val = col.value ?? ((r: T) => (r as Record<string, unknown>)[col.key] as string | number);
    return [...props.rows].sort((a, b) => {
      const x = val(a), y = val(b);
      if (x == null && y == null) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y))) * sort.dir;
    });
  }, [props.rows, props.cols, sort]);

  const click = (key: string) =>
    setSort((s) => (s?.key === key ? (s.dir === 1 ? { key, dir: -1 } : null) : { key, dir: 1 }));

  return (
    <div className="table-box" style={{ maxHeight: props.maxHeight ?? 420 }} role="region" aria-label={props.label} tabIndex={0}>
      <table className="grid">
        <thead>
          <tr>
            {props.cols.map((c) => (
              <th key={c.key} className={c.align === "right" ? "r" : ""} aria-sort={sort?.key === c.key ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
                <button type="button" onClick={() => click(c.key)}>
                  {c.label}
                  <span className="sort" aria-hidden="true">{sort?.key === c.key ? (sort.dir === 1 ? "▲" : "▼") : ""}</span>
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const k = props.rowKey(r);
            return (
              <tr
                key={k}
                className={`${props.onRowClick ? "click" : ""} ${props.selected === k ? "sel" : ""}`}
                onClick={props.onRowClick ? () => props.onRowClick!(r) : undefined}
                onKeyDown={props.onRowClick ? (e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), props.onRowClick!(r)) : undefined}
                tabIndex={props.onRowClick ? 0 : undefined}
              >
                {props.cols.map((c) => {
                  const v = c.render ? c.render(r) : (c.value ? c.value(r) : (r as Record<string, unknown>)[c.key]) as ReactNode;
                  return (
                    <td key={c.key} className={`${c.align === "right" ? "r" : ""} ${c.mono ? "m" : ""} ${c.wrap ? "w" : ""}`}>
                      {v === null || v === undefined || v === "" ? <span className="muted">—</span> : v}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
      {!rows.length && <p className="muted" style={{ padding: ".6rem" }}>No rows.</p>}
    </div>
  );
}
