// src/dashboard/Library.jsx — merged Designs + Media library
import { useState, useEffect, useRef } from "react";
import JSZip from "jszip";
import { saveAs } from "file-saver";
import { api } from "../api/client.js";
import { card, Empty, useAsync, confirmDelete } from "./dashboardUI.js";
import { toast } from "../ui/alerts.jsx";

const MI = ({ name, size = 18, color, style }) => (
  <span className="material-symbols-outlined" style={{ fontSize: size, color: color || "inherit", ...style }}>{name}</span>
);

const isWall = (b) => b.screen_type === "video_wall" || b.screen_type === "full";
const fmt = (s) => { s = Math.round(s || 0); if (!s) return ""; const m = Math.floor(s / 60), x = s % 60; return m ? `${m}:${String(x).padStart(2, "0")}` : `${x}s`; };

export default function Library({ onOpenEditor }) {
  const { data: bundles, reload: reloadB } = useAsync(() => api.listBundles(), []);
  const { data: media, reload: reloadM } = useAsync(() => api.listMedia(), []);
  const [filter, setFilter] = useState("all");   // all | media | design
  const [wallTab, setWallTab] = useState("single"); // single | wall
  const [q, setQ] = useState("");
  const [dl, setDl] = useState(null);

  const allMedia = media || [];
  const allBundles = bundles || [];
  const images = allMedia.filter((m) => m.type === "image").length;
  const videos = allMedia.filter((m) => m.type === "video").length;
  const match = (name) => !q.trim() || (name || "").toLowerCase().includes(q.toLowerCase());

  const shownMedia = (filter === "all" || filter === "media")
    ? allMedia.filter((m) => match(m.filename)) : [];
  const shownDesigns = (filter === "all" || filter === "design")
    ? allBundles.filter((b) => (wallTab === "wall" ? isWall(b) : !isWall(b)) && match(b.name)) : [];

  async function downloadDesign(b) {
    setDl(b.id);
    try {
      const { base, files } = await api.bundleFiles(b.id);
      const zip = new JSZip();
      for (const f of files) {
        const res = await fetch(base + f);
        zip.file(f, await res.blob());
      }
      const out = await zip.generateAsync({ type: "blob" });
      saveAs(out, `${(b.name || "design").replace(/\s+/g, "-")}.zip`);
      toast.success("Design downloaded");
    } catch (e) { toast.error("Download failed: " + e.message); }
    setDl(null);
  }
  async function delDesign(b) { if (!(await confirmDelete(b.name || "design"))) return; await api.deleteBundle(b.id); reloadB(); }
  async function delMedia(m) { if (!(await confirmDelete("this file"))) return; await api.deleteMedia(m.id); reloadM(); }

  const pill = (id, label) => (
    <button onClick={() => setFilter(id)} style={{
      padding: "8px 18px", borderRadius: 999, border: "1px solid var(--border2)", cursor: "pointer",
      fontWeight: 700, fontSize: 13, background: filter === id ? "var(--accent)" : "var(--bg2)",
      color: filter === id ? "var(--on-accent)" : "var(--text2)",
    }}>{label}</button>
  );
  const subTab = (id, label, icon) => (
    <button onClick={() => setWallTab(id)} style={{
      display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 4px", marginRight: 22,
      border: "none", borderBottom: `2px solid ${wallTab === id ? "var(--accent)" : "transparent"}`,
      background: "none", cursor: "pointer", fontWeight: 700, fontSize: 14,
      color: wallTab === id ? "var(--accent)" : "var(--text2)",
    }}><MI name={icon} size={18} /> {label}</button>
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* counts */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))", gap: 16 }}>
        {[
          { icon: "image", label: "Images", value: images },
          { icon: "movie", label: "Videos", value: videos },
          { icon: "code", label: "HTML designs", value: allBundles.length },
        ].map((c) => (
          <div key={c.label} style={{ ...card, marginBottom: 0, padding: 18, display: "flex", alignItems: "center", gap: 14 }}>
            <div style={{ width: 44, height: 44, borderRadius: 11, background: "var(--accent-soft)", display: "grid", placeItems: "center" }}>
              <MI name={c.icon} size={22} color="var(--accent)" />
            </div>
            <div>
              <div style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: ".05em", textTransform: "uppercase", color: "var(--text3)" }}>{c.label}</div>
              <div style={{ fontFamily: "var(--font-display)", fontSize: 26, fontWeight: 700 }}>{c.value}</div>
            </div>
          </div>
        ))}
      </div>

      {/* filter + search */}
      <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <div style={{ display: "flex", gap: 8 }}>{pill("all", "All")}{pill("media", "Media")}{pill("design", "Designs")}</div>
        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 8, background: "var(--bg2)", border: "1px solid var(--border2)", borderRadius: 11, padding: "8px 12px", minWidth: 240 }}>
          <MI name="search" size={18} color="var(--text3)" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search assets…"
            style={{ border: "none", outline: "none", background: "transparent", color: "var(--text)", fontSize: 13.5, flex: 1 }} />
        </div>
      </div>

      {/* design sub-tabs */}
      {(filter === "all" || filter === "design") && (
        <div style={{ borderBottom: "1px solid var(--border)", marginBottom: -4 }}>
          {subTab("single", "Single Screen", "crop_square")}
          {subTab("wall", "Video Wall", "grid_view")}
        </div>
      )}

      {/* grid */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(240px,1fr))", gap: 16 }}>
        {shownDesigns.map((b) => (
          <div key={"b" + b.id} style={{ ...card, marginBottom: 0, padding: 0, overflow: "hidden" }}>
            <div style={{ position: "relative" }}>
              <DesignPreview url={b.index_url} />
              <span style={{ position: "absolute", top: 10, left: 10, zIndex: 2, background: "var(--accent)", color: "var(--on-accent)", fontSize: 10.5, fontWeight: 800, padding: "3px 8px", borderRadius: 6 }}>
                {isWall(b) ? `${b.cols || 1}×${b.rows || 1} WALL` : "SINGLE"}
              </span>
            </div>
            <div style={{ padding: 14 }}>
              <div style={{ fontWeight: 700, fontSize: 14.5 }}>{b.name || `Design ${b.id}`}</div>
              <div style={{ fontSize: 12, color: "var(--text3)", marginTop: 2 }}>HTML design</div>
              <button onClick={() => downloadDesign(b)} disabled={dl === b.id}
                style={{ marginTop: 10, width: "100%", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "9px 0", borderRadius: 10, border: "none", background: "var(--accent-soft)", color: "var(--accent)", fontWeight: 700, fontSize: 13, cursor: "pointer" }}>
                <MI name={dl === b.id ? "hourglass_top" : "download"} size={17} /> {dl === b.id ? "Zipping…" : "Download ZIP"}
              </button>
              <button onClick={() => delDesign(b)} style={{ marginTop: 6, width: "100%", padding: "7px 0", borderRadius: 10, border: "1px solid var(--border2)", background: "var(--bg2)", color: "var(--danger)", fontWeight: 600, fontSize: 12.5, cursor: "pointer" }}>Delete</button>
            </div>
          </div>
        ))}
        {shownMedia.map((m) => (
          <div key={"m" + m.id} style={{ ...card, marginBottom: 0, padding: 0, overflow: "hidden" }}>
            <div style={{ height: 130, background: "#000", position: "relative" }}>
              {m.type === "image"
                ? <img src={api.mediaUrl(m.filename)} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                : <video src={api.mediaUrl(m.filename)} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} muted />}
              <span style={{ position: "absolute", top: 10, left: 10, background: "var(--bg2)", fontSize: 10.5, fontWeight: 800, padding: "3px 8px", borderRadius: 6 }}>{m.type === "video" ? "VIDEO" : "IMAGE"}</span>
              {m.type === "video" && m.duration > 0 && <span style={{ position: "absolute", bottom: 8, right: 8, background: "rgba(0,0,0,.65)", color: "#fff", fontSize: 11, padding: "2px 7px", borderRadius: 6 }}>{fmt(m.duration)}</span>}
            </div>
            <div style={{ padding: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text)", wordBreak: "break-all", lineHeight: 1.35 }} title={m.original || m.filename}>{m.original || m.filename}</div>
                <button onClick={() => delMedia(m)} title="Delete" style={{ border: "none", background: "none", cursor: "pointer", color: "var(--text3)", flex: "0 0 auto" }}><MI name="delete" size={18} /></button>
              </div>
              <div style={{ fontSize: 11, color: "var(--text3)", marginTop: 3, textTransform: "uppercase", letterSpacing: ".04em" }}>{m.type}{m.type === "video" && m.duration > 0 ? ` · ${fmt(m.duration)}` : ""}</div>
            </div>
          </div>
        ))}
      </div>

      {shownDesigns.length === 0 && shownMedia.length === 0 && (
        <Empty icon="collections_bookmark" text={q ? "Nothing matches your search." : "Your library is empty. Upload media or create a design."} />
      )}
    </div>
  );
}


function DesignPreview({ url }) {
  const iframeRef = useRef(null);
  if (!url) return <div style={{ height: 130, background: "var(--bg3)", display: "grid", placeItems: "center" }}><MI name="code" size={34} color="var(--text3)" /></div>;
  return (
    <div style={{ position: "relative", width: "100%", height: 150, borderRadius: 0, overflow: "hidden", background: "#0c0c0f" }}>
      <iframe ref={iframeRef} title="design" src={url} scrolling="no"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: 0, pointerEvents: "none", background: "#0c0c0f" }} />
    </div>
  );
}
