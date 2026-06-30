// src/dashboard/ScreensTab.jsx — big tiles, Single / Video Wall, group+grid+position
import { useState, useEffect } from "react";
import { api } from "../api/client.js";
import { card, btnSm, btnPrimary, btnDanger, sel, Empty, useAsync, confirmDelete, promptRename, syncState, SYNC_META } from "./dashboardUI.js";
import { toast } from "../ui/alerts.jsx";

const MI = ({ name, size = 18, color, style }) => (
  <span className="material-symbols-outlined" style={{ fontSize: size, color: color || "inherit", ...style }}>{name}</span>
);
const lbl = { color: "var(--text2)", display: "flex", flexDirection: "column", gap: 4, fontWeight: 600, fontSize: 12 };

// grid of a group derived from its wall members (group grid lives on member tiles)
const gridOf = (devices, gid) => {
  const m = (devices || []).find((d) => String(d.group_id) === String(gid) && d.tile_cols);
  return m ? { cols: m.tile_cols, rows: m.tile_rows } : null;
};

export default function ScreensTab() {
  const { data: devices, reload } = useAsync(() => api.listDevices(), []);
  const { data: playlists } = useAsync(() => api.listPlaylists(), []);
  const { data: groups, reload: reloadG } = useAsync(() => api.listGroups(), []);
  const [code, setCode] = useState("");
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(null);
  const [wallFor, setWallFor] = useState(null); // device being placed on a wall
  useEffect(() => { if (devices) setRows(devices); }, [devices]);
  const patchLocal = (id, f) => setRows((rs) => rs.map((d) => (d.id === id ? { ...d, ...f } : d)));
  useEffect(() => { const t = setInterval(reload, 7000); return () => clearInterval(t); }, []);

  async function pair() {
    if (!code.trim()) return;
    try { await api.pairDevice(code.trim()); setCode(""); reload(); toast.success("Screen paired"); }
    catch (e) { toast.error("Pairing failed", e.message); }
  }
  const isWall = (d) => !!d.tile_cols;
  const setSingle = async (d) => { patchLocal(d.id, { group_id: null, tile_cols: null }); await api.updateDevice(d.id, { group_id: null, tile: null }); reload(); };
  const removeFromWall = async (d) => { patchLocal(d.id, { tile_cols: null }); await api.updateDevice(d.id, { tile: null }); reload(); };
  const assignPlaylist = async (id, v) => { const p = v || null; patchLocal(id, { playlist_id: p }); await api.updateDevice(id, { playlist_id: p, group_id: p ? null : undefined }); reload(); };
  const setFit = async (id, fit) => { patchLocal(id, { fit_mode: fit }); await api.updateDevice(id, { fit }); reload(); };

  const doUpdate = async (d) => { setBusy(d.id + "u"); try { await api.updateDeviceNow(d.id); toast.success("Update sent", "Screen re-downloads on next check."); reload(); } catch (e) { toast.error("Failed", e.message); } setBusy(null); };
  const doResync = async (d) => { setBusy(d.id + "r"); try { await api.resyncDevice(d.id); toast.success("Re-synced"); } catch (e) { toast.error("Failed", e.message); } setBusy(null); };
  async function rename(d) { const n = await promptRename("Rename screen", d.name || ""); if (n) { await api.updateDevice(d.id, { name: n }); reload(); } }
  async function del(d) { if (!(await confirmDelete(`screen "${d.name || d.id}"`))) return; await api.deleteDevice(d.id); reload(); }

  const online = rows.filter((d) => d.online).length;
  const groupName = (id) => (groups || []).find((g) => String(g.id) === String(id))?.name || `group ${id}`;

  return (
    <div>
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginBottom: 18, flexWrap: "wrap", gap: 12 }}>
        <div>
          <div style={{ fontFamily: "var(--font-display)", fontSize: 26, fontWeight: 700 }}>Screen Management</div>
          <div style={{ fontSize: 13.5, color: "var(--text2)", marginTop: 3 }}>Monitor and configure your displays — <span style={{ color: "var(--success)", fontWeight: 700 }}>{online} online</span>, <span style={{ color: "var(--danger)", fontWeight: 700 }}>{rows.length - online} offline</span>.</div>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Pair code"
            onKeyDown={(e) => e.key === "Enter" && pair()} style={{ ...sel, width: 130, letterSpacing: ".12em", fontWeight: 600 }} />
          <button style={btnPrimary} onClick={pair}>Pair</button>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(340px,1fr))", gap: 18 }}>
        {rows.map((d) => {
          const wall = isWall(d);
          const st = syncState(d); const meta = SYNC_META[st];
          return (
            <div key={d.id} style={{ ...card, marginBottom: 0, padding: 0, overflow: "hidden" }}>
              <div style={{ height: 150, background: "var(--bg3)", display: "grid", placeItems: "center", position: "relative" }}>
                <MI name={wall ? "grid_view" : "desktop_windows"} size={44} color="var(--text3)" />
                <span style={{ position: "absolute", top: 12, left: 12, display: "inline-flex", alignItems: "center", gap: 6, background: "var(--bg2)", padding: "5px 11px", borderRadius: 999, fontSize: 11.5, fontWeight: 800, textTransform: "uppercase", letterSpacing: ".04em", color: d.online ? "var(--success)" : "var(--danger)" }}>
                  <span style={{ width: 8, height: 8, borderRadius: 999, background: d.online ? "var(--success)" : "var(--danger)" }} />
                  {d.online ? "Online" : "Offline"}
                </span>
              </div>
              <div style={{ padding: 16 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 16 }}>{d.name || `Screen ${d.id}`}</div>
                    <div style={{ fontSize: 12, color: "var(--text3)", marginTop: 1 }}>ID: SC-{String(d.id).padStart(4, "0")}</div>
                  </div>
                  <div style={{ display: "flex", gap: 6 }}>
                    <button style={{ ...btnSm, padding: "6px 9px" }} onClick={() => rename(d)} title="Rename"><MI name="edit" size={15} /></button>
                    <button style={{ ...btnDanger, padding: "6px 9px" }} onClick={() => del(d)} title="Delete"><MI name="delete" size={15} /></button>
                  </div>
                </div>

                {/* status — offline never shows "updating" */}
                {st !== "idle" && (
                  <div style={{ marginTop: 8, fontSize: 11.5, fontWeight: 700, color: meta.color, display: "inline-flex", alignItems: "center", gap: 5 }}>
                    <MI name={meta.icon} size={15} /> {meta.label}
                  </div>
                )}

                {/* play style: Single / Video Wall */}
                <div style={{ marginTop: 12, display: "flex", border: "1px solid var(--border2)", borderRadius: 10, overflow: "hidden" }}>
                  <button onClick={() => setSingle(d)} style={segBtn(!wall)}>Single</button>
                  <button onClick={() => setWallFor(d)} style={segBtn(wall)}>Video Wall</button>
                </div>

                {/* config */}
                <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 8, fontSize: 13 }}>
                  {!wall && (
                    <>
                      <label style={lbl}>Playlist
                        <select style={sel} value={d.playlist_id || ""} onChange={(e) => assignPlaylist(d.id, e.target.value)}>
                          <option value="">— none —</option>
                          <optgroup label="Single screen">{(playlists || []).filter((p) => p.screen_type !== "video_wall").map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>
                          <optgroup label="Video wall">{(playlists || []).filter((p) => p.screen_type === "video_wall").map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>
                        </select>
                      </label>
                      <label style={lbl}>Fill
                        <select style={sel} value={d.fit_mode || "cover"} onChange={(e) => setFit(d.id, e.target.value)}>
                          <option value="cover">Aspect Fill</option><option value="contain">Aspect Fit</option><option value="fill">Stretch to Fill</option>
                        </select>
                      </label>
                    </>
                  )}
                  {wall && (
                    <div style={{ padding: 12, borderRadius: 10, background: "var(--accent-soft)", border: "1px solid var(--border2)" }}>
                      <div style={{ fontSize: 12.5, fontWeight: 700, color: "var(--accent)", display: "flex", alignItems: "center", gap: 6 }}>
                        <MI name="grid_view" size={16} /> {groupName(d.group_id)} · {d.tile_rows}×{d.tile_cols}
                      </div>
                      <div style={{ fontSize: 12, color: "var(--text2)", marginTop: 4 }}>Position: row {(d.tile_row ?? 0) + 1}, col {(d.tile_col ?? 0) + 1}</div>
                      <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                        <button style={{ ...btnSm, flex: 1 }} onClick={() => setWallFor(d)}>Change position</button>
                        <button style={{ ...btnDanger, flex: 1 }} onClick={() => removeFromWall(d)}>Remove from wall</button>
                      </div>
                    </div>
                  )}
                </div>

                <div style={{ display: "flex", gap: 10, marginTop: 14 }}>
                  <button style={{ ...btnPrimary, flex: 1, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6 }} disabled={busy === d.id + "u"} onClick={() => doUpdate(d)}>
                    <MI name="cloud_download" size={16} /> {busy === d.id + "u" ? "Sending…" : "Update"}
                  </button>
                  <button style={{ ...btnSm, flex: 1, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6 }} disabled={busy === d.id + "r"} onClick={() => doResync(d)}>
                    <MI name="sync" size={16} /> Re-sync
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {devices && devices.length === 0 && <Empty icon="cast" text="No screens yet. Launch a player and pair its code." />}

      {wallFor && (
        <VideoWallAssign device={wallFor} groups={groups || []} devices={rows}
          onClose={() => setWallFor(null)}
          onDone={() => { setWallFor(null); reload(); reloadG(); }} />
      )}
    </div>
  );
}

const segBtn = (on) => ({ flex: 1, padding: "8px 4px", border: "none", cursor: "pointer", fontSize: 12.5, fontWeight: 700, background: on ? "var(--accent)" : "var(--bg2)", color: on ? "var(--on-accent)" : "var(--text2)" });

// ── Video-wall assignment modal: choose/create group → grid → position ──────
function VideoWallAssign({ device, groups, devices, onClose, onDone }) {
  const [stage, setStage] = useState("pick");
  const [group, setGroup] = useState(null);
  const [name, setName] = useState("");
  const [gc, setGc] = useState(2);
  const [gr, setGr] = useState(2);
  const [busy, setBusy] = useState(false);

  const gridFor = (gid) => gridOf(devices, gid);
  const membersOf = (gid) => (devices || []).filter((d) => String(d.group_id) === String(gid) && d.tile_cols && d.id !== device.id);

  function chooseGroup(g) {
    const grid = gridFor(g.id); setGroup(g);
    if (grid) { setGc(grid.cols); setGr(grid.rows); setStage("position"); } else setStage("grid");
  }
  async function createGroup() {
    setBusy(true);
    try { const g = await api.createGroup(name.trim() || "Wall group"); setGroup({ id: g.id, name: name.trim() || "Wall group" }); setStage("position"); }
    catch (e) { toast.error("Couldn't create group", e.message); }
    setBusy(false);
  }
  async function place(col, row) {
    setBusy(true);
    try { await api.updateDevice(device.id, { group_id: group.id, tile: { cols: gc, rows: gr, col, row } }); toast.success("Position set", `${group.name} · row ${row + 1}, col ${col + 1}`); onDone(); }
    catch (e) { toast.error("Failed", e.message); setBusy(false); }
  }

  const overlay = { position: "fixed", inset: 0, background: "rgba(15,18,34,.55)", display: "grid", placeItems: "center", zIndex: 300, padding: 20 };
  const sheet = { ...card, marginBottom: 0, width: "min(560px,100%)", maxHeight: "86vh", overflow: "auto", boxShadow: "var(--shadow-lg)" };
  const head = (t, sub) => (
    <div style={{ marginBottom: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ fontFamily: "var(--font-display)", fontSize: 19, fontWeight: 700 }}>{t}</div>
        <button onClick={onClose} style={{ border: "none", background: "none", cursor: "pointer", color: "var(--text3)" }}><MI name="close" size={22} /></button>
      </div>
      {sub && <div style={{ fontSize: 13, color: "var(--text2)", marginTop: 4 }}>{sub}</div>}
    </div>
  );

  return (
    <div style={overlay} onClick={onClose}>
      <div style={sheet} onClick={(e) => e.stopPropagation()}>
        {stage === "pick" && (
          <>
            {head("Add to a video wall", `Placing “${device.name || "screen"}”. Choose a wall group or create one.`)}
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {groups.length === 0 && <div style={{ fontSize: 13, color: "var(--text3)" }}>No groups yet — create your first wall below.</div>}
              {groups.map((g) => {
                const grid = gridFor(g.id); const used = membersOf(g.id).length + (String(device.group_id) === String(g.id) && device.tile_cols ? 1 : 0);
                return (
                  <button key={g.id} onClick={() => chooseGroup(g)} style={{ textAlign: "left", padding: 14, borderRadius: 12, border: "1px solid var(--border2)", background: "var(--bg2)", cursor: "pointer", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span>
                      <span style={{ fontWeight: 700 }}>{g.name}</span>
                      <span style={{ display: "block", fontSize: 12, color: "var(--text2)", marginTop: 2 }}>{grid ? `${grid.rows}×${grid.cols} grid · ${used}/${grid.cols * grid.rows} filled` : "no grid yet — you'll set one"}</span>
                    </span>
                    <MI name="chevron_right" size={20} color="var(--text3)" />
                  </button>
                );
              })}
              <button onClick={() => setStage("create")} style={{ ...btnPrimary, marginTop: 4, padding: "11px 0", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
                <MI name="add" size={18} /> Create new group
              </button>
            </div>
          </>
        )}

        {(stage === "create" || stage === "grid") && (
          <>
            {head(stage === "create" ? "Create a wall group" : `Set the grid for ${group?.name}`, "Choose how many screens make up this wall.")}
            {stage === "create" && (
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Group name (e.g. Lobby Wall)"
                style={{ width: "100%", padding: "12px 14px", borderRadius: 12, border: "1px solid var(--border2)", background: "var(--bg2)", color: "var(--text)", fontSize: 15, marginBottom: 16 }} />
            )}
            <div style={{ display: "flex", gap: 18, alignItems: "center", justifyContent: "center", marginBottom: 16 }}>
              <Stepper label="Columns" v={gc} set={setGc} />
              <span style={{ fontSize: 20, color: "var(--text3)" }}>×</span>
              <Stepper label="Rows" v={gr} set={setGr} />
            </div>
            <GridPreview cols={gc} rows={gr} />
            <button onClick={stage === "create" ? createGroup : () => setStage("position")} disabled={busy || (stage === "create" && !name.trim())}
              style={{ ...btnPrimary, width: "100%", marginTop: 16, padding: "11px 0" }}>{busy ? "Creating…" : "Continue"}</button>
          </>
        )}

        {stage === "position" && (() => {
          const occ = {}; membersOf(group.id).forEach((d) => { occ[`${d.tile_row},${d.tile_col}`] = d.name || `#${d.id}`; });
          const myKey = String(device.group_id) === String(group.id) && device.tile_cols ? `${device.tile_row},${device.tile_col}` : null;
          const filled = Object.keys(occ).length;
          const full = filled >= gc * gr && !myKey;
          return (
            <>
              {head(`Position in ${group.name}`, `${group.name} · ${gr}×${gc} grid. Pick this screen's cell.`)}
              {full ? (
                <div style={{ padding: 16, borderRadius: 12, background: "rgba(220,38,38,.08)", border: "1px solid rgba(220,38,38,.3)", color: "var(--danger)", fontSize: 13.5, fontWeight: 600, textAlign: "center" }}>
                  <MI name="block" size={26} /><div style={{ marginTop: 6 }}>All {gc * gr} positions are filled. Remove a screen from this wall first, then add this one.</div>
                </div>
              ) : (
                <div style={{ display: "grid", gridTemplateColumns: `repeat(${gc}, 1fr)`, gap: 8, maxWidth: 360, margin: "0 auto" }}>
                  {Array.from({ length: gr }).map((_, r) => Array.from({ length: gc }).map((_, c) => {
                    const key = `${r},${c}`; const taken = occ[key]; const mine = key === myKey;
                    return (
                      <button key={key} disabled={!!taken && !mine || busy} onClick={() => place(c, r)}
                        style={{ aspectRatio: "16/9", borderRadius: 10, cursor: taken && !mine ? "not-allowed" : "pointer", fontSize: 11, fontWeight: 700,
                          border: `2px solid ${mine ? "var(--accent)" : taken ? "var(--border2)" : "var(--border2)"}`,
                          background: mine ? "var(--accent)" : taken ? "var(--bg3)" : "var(--bg2)", color: mine ? "var(--on-accent)" : taken ? "var(--text3)" : "var(--text2)",
                          display: "grid", placeItems: "center", padding: 4, textAlign: "center", overflow: "hidden" }}>
                        {taken ? (mine ? "This screen" : taken) : `R${r + 1}·C${c + 1}`}
                      </button>
                    );
                  }))}
                </div>
              )}
              <button onClick={() => setStage(gridFor(group.id) ? "pick" : "grid")} style={{ ...btnSm, marginTop: 16 }}>← Back</button>
            </>
          );
        })()}
      </div>
    </div>
  );
}

function Stepper({ label, v, set }) {
  return (
    <div style={{ textAlign: "center" }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text3)", textTransform: "uppercase", letterSpacing: ".05em", marginBottom: 6 }}>{label}</div>
      <div style={{ display: "inline-flex", alignItems: "center", gap: 10, border: "1px solid var(--border2)", borderRadius: 10, padding: "4px 8px", background: "var(--bg2)" }}>
        <button onClick={() => set(Math.max(1, v - 1))} style={{ border: "none", background: "none", cursor: "pointer", fontSize: 20, fontWeight: 700, color: "var(--text)" }}>−</button>
        <span style={{ minWidth: 22, textAlign: "center", fontWeight: 700, fontSize: 17 }}>{v}</span>
        <button onClick={() => set(Math.min(8, v + 1))} style={{ border: "none", background: "none", cursor: "pointer", fontSize: 20, fontWeight: 700, color: "var(--text)" }}>+</button>
      </div>
    </div>
  );
}
function GridPreview({ cols, rows }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols},1fr)`, gap: 4, maxWidth: 220, margin: "0 auto" }}>
      {Array.from({ length: cols * rows }).map((_, i) => (
        <div key={i} style={{ aspectRatio: "16/9", borderRadius: 5, background: "var(--accent-soft)", border: "1px solid var(--border2)" }} />
      ))}
    </div>
  );
}
