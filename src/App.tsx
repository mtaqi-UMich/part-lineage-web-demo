import { useEffect, useRef, useState } from "react";
import { loadDb, type Db } from "./data/db";
import { Sidebar } from "./components/Sidebar";
import { TABS, useUrlState, type TabId } from "./lib/url";
import { PartSearch } from "./tabs/PartSearch";
import { Families } from "./tabs/Families";
import { Branches } from "./tabs/Branches";
import { Paretos } from "./tabs/Paretos";
import { DataQuality } from "./tabs/DataQuality";

export const BANNER = "Demo with made-up data. Not GM data. Built by the IOE 424 team for GM PPCO.";

export default function App() {
  const [st, nav] = useUrlState();
  const [db, setDb] = useState<Db | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [drawer, setDrawer] = useState(false);
  const menuBtn = useRef<HTMLButtonElement>(null);

  const header = useRef<HTMLElement>(null);
  useEffect(() => {
    loadDb().then(setDb).catch((e) => setErr(String(e)));
  }, []);
  useEffect(() => {
    const el = header.current;
    if (!el) return;
    const ro = new ResizeObserver(() => document.documentElement.style.setProperty("--head", `${el.offsetHeight}px`));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    window.scrollTo({ top: 0 });
    document.getElementById(`tab-${st.tab}`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [st.tab, st.q]);
  useEffect(() => {
    const t = TABS.find((x) => x.id === st.tab)!.label;
    document.title = `${st.tab === "search" && st.q ? st.q + " · " : ""}${t} · Part Lineage (demo, made-up data)`;
  }, [st.tab, st.q]);
  useEffect(() => {
    if (!drawer) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [drawer]);
  const close = () => {
    setDrawer(false);
    menuBtn.current?.focus({ preventScroll: true });
  };
  const go = (id: TabId) => nav({ tab: id }, true);

  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="top" ref={header}>
        <div className="banner" role="note">{BANNER}</div>
        <div className="bar">
          <button ref={menuBtn} type="button" className="menu" aria-label="Open search and settings" aria-expanded={drawer} aria-controls="sidebar" onClick={() => setDrawer(true)}>
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" strokeWidth="1.8" /></svg>
          </button>
          <span className="brand">Part Lineage</span>
          <div className="tabs" role="tablist" aria-label="Views">
            {TABS.map((t) => (
              <button key={t.id} type="button" role="tab" id={`tab-${t.id}`} aria-selected={st.tab === t.id} aria-controls="main" className={st.tab === t.id ? "on" : ""} onClick={() => go(t.id)}>
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </header>
      <div className="layout">
        <aside id="sidebar" className={drawer ? "open" : ""} aria-label="Search and settings">
          <Sidebar db={db} st={st} nav={nav} close={close} />
        </aside>
        {drawer && <div className="scrim" onClick={close} aria-hidden="true" />}
        <main id="main" tabIndex={-1}>
          <div role="tabpanel" aria-labelledby={`tab-${st.tab}`}>
          {err ? (
            <p className="muted">Could not load the demo data ({err}).</p>
          ) : !db ? (
            <p className="muted">Loading made-up data…</p>
          ) : st.tab === "search" ? (
            <PartSearch db={db} st={st} nav={nav} />
          ) : st.tab === "families" ? (
            <Families db={db} st={st} nav={nav} />
          ) : st.tab === "branches" ? (
            <Branches db={db} st={st} nav={nav} />
          ) : st.tab === "paretos" ? (
            <Paretos db={db} st={st} nav={nav} />
          ) : (
            <DataQuality db={db} hide={st.present} />
          )}
          </div>
        </main>
      </div>
    </>
  );
}
