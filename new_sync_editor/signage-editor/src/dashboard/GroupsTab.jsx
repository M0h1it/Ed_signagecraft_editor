// src/dashboard/GroupsTab.jsx — per-group Re-sync + Update, global actions
import { useState, useEffect, useRef } from "react";
import { api } from "../api/client.js";
import { card, btnSm, btnPrimary, btnDanger, sel, sectionLabel, Empty, useAsync, confirmDelete } from "./dashboardUI.js";
import { toast } from "../ui/alerts.jsx";

const MI = ({ name, size = 18, color, style }) => (
  <span className="material-symbols-outlined" style={{ fontSize: size, color: color || "inherit", ...style }}>{name}</span>
);

export default function GroupsTab() {
  const { data: groups, reload } = useAsync(() => api.listGroups(), []);
  const { data: playlists } = useAsync(() => api.listPlaylists(), []);
  const { data: devices } = useAsync(() => api.listDevices(), []);
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState({});
  const nameRef = useRef(null);

  const [rows, setRows] = useState([]);
  useEffect(() => { if (groups) setRows(groups); }, [groups]);
  const patchLocal = (id, fields) => setRows((rs) => rs.map((g) => (g.id === id ? { ...g, ...fields } : g)));

  async function create() {
    if (!name.trim()) return;
    try { await api.createGroup(name.trim()); setName(""); reload(); toast.success("Group created"); }
    catch (e) { toast.error("Create failed", e.message); }
  }
  const assign = async (id, v) => { patchLocal(id, { playlist_id: v || null }); await api.updateGroup(id, { playlist_id: v || null }); reload(); };
  const setFit = async (id, fit) => { patchLocal(id, { fit_mode: fit }); await api.updateGroup(id, { fit }); reload(); };
  async function del(g) {
    if (!(await confirmDelete(`group "${g.name}"`))) return;
    try { await api.deleteGroup(g.id); reload(); toast.success("Group deleted"); }
    catch (e) { toast.error("Delete failed", e.message); }
  }
  async function resync(g) { try { await api.resyncGroup(g.id); toast.success("Re-synced", `"${g.name}" — screens restart together on next poll.`); } catch (e) { toast.error("Re-sync failed", e.message); } }
  async function update(g) { try { await api.updateGroupNow(g.id); toast.success("Update sent", `"${g.name}" reloads + re-syncs on next poll.`); } catch (e) { toast.error("Update failed", e.message); } }
  async function resyncAll() { try { await api.resyncAll(); toast.success("All groups re-synced"); } catch (e) { toast.error("Re-sync failed", e.message); } }
  async function updateAll() { try { await api.updateAll(); toast.success("Update sent", "All screens update + re-sync."); } catch (e) { toast.error("Update failed", e.message); } }

  const membersOf = (g) => Array.isArray(devices) ? devices.filter((d) => (d.group_id ?? d.groupId) === g.id) : null;
  const memberCount = (g) => {
    const m = membersOf(g);
    if (m) return m.length;
    return g.device_count ?? g.screen_count ?? (Array.isArray(g.devices) ? g.devices.length : null);
  };
  const groupDot = (g) => {
    const m = membersOf(g);
    if (!m || m.length === 0) return "var(--text3)";
    const online = m.filter((d) => d.online).length;
    if (online === m.length) return "#16a34a";
    if (online === 0) return "var(--danger)";
    return "#f59e0b";
  };
  const wallGrid = (g) => { const m = membersOf(g); const w = m && m.find((d) => d.tile_cols); return w ? { rows: w.tile_rows, cols: w.tile_cols } : null; };
  const activeCount = Array.isArray(devices) ? devices.filter((d) => d.online).length : null;

  const fieldLabel = { fontSize: 11, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--text3)", marginBottom: 7 };
  const selectWrap = { position: "relative" };
  const selectFull = { width: "100%", appearance: "none", WebkitAppearance: "none", padding: "12px 38px 12px 14px", background: "var(--bg2)", border: "1px solid var(--border2)", borderRadius: 10, fontSize: 14, color: "var(--text)", cursor: "pointer", fontFamily: "var(--font-body)" };
  const chevron = { position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", color: "var(--text3)", pointerEvents: "none" };

  const shown = rows.filter((g) => g.name.toLowerCase().includes(query.toLowerCase().trim()));

  return (
    <div>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16, marginBottom: 18, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontFamily: "var(--font-display)", fontSize: 24, fontWeight: 700 }}>Screen Groups</div>
          <div style={{ fontSize: 13.5, color: "var(--text2)", marginTop: 2 }}>Manage and synchronize network-wide signage clusters.</div>
        </div>
        <div style={{ position: "relative", minWidth: 240 }}>
          <MI name="search" size={18} style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--text3)" }} />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search groups…"
            style={{ width: "100%", padding: "10px 14px 10px 38px", background: "var(--bg2)", border: "1px solid var(--border2)", borderRadius: 999, fontSize: 13.5, color: "var(--text)", outline: "none" }} />
        </div>
      </div>

      {/* Global Action */}
      <div style={{ ...card, display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
        <span style={{ width: 48, height: 48, borderRadius: 12, background: "var(--accent)", display: "grid", placeItems: "center" }}>
          <MI name="desktop_windows" size={24} color="var(--on-accent)" />
        </span>
        <div style={{ flex: 1, minWidth: 160 }}>
          <div style={sectionLabel}>Global Action</div>
          <div style={{ fontSize: 16, fontWeight: 800, marginTop: 2 }}>
            All Screens{activeCount != null ? ` (${activeCount} Active)` : ""}
          </div>
        </div>
        <button style={{ ...btnSm, display: "inline-flex", alignItems: "center", gap: 7 }} onClick={resyncAll}><MI name="sync" size={17} /> Re-sync All</button>
        <button style={{ ...btnPrimary, display: "inline-flex", alignItems: "center", gap: 7 }} onClick={updateAll}><MI name="system_update_alt" size={17} /> Update all</button>
      </div>

      {/* New group */}
      <div style={{ ...card, display: "flex", gap: 10 }}>
        <input ref={nameRef} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && create()} placeholder="Enter new group name…" style={{ ...sel, flex: 1 }} />
        <button style={{ ...btnPrimary, display: "inline-flex", alignItems: "center", gap: 8 }} onClick={create}><MI name="add_circle" size={18} /> New Group</button>
      </div>

      {/* Cards grid */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 360px), 1fr))", gap: 18, marginTop: 4 }}>
        {shown.map((g) => {
          const n = memberCount(g);
          return (
            <div key={g.id} style={{ ...card, margin: 0, padding: 22 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 18 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                  <span style={{ width: 10, height: 10, borderRadius: "50%", background: groupDot(g), flexShrink: 0 }} />
                  <strong style={{ fontFamily: "var(--font-display)", fontSize: 17, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{g.name}</strong>
                  {wallGrid(g) && <span style={{ fontSize: 10, fontWeight: 800, color: "var(--accent)", background: "var(--accent-soft)", borderRadius: 999, padding: "3px 9px", flexShrink: 0, letterSpacing: ".03em" }}>{wallGrid(g).rows}×{wallGrid(g).cols} WALL</span>}
                </div>
                {n != null && (
                  <button onClick={() => setOpen((o) => ({ ...o, [g.id]: !o[g.id] }))}
                    style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, fontWeight: 700, color: "var(--text2)", letterSpacing: "0.05em", background: "var(--bg3)", border: "none", borderRadius: 999, padding: "4px 8px 4px 10px", flexShrink: 0, cursor: "pointer" }}
                    title="Show devices">
                    {n} SCREEN{n === 1 ? "" : "S"}
                    <MI name={open[g.id] ? "expand_less" : "expand_more"} size={16} color="var(--text3)" />
                  </button>
                )}
              </div>

              {open[g.id] && (
                <div style={{ marginBottom: 16, background: "var(--bg3)", borderRadius: 12, padding: "8px 6px", maxHeight: 220, overflowY: "auto" }}>
                  {(() => {
                    const m = membersOf(g);
                    if (!m) return <div style={{ fontSize: 12.5, color: "var(--text3)", padding: "8px 10px" }}>Loading devices…</div>;
                    if (m.length === 0) return <div style={{ fontSize: 12.5, color: "var(--text3)", padding: "8px 10px" }}>No devices in this group yet.</div>;
                    return m.map((d) => (
                      <div key={d.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 10px", borderRadius: 8 }}>
                        <span style={{ width: 8, height: 8, borderRadius: "50%", background: d.online ? "#16a34a" : "var(--danger)", flexShrink: 0 }} />
                        <span style={{ flex: 1, fontSize: 13, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{d.name || `Screen ${d.id}`}</span>
                        {d.tile_cols != null && <span style={{ fontSize: 10, fontWeight: 700, color: "var(--accent)", background: "var(--accent-soft)", borderRadius: 6, padding: "2px 6px" }}>R{(d.tile_row ?? 0) + 1}·C{(d.tile_col ?? 0) + 1}</span>}
                        <span style={{ fontSize: 11, fontWeight: 600, color: d.online ? "var(--success)" : "var(--danger)" }}>{d.online ? "online" : "offline"}</span>
                      </div>
                    ));
                  })()}
                </div>
              )}

              <div style={{ marginBottom: 16 }}>
                <div style={fieldLabel}>Active Playlist</div>
                <div style={selectWrap}>
                  <select style={selectFull} value={g.playlist_id || ""} onChange={(e) => assign(g.id, e.target.value)}>
                    <option value="">— none —</option>
                    <optgroup label="Single screen">
                      {(playlists || []).filter((p) => p.screen_type !== "video_wall").map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </optgroup>
                    <optgroup label="Video wall">
                      {(playlists || []).filter((p) => p.screen_type === "video_wall").map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </optgroup>
                  </select>
                  <MI name="expand_more" size={18} style={chevron} />
                </div>
              </div>

              <div style={{ marginBottom: 18 }}>
                <div style={fieldLabel}>Content Fill</div>
                <div style={selectWrap}>
                  <select style={selectFull} value={g.fit_mode || "cover"} onChange={(e) => setFit(g.id, e.target.value)}>
                    <option value="cover">Aspect Fill (Cover)</option>
                    <option value="contain">Aspect Fit (Contain)</option>
                    <option value="fill">Stretch to Fill</option>
                  </select>
                  <MI name="fit_screen" size={18} style={chevron} />
                </div>
              </div>

              <div style={{ borderTop: "1px solid var(--border)", margin: "0 -22px 16px" }} />

              <div style={{ display: "flex", gap: 10 }}>
                <button style={{ ...btnPrimary, flex: 1, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6 }} onClick={() => update(g)}>Update</button>
                <button style={{ ...btnSm, flex: 1, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6 }} onClick={() => resync(g)}>Re-sync</button>
                <button style={btnDanger} onClick={() => del(g)} title="Delete"><MI name="delete" size={16} /></button>
              </div>
            </div>
          );
        })}
      </div>

      {rows.length > 0 && shown.length === 0 && <Empty icon="search_off" text="No groups match your search." />}
    </div>
  );
}
