// src/dashboard/PlaylistsTab.jsx — playlists split by type, created date, Add modal
import { useState } from "react";
import { api } from "../api/client.js";
import { card, btnSm, btnPrimary, btnDanger, sel, sectionLabel, Empty, useAsync, confirmDelete, promptRename } from "./dashboardUI.js";
import { toast } from "../ui/alerts.jsx";

const MI = ({ name, size = 18, color, style }) => (
  <span className="material-symbols-outlined" style={{ fontSize: size, color: color || "inherit", ...style }}>{name}</span>
);
const isWallPl = (p) => p.screen_type === "video_wall";
const fmtDate = (d) => { try { return new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }); } catch { return ""; } };

export default function PlaylistsTab() {
  const { data: playlists, reload } = useAsync(() => api.listPlaylists(), []);
  const [name, setName] = useState("");
  const [newType, setNewType] = useState("single");
  const [open, setOpen] = useState(null);

  async function create() {
    if (!name.trim()) return;
    try { await api.createPlaylist(name.trim(), null, newType); setName(""); reload(); toast.success("Playlist created", newType === "video_wall" ? "Video wall playlist" : "Single screen playlist"); }
    catch (e) { toast.error("Create failed", e.message); }
  }
  async function rename(p) { const n = await promptRename("Rename playlist", p.name); if (n) { await api.renamePlaylist(p.id, n); reload(); } }
  async function del(p) { if (!(await confirmDelete(`playlist "${p.name}"`))) return; await api.deletePlaylist(p.id); if (open === p.id) setOpen(null); reload(); }

  const all = playlists || [];
  const single = all.filter((p) => !isWallPl(p));
  const wall = all.filter((p) => isWallPl(p));

  const Row = (p) => {
    const editing = open === p.id;
    return (
      <div key={p.id} style={{ ...card, padding: 0, overflow: "hidden", display: "flex" }}>
        <div style={{ width: 5, background: editing ? "var(--accent)" : "var(--border2)", flex: "0 0 auto" }} />
        <div style={{ flex: 1, padding: 18 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <span style={{ width: 40, height: 40, borderRadius: 11, background: "var(--accent-soft)", display: "grid", placeItems: "center" }}>
                <MI name={isWallPl(p) ? "grid_view" : "playlist_play"} size={22} color="var(--accent)" />
              </span>
              <div>
                <strong style={{ fontSize: 15.5 }}>{p.name}</strong>
                <div style={{ fontSize: 12, color: "var(--text3)", marginTop: 2 }}>
                  {isWallPl(p) ? "Video wall" : "Single screen"} · created {fmtDate(p.created_at)}
                </div>
                {editing ? null : <PlaylistStats id={p.id} />}
              </div>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button style={{ ...btnSm, display: "inline-flex", alignItems: "center", gap: 6 }} onClick={() => setOpen(editing ? null : p.id)}>
                <MI name={editing ? "expand_less" : "edit_note"} size={16} /> {editing ? "Collapse" : "Edit items"}
              </button>
              <button style={btnSm} onClick={() => rename(p)} title="Rename"><MI name="drive_file_rename_outline" size={16} /></button>
              <button style={btnDanger} onClick={() => del(p)} title="Delete"><MI name="delete" size={16} /></button>
            </div>
          </div>
          {editing && <PlaylistEditor id={p.id} type={p.screen_type} />}
        </div>
      </div>
    );
  };

  return (
    <div>
      <div style={{ marginBottom: 18 }}>
        <div style={{ fontFamily: "var(--font-display)", fontSize: 24, fontWeight: 700 }}>Playlists <span style={{ color: "var(--text3)", fontSize: 15, fontWeight: 500 }}>· {all.length} total</span></div>
        <div style={{ fontSize: 13.5, color: "var(--text2)", marginTop: 2 }}>Sequence content for single screens and video walls.</div>
      </div>

      <div style={{ ...card, display: "flex", gap: 10, flexWrap: "wrap" }}>
        <input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && create()} placeholder="New playlist name" style={{ ...sel, flex: 1, minWidth: 180 }} />
        <select value={newType} onChange={(e) => setNewType(e.target.value)} style={{ ...sel }}>
          <option value="single">Single screen</option><option value="video_wall">Video wall</option>
        </select>
        <button style={{ ...btnPrimary, display: "inline-flex", alignItems: "center", gap: 6 }} onClick={create}><MI name="add" size={17} /> Create Playlist</button>
      </div>

      <div style={{ ...sectionLabel, display: "flex", alignItems: "center", gap: 6, margin: "20px 0 10px" }}>
        <MI name="crop_square" size={15} color="var(--text3)" /> Single screen ({single.length})
      </div>
      {single.length ? single.map(Row) : <div style={{ color: "var(--text3)", fontSize: 13, marginBottom: 12 }}>No single-screen playlists yet.</div>}

      <div style={{ ...sectionLabel, display: "flex", alignItems: "center", gap: 6, margin: "22px 0 10px" }}>
        <MI name="grid_view" size={15} color="var(--text3)" /> Video wall ({wall.length})
      </div>
      {wall.length ? wall.map(Row) : <div style={{ color: "var(--text3)", fontSize: 13, marginBottom: 12 }}>No video-wall playlists yet.</div>}

      {all.length === 0 && <Empty icon="playlist_add" text="No playlists yet. Create one above, then add items." />}
    </div>
  );
}

function PlaylistStats({ id }) {
  const { data } = useAsync(() => api.getPlaylist(id), [id]);
  if (!data) return null;
  const items = data.items || [];
  const total = items.reduce((s, it) => s + (Number(it.duration) || 0), 0);
  const mm = String(Math.floor(total / 60)).padStart(2, "0");
  const ss = String(total % 60).padStart(2, "0");
  return <div style={{ fontSize: 12, color: "var(--accent)", fontWeight: 600, marginTop: 2 }}>{items.length} item{items.length === 1 ? "" : "s"}{total > 0 ? ` · ${mm}:${ss}` : ""}</div>;
}

const ITEM_ICON = { video: "videocam", design: "auto_awesome_motion", image: "image" };

function PlaylistEditor({ id, type }) {
  const { data, reload } = useAsync(() => api.getPlaylist(id), [id]);
  const [adding, setAdding] = useState(false);
  async function remove(itemId) { await api.removeItem(id, itemId); reload(); }

  if (!data) return <div style={{ color: "var(--text3)", fontSize: 13, marginTop: 12 }}>Loading…</div>;
  const items = data.items || [];

  return (
    <div style={{ marginTop: 14, borderTop: "1px solid var(--border)", paddingTop: 12 }}>
      {items.length === 0 && <div style={{ color: "var(--text3)", fontSize: 13, margin: "6px 0 12px" }}>This playlist is empty — add media or a design.</div>}
      {items.map((it, i) => (
        <div key={it.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 12px", marginBottom: 6, fontSize: 13.5, background: "var(--bg3)", borderRadius: 10 }}>
          <span style={{ color: "var(--text3)", width: 18, fontWeight: 700, textAlign: "center" }}>{i + 1}</span>
          <MI name={it.kind === "html" ? ITEM_ICON.design : it.type === "video" ? ITEM_ICON.video : ITEM_ICON.image} size={18} color="var(--accent)" />
          <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontWeight: 500 }}>
            {it.kind === "html" ? (it.name || "Design") : (it.original || it.filename)}
          </span>
          <span style={{ color: "var(--text2)", fontWeight: 600, fontSize: 12.5 }}>{it.duration === 0 ? "∞" : `${it.duration}s`}</span>
          {it.locked
            ? <span style={{ color: "var(--text3)" }} title="Set in Library"><MI name="lock" size={16} /></span>
            : <button onClick={() => remove(it.id)} title="Remove" style={{ background: "transparent", border: 0, cursor: "pointer", color: "var(--text3)", display: "grid", placeItems: "center" }}><MI name="close" size={18} /></button>}
        </div>
      ))}

      <button onClick={() => setAdding(true)} style={{ ...btnPrimary, marginTop: 10, display: "inline-flex", alignItems: "center", gap: 6 }}>
        <MI name="add" size={17} /> Add item
      </button>

      {adding && <AddItemModal playlistId={id} type={type} position={items.length} onClose={() => setAdding(false)} onAdded={() => { reload(); }} />}
    </div>
  );
}

