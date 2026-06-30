// src/dashboard/MediaTab.jsx — reads video duration in-browser on upload
import { useState } from "react";
import { api } from "../api/client.js";
import { card, btnDanger, sectionLabel, Empty, useAsync, confirmDelete } from "./dashboardUI.js";
import { toast } from "../ui/alerts.jsx";

const MI = ({ name, size = 18, color, style }) => (
  <span className="material-symbols-outlined" style={{ fontSize: size, color: color || "inherit", ...style }}>{name}</span>
);

function readVideoDuration(file) {
  return new Promise((resolve) => {
    if (!file.type.startsWith("video")) return resolve(0);
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => { const d = v.duration; URL.revokeObjectURL(url); resolve(isFinite(d) ? d : 0); };
    v.onerror = () => { URL.revokeObjectURL(url); resolve(0); };
    v.src = url;
  });
}

export default function MediaTab() {
  const { data: media, reload } = useAsync(() => api.listMedia(), []);
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState("all"); // all | video | image

  async function upload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const duration = await readVideoDuration(file);
      await api.uploadMedia(file, duration);
      reload();
      toast.success("Upload complete", `"${file.name}" is ready.`);
    } catch (err) { toast.error("Upload failed", err.message); }
    finally { setBusy(false); e.target.value = ""; }
  }
  async function del(m) {
    if (!(await confirmDelete(`"${m.original}"`))) return;
    try { await api.deleteMedia(m.id); reload(); toast.success("Deleted"); }
    catch (e) { toast.error("Delete failed", e.message); }
  }
  function fmt(sec) { if (!sec) return ""; const m = Math.floor(sec / 60), s = sec % 60; return m ? `${m}m ${s}s` : `${s}s`; }

  const all = media || [];
  const shown = all.filter((m) => filter === "all" ? true : m.type === filter);
  const filterBtn = (id, label) => {
    const on = filter === id;
    return (
      <button onClick={() => setFilter(id)} style={{ padding: "6px 14px", borderRadius: 999, fontSize: 12.5, fontWeight: 700, cursor: "pointer", border: "none", background: on ? "var(--accent-soft)" : "transparent", color: on ? "var(--accent)" : "var(--text2)" }}>{label}</button>
    );
  };

  return (
    <div>
      <div style={{ marginBottom: 18 }}>
        <div style={{ fontFamily: "var(--font-display)", fontSize: 24, fontWeight: 700 }}>Media Library</div>
        <div style={{ fontSize: 13.5, color: "var(--text2)", marginTop: 2 }}>Manage your visual assets and content streams.</div>
      </div>

      {/* Library summary (real counts) */}
      <div style={{ ...card, display: "flex", gap: 26, flexWrap: "wrap" }}>
        {[
          { icon: "perm_media", label: "Total assets", value: all.length },
          { icon: "movie", label: "Videos", value: all.filter((m) => m.type === "video").length },
          { icon: "image", label: "Images", value: all.filter((m) => m.type === "image").length },
          { icon: "schedule", label: "Total video time", value: fmt(all.reduce((s, m) => s + (Number(m.duration) || 0), 0)) || "0s" },
        ].map((s) => (
          <div key={s.label} style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span style={{ width: 40, height: 40, borderRadius: 11, background: "var(--accent-soft)", display: "grid", placeItems: "center" }}>
              <MI name={s.icon} size={21} color="var(--accent)" />
            </span>
            <div>
              <div style={{ fontFamily: "var(--font-display)", fontSize: 20, fontWeight: 800, lineHeight: 1 }}>{s.value}</div>
              <div style={{ fontSize: 11.5, color: "var(--text3)", marginTop: 3 }}>{s.label}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Upload card */}
      <label style={{ ...card, display: "flex", alignItems: "center", gap: 16, cursor: busy ? "default" : "pointer", borderStyle: "dashed", borderColor: "var(--border2)" }}>
        <span style={{ width: 48, height: 48, borderRadius: 12, background: "var(--accent-soft)", display: "grid", placeItems: "center", flex: "0 0 auto" }}>
          <MI name="cloud_upload" size={26} color="var(--accent)" />
        </span>
        <div style={{ flex: 1 }}>
          <div style={sectionLabel}>Quick Upload</div>
          <div style={{ fontSize: 14, fontWeight: 700, marginTop: 3 }}>{busy ? "Uploading…" : "Upload image / video"}</div>
          <div style={{ fontSize: 12, color: "var(--text3)", marginTop: 2 }}>Click to browse your files</div>
        </div>
        <input type="file" accept="image/*,video/*" onChange={upload} disabled={busy} style={{ display: "none" }} />
      </label>

      {/* Filter + section label */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", margin: "8px 0 14px", flexWrap: "wrap", gap: 8 }}>
        <div style={sectionLabel}>All Media</div>
        <div style={{ display: "flex", gap: 4, background: "var(--bg2)", border: "1px solid var(--border)", borderRadius: 999, padding: 4 }}>
          {filterBtn("all", "All")}{filterBtn("video", "Videos")}{filterBtn("image", "Images")}
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(160px,1fr))", gap: 14 }}>
        {shown.map((m) => (
          <div key={m.id} style={{ ...card, marginBottom: 0, padding: 10 }}>
            <div style={{ position: "relative", borderRadius: 8, overflow: "hidden" }}>
              {m.type === "image"
                ? <img src={api.mediaUrl(m.filename)} alt="" style={{ width: "100%", height: 96, objectFit: "cover", display: "block" }} />
                : <video src={api.mediaUrl(m.filename)} style={{ width: "100%", height: 96, objectFit: "cover", display: "block" }} muted />}
              <span style={{ position: "absolute", top: 6, left: 6, display: "inline-flex", alignItems: "center", gap: 3, background: "rgba(16,24,40,0.66)", color: "#fff", fontSize: 10.5, fontWeight: 600, padding: "2px 7px", borderRadius: 999 }}>
                <MI name={m.type === "video" ? "movie" : "image"} size={12} /> {m.type}
              </span>
            </div>
            <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text)", marginTop: 8, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m.original}</div>
            {m.type === "video" && m.duration > 0 && <div style={{ fontSize: 10.5, color: "var(--text3)", marginTop: 2, display: "flex", alignItems: "center", gap: 3 }}><MI name="schedule" size={12} /> {fmt(m.duration)}</div>}
            <button style={{ ...btnDanger, width: "100%", marginTop: 8, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6 }} onClick={() => del(m)}><MI name="delete" size={15} /> Delete</button>
          </div>
        ))}
      </div>

      {media && shown.length === 0 && <Empty icon="perm_media" text={all.length === 0 ? "No media uploaded yet. Your library is empty." : "Nothing in this filter."} />}
    </div>
  );
}