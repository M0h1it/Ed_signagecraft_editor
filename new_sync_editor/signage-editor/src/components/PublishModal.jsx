// src/components/PublishModal.jsx
// Opened from the editor's Publish button. Two paths:
//   1. Save as a reusable template (shows in dashboard "Designs")
//   2. Publish straight to a paired screen or a synced group
import { useEffect, useState } from "react";
import { api } from "../api/client.js";
import { publishTemplate, publishDesign } from "../api/publish.js";
import { toast } from "../ui/alerts.jsx";

export default function PublishModal({ design, onClose }) {
  const [devices, setDevices] = useState([]);
  const [groups, setGroups] = useState([]);
  const [target, setTarget] = useState("template"); // 'template' | 'device:ID' | 'group:ID'
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.listDevices().then(setDevices).catch(() => {});
    api.listGroups().then(setGroups).catch(() => {});
  }, []);

  async function go() {
    setBusy(true);
    try {
      if (target === "template") {
        await publishTemplate({ design });
        toast.success("Saved as template", "Assign it from the dashboard's Designs tab.");
      } else if (target.startsWith("device:")) {
        await publishDesign({ design, deviceId: Number(target.split(":")[1]) });
        toast.success("Published", "The screen updates on its next poll.");
      } else if (target.startsWith("group:")) {
        await publishDesign({ design, groupId: Number(target.split(":")[1]) });
        toast.success("Published to group", "Screens will play in sync.");
      }
      onClose();
    } catch (e) { toast.error("Publish failed", e.message); }
    finally { setBusy(false); }
  }

  const overlay = { position: "fixed", inset: 0, background: "rgba(16,24,40,0.45)", backdropFilter: "blur(2px)", display: "grid", placeItems: "center", zIndex: 1000, padding: 20 };
  const box = { width: 440, maxWidth: "100%", background: "var(--bg2)", border: "1px solid var(--border)", borderRadius: 18, padding: 26, boxShadow: "var(--shadow-lg)" };
  const rowBase = { display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", borderRadius: 12, marginBottom: 8, cursor: "pointer", transition: "all .12s" };
  const rowStyle = (sel) => ({ ...rowBase, border: `1.5px solid ${sel ? "var(--accent)" : "var(--border2)"}`, background: sel ? "var(--accent-soft)" : "var(--bg2)" });
  const MI = ({ name, color }) => <span className="material-symbols-outlined" style={{ fontSize: 22, color: color || "var(--text2)" }}>{name}</span>;

  return (
    <div className="sweet-pop" style={overlay} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div style={box}>
        <div style={{ fontFamily: "var(--font-display)", fontSize: 19, fontWeight: 700 }}>Publish design</div>
        <div style={{ color: "var(--text2)", fontSize: 13.5, marginBottom: 18, marginTop: 2 }}>Where should this go?</div>

        <label style={rowStyle(target === "template")}>
          <input type="radio" checked={target === "template"} onChange={() => setTarget("template")} style={{ accentColor: "var(--accent)" }} />
          <MI name="bookmark" color={target === "template" ? "var(--accent)" : "var(--text2)"} />
          <div>
            <div style={{ fontWeight: 700, fontSize: 14 }}>Save as template</div>
            <div style={{ fontSize: 12, color: "var(--text2)" }}>Appears in the dashboard — assign later</div>
          </div>
        </label>

        {devices.filter((d) => d.paired).map((d) => (
          <label key={d.id} style={rowStyle(target === `device:${d.id}`)}>
            <input type="radio" checked={target === `device:${d.id}`} onChange={() => setTarget(`device:${d.id}`)} style={{ accentColor: "var(--accent)" }} />
            <MI name="monitor" color={target === `device:${d.id}` ? "var(--accent)" : "var(--text2)"} />
            <div>
              <div style={{ fontWeight: 700, fontSize: 14 }}>{d.name || `Screen ${d.id}`}</div>
              <div style={{ fontSize: 12, color: d.online ? "var(--accent2)" : "var(--text3)" }}>{d.online ? "online" : "offline"}</div>
            </div>
          </label>
        ))}

        {groups.map((g) => (
          <label key={g.id} style={rowStyle(target === `group:${g.id}`)}>
            <input type="radio" checked={target === `group:${g.id}`} onChange={() => setTarget(`group:${g.id}`)} style={{ accentColor: "var(--accent)" }} />
            <MI name="group_work" color={target === `group:${g.id}` ? "var(--accent)" : "var(--text2)"} />
            <div>
              <div style={{ fontWeight: 700, fontSize: 14 }}>{g.name} <span style={{ fontSize: 11, color: "var(--text3)", fontWeight: 500 }}>(synced group)</span></div>
            </div>
          </label>
        ))}

        <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
          <button onClick={onClose} style={{ flex: 1, padding: 11, background: "var(--bg2)", color: "var(--text2)", border: "1px solid var(--border2)", borderRadius: 10, cursor: "pointer", fontWeight: 600 }}>
            Cancel
          </button>
          <button onClick={go} disabled={busy} style={{ flex: 1, padding: 11, background: "var(--accent)", color: "var(--on-accent)", border: "none", borderRadius: 10, fontWeight: 700, cursor: "pointer", opacity: busy ? 0.7 : 1 }}>
            {busy ? "Publishing…" : "Publish"}
          </button>
        </div>
      </div>
    </div>
  );
}
