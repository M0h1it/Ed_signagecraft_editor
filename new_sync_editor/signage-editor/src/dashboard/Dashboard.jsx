// src/dashboard/Dashboard.jsx — sidebar shell: Dashboard, Screens, Library, Playlists, Groups
import { useState } from "react";
import { clearToken } from "../api/client.js";
import DashboardHome from "./DashboardHome.jsx";
import ScreensTab from "./ScreensTab.jsx";
import Library from "./Library.jsx";
import PlaylistsTab from "./PlaylistsTab.jsx";
import GroupsTab from "./GroupsTab.jsx";
import Onboarding from "./Onboarding.jsx";
import HelpGuide from "../ui/HelpGuide.jsx";

const TABS = [
  { id: "Dashboard", icon: "space_dashboard" },
  { id: "Screens", icon: "monitor" },
  { id: "Library", icon: "collections_bookmark" },
  { id: "Playlists", icon: "playlist_play" },
  { id: "Groups", icon: "group_work" },
];
const isNarrow = () => typeof window !== "undefined" && window.innerWidth <= 900;

export default function Dashboard({ onOpenEditor, onLogout }) {
  const [tab, setTab] = useState("Dashboard");
  const [help, setHelp] = useState(false);
  const [open, setOpen] = useState(() => !isNarrow());
  const [setup, setSetup] = useState(false);
  const pick = (id) => { setTab(id); if (isNarrow()) setOpen(false); };

  if (setup) return <Onboarding onExit={() => setSetup(false)} onOpenEditor={onOpenEditor} />;

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: "var(--bg)", color: "var(--text)" }}>
      <aside className={`side ${open ? "open" : "closed"}`}>
        <div className="side-brand">
          <span className="material-symbols-outlined" style={{ color: "var(--accent)", fontSize: 26 }}>hub</span>
          <span className="side-brand-text" style={{ lineHeight: 1.1 }}>Signage<span style={{ color: "var(--accent)" }}>Craft</span>
            <span style={{ display: "block", fontSize: 10, letterSpacing: ".08em", color: "var(--text3)", fontWeight: 600, fontFamily: "var(--font-body)" }}>MANAGEMENT CONSOLE</span>
          </span>
        </div>
        <nav className="side-nav">
          {TABS.map((t) => (
            <button key={t.id} className={`side-item ${tab === t.id ? "active" : ""}`} onClick={() => pick(t.id)}>
              <span className="material-symbols-outlined" style={{ fontSize: 20 }}>{t.icon}</span>
              <span className="side-item-text">{t.id}</span>
            </button>
          ))}
        </nav>
      </aside>
      <div className={`side-backdrop ${open ? "show" : ""}`} onClick={() => setOpen(false)} />

      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
        <header className="top">
          <button className="menu-btn" onClick={() => setOpen((v) => !v)} title="Toggle menu" aria-label="Toggle menu">
            <span className="material-symbols-outlined" style={{ fontSize: 22 }}>{open ? "menu_open" : "menu"}</span>
          </button>
          <div style={{ fontFamily: "var(--font-display)", fontSize: 20, fontWeight: 700, color: "var(--accent)", marginLeft: 6 }}>{tab}</div>
          <div style={{ marginLeft: "auto", display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end" }}>
            <button className="top-btn" onClick={() => setHelp(true)} title="Guidelines"
              style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "9px 14px", background: "var(--bg2)", color: "var(--text)", border: "1px solid var(--border2)", borderRadius: 10, fontWeight: 600, fontSize: 13.5, cursor: "pointer" }}>
              <span className="material-symbols-outlined" style={{ fontSize: 18, color: "var(--accent)" }}>help</span>
              <span className="top-btn-text">Help</span>
            </button>
            <button onClick={onOpenEditor}
              style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "9px 16px", background: "var(--accent)", color: "var(--on-accent)", border: "none", borderRadius: 10, fontWeight: 700, fontSize: 13.5, cursor: "pointer", boxShadow: "var(--shadow)" }}>
              <span className="material-symbols-outlined" style={{ fontSize: 18 }}>add</span> Create
            </button>
            <button className="top-btn" onClick={() => { clearToken(); onLogout(); }}
              style={{ padding: "9px 16px", background: "var(--bg2)", color: "var(--text2)", border: "1px solid var(--border2)", borderRadius: 10, cursor: "pointer", fontSize: 13.5, fontWeight: 600 }}>
              <span className="top-btn-text">Sign out</span>
              <span className="material-symbols-outlined top-btn-icon" style={{ fontSize: 18, display: "none" }}>logout</span>
            </button>
          </div>
        </header>

        <main className="dash-main">
          {tab === "Dashboard" && <DashboardHome onOpenEditor={onOpenEditor} onStartSetup={() => setSetup(true)} />}
          {tab === "Screens" && <ScreensTab />}
          {tab === "Library" && <Library onOpenEditor={onOpenEditor} />}
          {tab === "Playlists" && <PlaylistsTab />}
          {tab === "Groups" && <GroupsTab />}
        </main>
      </div>

      {help && <HelpGuide onClose={() => setHelp(false)} />}
    </div>
  );
}