const fmt = (s) => { s = Math.round(s || 0); if (!s) return ""; const m = Math.floor(s / 60), x = s % 60; return m ? `${m}:${String(x).padStart(2, "0")}` : `${x}s`; };

function AddItemModal({ playlistId, type, position, onClose, onAdded }) {
  const [kind, setKind] = useState("media"); // media | design
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const { data: media } = useAsync(() => api.listMedia(), []);
  const { data: bundles } = useAsync(() => api.listBundles(), []);
  const wall = type === "video_wall";

  const match = (s) => !q.trim() || (s || "").toLowerCase().includes(q.toLowerCase());
  const shownMedia = (media || []).filter((m) => match(m.original || m.filename));
  // designs filtered to the playlist's division (wall ⇄ wall designs, single ⇄ single)
  const shownDesigns = (bundles || []).filter((b) => {
    const bw = b.screen_type === "video_wall" || b.screen_type === "full";
    return bw === wall && match(b.name);
  });

  async function addMedia(m) {
    setBusy(true);
    try { await api.addItem(playlistId, Number(m.id), m.type === "video" && m.duration > 0 ? Math.round(m.duration) : 10, position); toast.success("Added"); onAdded(); onClose(); }
    catch (e) { toast.error("Add failed", e.message); setBusy(false); }
  }
  async function addDesign(b) {
    setBusy(true);
    try { await api.addHtmlItem(playlistId, b.index_url, b.video_sec > 0 ? b.video_sec : 0, position); toast.success("Design added"); onAdded(); onClose(); }
    catch (e) { toast.error("Add failed", e.message); setBusy(false); }
  }

  const overlay = { position: "fixed", inset: 0, background: "rgba(15,18,34,.55)", display: "grid", placeItems: "center", zIndex: 300, padding: 20 };
  const sheet = { ...card, marginBottom: 0, width: "min(720px,100%)", maxHeight: "86vh", overflow: "auto", boxShadow: "var(--shadow-lg)" };
  const tabBtn = (k, label, icon) => (
    <button onClick={() => setKind(k)} style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 16px", borderRadius: 999, border: "1px solid var(--border2)", cursor: "pointer", fontWeight: 700, fontSize: 13, background: kind === k ? "var(--accent)" : "var(--bg2)", color: kind === k ? "var(--on-accent)" : "var(--text2)" }}>
      <MI name={icon} size={16} /> {label}
    </button>
  );

  return (
    <div style={overlay} onClick={onClose}>
      <div style={sheet} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
          <div style={{ fontFamily: "var(--font-display)", fontSize: 19, fontWeight: 700 }}>Add to playlist</div>
          <button onClick={onClose} style={{ border: "none", background: "none", cursor: "pointer", color: "var(--text3)" }}><MI name="close" size={22} /></button>
        </div>
        <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>{tabBtn("media", "Media", "perm_media")}{tabBtn("design", "Design", "auto_awesome_motion")}</div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, background: "var(--bg2)", border: "1px solid var(--border2)", borderRadius: 11, padding: "8px 12px", marginBottom: 14 }}>
          <MI name="search" size={18} color="var(--text3)" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${kind === "media" ? "media" : "designs"}…`} style={{ border: "none", outline: "none", background: "transparent", color: "var(--text)", fontSize: 13.5, flex: 1 }} />
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(150px,1fr))", gap: 12, opacity: busy ? 0.6 : 1 }}>
          {kind === "media" && shownMedia.map((m) => (
            <button key={m.id} onClick={() => addMedia(m)} disabled={busy} style={tileBtn}>
              <div style={{ height: 90, background: "#000", position: "relative" }}>
                {m.type === "image" ? <img src={api.mediaUrl(m.filename)} style={imgCover} /> : <video src={api.mediaUrl(m.filename)} style={imgCover} muted />}
                <span style={badge}>{m.type === "video" ? "VIDEO" : "IMAGE"}</span>
                {m.type === "video" && m.duration > 0 && <span style={{ position: "absolute", bottom: 6, right: 6, background: "rgba(0,0,0,.65)", color: "#fff", fontSize: 10, padding: "1px 6px", borderRadius: 5 }}>{fmt(m.duration)}</span>}
              </div>
              <div style={tileName} title={m.original || m.filename}>{m.original || m.filename}</div>
            </button>
          ))}
          {kind === "design" && shownDesigns.map((b) => (
            <button key={b.id} onClick={() => addDesign(b)} disabled={busy} style={tileBtn}>
              <div style={{ height: 90, position: "relative", background: "#0c0c0f" }}>
                <iframe title={"d" + b.id} src={b.index_url} scrolling="no" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: 0, pointerEvents: "none" }} />
                <span style={badge}>{(b.screen_type === "video_wall" || b.screen_type === "full") ? `${b.cols || 1}×${b.rows || 1}` : "SINGLE"}</span>
              </div>
              <div style={tileName} title={b.name}>{b.name || `Design ${b.id}`}</div>
            </button>
          ))}
        </div>

        {kind === "media" && shownMedia.length === 0 && <div style={emptyHint}>No media{q ? " match" : " yet — upload in Library"}.</div>}
        {kind === "design" && shownDesigns.length === 0 && <div style={emptyHint}>No {wall ? "video-wall" : "single-screen"} designs{q ? " match" : " yet"}. {wall ? "Create a video-wall design in the editor." : "Create a design in the editor."}</div>}
      </div>
    </div>
  );
}

const tileBtn = { textAlign: "left", padding: 0, borderRadius: 10, overflow: "hidden", border: "1px solid var(--border2)", background: "var(--bg2)", cursor: "pointer" };
const imgCover = { width: "100%", height: "100%", objectFit: "cover", display: "block" };
const badge = { position: "absolute", top: 6, left: 6, background: "var(--bg2)", fontSize: 9.5, fontWeight: 800, padding: "2px 6px", borderRadius: 5 };
const tileName = { padding: "8px 10px", fontSize: 12, fontWeight: 600, color: "var(--text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };
const emptyHint = { color: "var(--text3)", fontSize: 13, textAlign: "center", padding: 24 };
