// src/dashboard/DesignsTab.jsx
import { useState, useEffect, useRef } from "react";
import { api } from "../api/client.js";
import { card, btnSm, btnDanger, Empty, useAsync, confirmDelete, promptRename } from "./dashboardUI.js";
import { toast } from "../ui/alerts.jsx";

const kindOf = (b) => ((b.screen_type === "video_wall" || b.screen_type === "full") ? "full" : "single");
const MI = ({ name, size = 18, color, style }) => (
  <span className="material-symbols-outlined" style={{ fontSize: size, color: color || "inherit", ...style }}>{name}</span>
);

export default function DesignsTab() {
  const { data: bundles, reload } = useAsync(() => api.listBundles(), []);
  const [tab, setTab] = useState("single");

  async function rename(b) {
    const n = await promptRename("Rename design", b.name || "");
    if (n) { await api.renameBundle(b.id, n); reload(); toast.success("Renamed"); }
  }
  async function del(b) {
    if (!(await confirmDelete(`design "${b.name || b.id}"`))) return;
    try { await api.deleteBundle(b.id); reload(); toast.success("Design deleted"); }
    catch (e) { toast.error("Delete failed", e.message); }
  }

  const all = bundles || [];
  const counts = { single: all.filter((b) => kindOf(b) === "single").length, full: all.filter((b) => kindOf(b) === "full").length };
  const list = all.filter((b) => kindOf(b) === tab);

  const tabBtn = (id, label, n) => {
    const on = tab === id;
    return (
      <button onClick={() => setTab(id)} style={{
        padding: "9px 18px", borderRadius: 999, cursor: "pointer", fontSize: 13.5, fontWeight: 700,
        border: "none", background: on ? "var(--accent-soft)" : "transparent", color: on ? "var(--accent)" : "var(--text2)",
      }}>
        {label} <span style={{ opacity: 0.65, fontWeight: 600 }}>({n})</span>
      </button>
    );
  };

  return (
    <div>
      <div style={{ marginBottom: 18 }}>
        <div style={{ fontFamily: "var(--font-display)", fontSize: 24, fontWeight: 700 }}>Designs Library</div>
        <div style={{ fontSize: 13.5, color: "var(--text2)", marginTop: 2 }}>Manage and organize your creative layouts for digital displays.</div>
      </div>

      <div style={{ display: "flex", gap: 6, marginBottom: 18, background: "var(--bg2)", border: "1px solid var(--border)", borderRadius: 999, padding: 5, width: "fit-content", boxShadow: "var(--shadow)" }}>
        {tabBtn("single", "Single Screen", counts.single)}
        {tabBtn("full", "Video Wall", counts.full)}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 240px), 1fr))", gap: 18 }}>
        {list.map((b) => (
          <div key={b.id} style={{ ...card, marginBottom: 0, padding: 14 }}>
            <DesignPreview url={b.index_url} />
            <div style={{ display: "flex", alignItems: "center", gap: 8, margin: "12px 0 8px" }}>
              <span style={{ fontWeight: 700, fontSize: 14.5, flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {b.name || `Design ${b.id}`}
              </span>
              {kindOf(b) === "full" && (
                <span style={{ fontSize: 11, fontWeight: 700, padding: "3px 9px", borderRadius: 999, background: "var(--accent-soft)", color: "var(--accent)" }}>
                  {(b.cols || 1)}×{(b.rows || 1)} wall
                </span>
              )}
              {b.video_sec > 0 && (
                <span style={{ fontSize: 11, fontWeight: 700, padding: "3px 9px", borderRadius: 999, background: "var(--bg3)", border: "1px solid var(--border)", color: "var(--text2)", display: "inline-flex", alignItems: "center", gap: 3 }} title="Video length — used as the auto playlist time">
                  <MI name="movie" size={13} /> {b.video_sec}s
                </span>
              )}
            </div>
            <div style={{ fontSize: 11.5, color: "var(--text3)", marginBottom: 10, lineHeight: 1.5 }}>
              {kindOf(b) === "full"
                ? "Wall design. Add it to a Playlist, then assign that playlist to a group."
                : "Add it to a Playlist, then assign that playlist to a screen."}
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button style={{ ...btnSm, flex: 1, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6 }} onClick={() => rename(b)}><MI name="edit" size={15} /> Rename</button>
              <button style={{ ...btnDanger, flex: 1, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6 }} onClick={() => del(b)}><MI name="delete" size={15} /> Delete</button>
            </div>
          </div>
        ))}
      </div>

      {bundles && list.length === 0 && (
        <Empty icon={tab === "single" ? "wallpaper" : "grid_view"} text={
          tab === "single"
            ? "No single-screen designs yet. Create one in the editor and Save to Designs."
            : "No video wall designs yet. Build one in the editor (pick Video Wall) and Save to Designs."
        } />
      )}
    </div>
  );
}

function DesignPreview({ url }) {
  const iframeRef = useRef(null);
  const [aspect, setAspect] = useState(null);
  useEffect(() => {
    function onMsg(ev) {
      if (iframeRef.current && ev.source !== iframeRef.current.contentWindow) return;
      const d = ev.data;
      if (d && d.type === "sc-meta" && d.w > 0 && d.h > 0) setAspect(d.w / d.h);
    }
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, []);
  return (
    <div style={{ position: "relative", width: "100%", aspectRatio: aspect ? String(aspect) : "16 / 9", borderRadius: 10, overflow: "hidden", background: "#0c0c0f" }}>
      <iframe ref={iframeRef} title="preview" src={url} scrolling="no"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: 0, pointerEvents: "none", background: "#0c0c0f" }} />
    </div>
  );
}