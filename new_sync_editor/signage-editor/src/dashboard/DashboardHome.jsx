// src/dashboard/DashboardHome.jsx — overview: summary cards + all-screens tiles
import { api } from "../api/client.js";
import { card, useAsync, syncState, SYNC_META } from "./dashboardUI.js";

const MI = ({ name, size = 18, color, style }) => (
  <span className="material-symbols-outlined" style={{ fontSize: size, color: color || "inherit", ...style }}>{name}</span>
);

function StatCard({ icon, label, value, sub, badge, accent }) {
  return (
    <div style={{ ...card, marginBottom: 0, padding: 18, display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ width: 40, height: 40, borderRadius: 11, background: "var(--accent-soft)", display: "grid", placeItems: "center" }}>
          <MI name={icon} size={22} color="var(--accent)" />
        </div>
        {badge && (
          <span style={{ fontSize: 11.5, fontWeight: 700, color: "var(--success)", background: "rgba(22,163,74,.12)", padding: "3px 9px", borderRadius: 999 }}>{badge}</span>
        )}
      </div>
      <div>
        <div style={{ fontSize: 12.5, color: "var(--text2)", fontWeight: 600 }}>{label}</div>
        <div style={{ fontFamily: "var(--font-display)", fontSize: 30, fontWeight: 700, lineHeight: 1.1, color: accent ? "var(--accent)" : "var(--text)" }}>
          {value}{sub && <span style={{ fontSize: 14, color: "var(--text3)", fontWeight: 500 }}> {sub}</span>}
        </div>
      </div>
    </div>
  );
}

export default function DashboardHome({ onOpenEditor, onStartSetup }) {
  const { data: devices } = useAsync(() => api.listDevices(), []);
  const { data: bundles } = useAsync(() => api.listBundles(), []);
  const { data: playlists } = useAsync(() => api.listPlaylists(), []);
  const { data: groups } = useAsync(() => api.listGroups(), []);

  const devs = devices || [];
  const online = devs.filter((d) => d.online).length;
  const pct = devs.length ? Math.round((online / devs.length) * 100) : 0;
  const plName = (id) => (playlists || []).find((p) => p.id === id)?.name;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
      {/* summary */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 16 }}>
        <StatCard icon="monitor" label="Active Screens" value={online} sub={`/ ${devs.length} total`}
          badge={devs.length ? `${pct}% Online` : null} accent />
        <StatCard icon="palette" label="Designs" value={(bundles || []).length} />
        <StatCard icon="playlist_play" label="Playlists" value={(playlists || []).length} />
        <StatCard icon="group_work" label="Groups" value={(groups || []).length} />
      </div>

      {/* quick tools */}
      <div style={{ ...card, marginBottom: 0, display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
        <div style={{ fontWeight: 700, fontFamily: "var(--font-display)", marginRight: "auto" }}>Quick actions</div>
        <button onClick={onStartSetup} style={{ ...qt }}><MI name="add_to_queue" size={18} color="var(--accent)" /> Pair a screen</button>
        <button onClick={onOpenEditor} style={{ ...qt }}><MI name="brush" size={18} color="var(--accent)" /> Create a design</button>
      </div>

      {/* all screens */}
      <div>
        <div style={{ fontFamily: "var(--font-display)", fontSize: 20, fontWeight: 700, marginBottom: 12 }}>All screens</div>
        {devs.length === 0 ? (
          <div style={{ ...card, marginBottom: 0, textAlign: "center", padding: 40, color: "var(--text3)" }}>
            <MI name="cast" size={34} color="var(--text3)" />
            <div style={{ marginTop: 8, fontWeight: 600, color: "var(--text2)" }}>No screens yet</div>
            <div style={{ fontSize: 13, marginTop: 4 }}>Pair your first display to get started.</div>
            <button onClick={onStartSetup} style={{ ...qt, marginTop: 14, justifyContent: "center" }}><MI name="add" size={18} color="var(--accent)" /> Pair a screen</button>
          </div>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(260px,1fr))", gap: 16 }}>
            {devs.map((d) => (
              <div key={d.id} style={{ ...card, marginBottom: 0, padding: 0, overflow: "hidden" }}>
                <div style={{ height: 130, background: "var(--bg3)", display: "grid", placeItems: "center", position: "relative" }}>
                  <MI name={d.online ? "desktop_windows" : "desktop_access_disabled"} size={40} color="var(--text3)" />
                  <span style={{ position: "absolute", top: 10, left: 10, display: "inline-flex", alignItems: "center", gap: 6, background: "var(--bg2)", padding: "4px 10px", borderRadius: 999, fontSize: 11.5, fontWeight: 700 }}>
                    <span style={{ width: 8, height: 8, borderRadius: 999, background: d.online ? "var(--success)" : "var(--danger)" }} />
                    {d.online ? "Online" : "Offline"}
                  </span>
                </div>
                <div style={{ padding: 14 }}>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>{d.name || `Screen #${d.id}`}</div>
                  <div style={{ fontSize: 12.5, color: "var(--text2)", marginTop: 3 }}>
                    {plName(d.playlist_id) ? <>Playing: <span style={{ color: "var(--accent)", fontWeight: 600 }}>{plName(d.playlist_id)}</span></> : "No playlist assigned"}
                  </div>
                  {(() => { const st = syncState(d); if (st === "offline" || st === "idle") return null; const m = SYNC_META[st]; return (
                    <div style={{ marginTop: 8, fontSize: 11.5, fontWeight: 600, color: m.color, display: "inline-flex", alignItems: "center", gap: 4 }}>
                      <MI name={m.icon} size={14} /> {m.label}
                    </div>
                  ); })()}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

const qt = {
  display: "inline-flex", alignItems: "center", gap: 8, padding: "10px 16px",
  borderRadius: 11, border: "1px solid var(--border2)", background: "var(--bg2)",
  color: "var(--text)", fontWeight: 600, fontSize: 13.5, cursor: "pointer",
};
