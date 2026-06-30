// src/dashboard/Onboarding.jsx — first-run guided setup journey
import { useState, useRef } from "react";
import WizardFrame from "../components/WizardFrame.jsx";
import { api } from "../api/client.js";
import { toast } from "../ui/alerts.jsx";

const MI = ({ name, size = 18, color, style }) => (
  <span className="material-symbols-outlined" style={{ fontSize: size, color: color || "inherit", ...style }}>{name}</span>
);

const ChoiceCard = ({ icon, title, desc, active, rec, onClick }) => (
  <button onClick={onClick} className={`choice-card ${active ? "active" : ""}`}
    style={{ textAlign: "left", padding: 22, borderRadius: 16, cursor: "pointer", display: "flex", gap: 14, alignItems: "flex-start",
      border: `2px solid ${active ? "var(--accent)" : "var(--border2)"}`, background: active ? "var(--accent-soft)" : "var(--bg2)" }}>
    <span style={{ width: 46, height: 46, borderRadius: 12, background: active ? "var(--accent)" : "var(--bg3)", display: "grid", placeItems: "center", flex: "0 0 auto" }}>
      <MI name={icon} size={24} color={active ? "var(--on-accent)" : "var(--accent)"} />
    </span>
    <span>
      <span style={{ fontWeight: 700, fontSize: 16, display: "flex", alignItems: "center", gap: 8 }}>{title}{rec && <span style={{ fontSize: 10.5, fontWeight: 800, color: "var(--accent)", background: "var(--accent-soft)", padding: "2px 8px", borderRadius: 999 }}>RECOMMENDED</span>}</span>
      <span style={{ display: "block", fontSize: 13, color: "var(--text2)", marginTop: 4, lineHeight: 1.5 }}>{desc}</span>
    </span>
  </button>
);

export default function Onboarding({ onExit, onOpenEditor }) {
  const [step, setStep] = useState("pair");
  const [digits, setDigits] = useState(["", "", "", "", "", ""]);
  const refs = useRef([]);
  const [device, setDevice] = useState(null);
  const [name, setName] = useState("");
  const [usage, setUsage] = useState(null);       // single | group
  const [groupName, setGroupName] = useState("");
  const [groupId, setGroupId] = useState(null);
  const [plName, setPlName] = useState("");
  const [plType, setPlType] = useState("single"); // single | wall
  const [plId, setPlId] = useState(null);
  const [style, setStyle] = useState("single");
  const [busy, setBusy] = useState(false);

  const code = digits.join("");
  const order = usage === "group"
    ? ["pair", "connected", "usage", "group", "playlist", "content", "style"]
    : ["pair", "connected", "usage", "playlist", "content", "style"];
  const idx = order.indexOf(step);
  const total = order.length;
  const go = (s) => setStep(s);
  const next = () => go(order[Math.min(order.length - 1, idx + 1)]);
  const back = () => (idx <= 0 ? onExit() : go(order[idx - 1]));

  const setDigit = (i, v) => {
    if (!/^[0-9]?$/.test(v)) return;
    const d = [...digits]; d[i] = v; setDigits(d);
    if (v && i < 5) refs.current[i + 1]?.focus();
  };

  async function doPair() {
    setBusy(true);
    try { const r = await api.pairDevice(code); const list = await api.listDevices(); const dev = list.find((x) => x.id === r.device_id) || { id: r.device_id, name: "New screen" }; setDevice(dev); setName(dev.name || "New screen"); next(); }
    catch (e) { toast.error("Pairing failed", e.message); }
    setBusy(false);
  }
  async function saveName() { if (device && name.trim() && name !== device.name) { await api.updateDevice(device.id, { name: name.trim() }); setDevice({ ...device, name: name.trim() }); } }
  async function makeGroup() {
    setBusy(true);
    try { const g = await api.createGroup(groupName.trim() || "My group"); setGroupId(g.id); await api.updateDevice(device.id, { group_id: g.id }); next(); }
    catch (e) { toast.error("Couldn't create group", e.message); }
    setBusy(false);
  }
  async function makePlaylist() {
    setBusy(true);
    try {
      const p = await api.createPlaylist(plName.trim() || "My playlist", null, plType === "wall" ? "video_wall" : "single");
      setPlId(p.id);
      if (usage === "group" && groupId) await api.updateGroup(groupId, { playlist_id: p.id });
      else await api.updateDevice(device.id, { playlist_id: p.id });
      next();
    } catch (e) { toast.error("Couldn't create playlist", e.message); }
    setBusy(false);
  }

  // ---- render per step ----
  if (step === "pair") return (
    <WizardFrame step={1} total={total} name="PAIR SCREEN" title="Connect your display"
      subtitle="Turn on your SignageCraft player and enter the 6-digit code shown on the screen."
      onExit={onExit} onBack={back} backLabel="Cancel"
      onContinue={doPair} canContinue={code.length === 6 && !busy} continueLabel={busy ? "Pairing…" : "Continue"} status="Draft saved">
      <div style={{ display: "flex", gap: 12, justifyContent: "center", marginTop: 20 }}>
        {digits.map((d, i) => (
          <input key={i} ref={(el) => (refs.current[i] = el)} value={d} inputMode="numeric" maxLength={1}
            onChange={(e) => setDigit(i, e.target.value)}
            onKeyDown={(e) => e.key === "Backspace" && !d && i > 0 && refs.current[i - 1]?.focus()}
            style={{ width: 56, height: 68, textAlign: "center", fontSize: 26, fontWeight: 700, borderRadius: 12, border: "1px solid var(--border2)", background: "var(--bg2)", color: "var(--text)" }} />
        ))}
      </div>
    </WizardFrame>
  );

  if (step === "connected") return (
    <WizardFrame step={2} total={total} name="CONNECTED" title="Device connected"
      subtitle="Your display is linked. Give it a name you'll recognise."
      onExit={onExit} onBack={back}
      onContinue={async () => { await saveName(); next(); }} continueLabel="Keep & continue" status="Draft saved">
      <div style={{ maxWidth: 420, margin: "16px auto 0", textAlign: "center" }}>
        <div style={{ width: 70, height: 70, borderRadius: 18, background: "rgba(22,163,74,.12)", display: "grid", placeItems: "center", margin: "0 auto 16px" }}>
          <MI name="check_circle" size={38} color="var(--success)" />
        </div>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Screen name"
          style={{ width: "100%", padding: "12px 14px", borderRadius: 12, border: "1px solid var(--border2)", background: "var(--bg2)", color: "var(--text)", fontSize: 15, textAlign: "center" }} />
        <button onClick={async () => { await saveName(); toast.success("Saved"); onExit(); }}
          style={{ marginTop: 14, padding: "9px 18px", borderRadius: 10, border: "1px solid var(--border2)", background: "var(--bg2)", color: "var(--text2)", fontWeight: 600, cursor: "pointer" }}>
          Keep &amp; finish later
        </button>
      </div>
    </WizardFrame>
  );

  if (step === "usage") return (
    <WizardFrame step={3} total={total} name="USAGE" title="How will this screen be used?"
      onExit={onExit} onBack={back} onContinue={next} canContinue={!!usage} continueLabel="Continue" status="Draft saved">
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, maxWidth: 720, margin: "10px auto 0" }}>
        <ChoiceCard icon="crop_square" title="Single screen" rec active={usage === "single"} onClick={() => setUsage("single")}
          desc="This display plays its own playlist on its own." />
        <ChoiceCard icon="group_work" title="Part of a group" active={usage === "group"} onClick={() => setUsage("group")}
          desc="Sync this screen with others (mirroring or a video wall)." />
      </div>
    </WizardFrame>
  );

  if (step === "group") return (
    <WizardFrame step={4} total={total} name="CREATE GROUP" title="Create your first group"
      subtitle="Screens in a group play in perfect sync."
      onExit={onExit} onBack={back} onContinue={makeGroup} canContinue={!!groupName.trim() && !busy} continueLabel={busy ? "Creating…" : "Continue"} status="Draft saved">
      <div style={{ maxWidth: 420, margin: "16px auto 0" }}>
        <input value={groupName} onChange={(e) => setGroupName(e.target.value)} placeholder="e.g. Lobby Wall"
          style={{ width: "100%", padding: "12px 14px", borderRadius: 12, border: "1px solid var(--border2)", background: "var(--bg2)", color: "var(--text)", fontSize: 15 }} />
      </div>
    </WizardFrame>
  );

  if (step === "playlist") return (
    <WizardFrame step={usage === "group" ? 5 : 4} total={total} name="PLAYLIST" title="Create a playlist"
      subtitle="A playlist is the loop of content this screen will show."
      onExit={onExit} onBack={back} onContinue={makePlaylist} canContinue={!!plName.trim() && !busy} continueLabel={busy ? "Creating…" : "Continue"} status="Draft saved">
      <div style={{ maxWidth: 560, margin: "10px auto 0" }}>
        <input value={plName} onChange={(e) => setPlName(e.target.value)} placeholder="Playlist name"
          style={{ width: "100%", padding: "12px 14px", borderRadius: 12, border: "1px solid var(--border2)", background: "var(--bg2)", color: "var(--text)", fontSize: 15, marginBottom: 16 }} />
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <ChoiceCard icon="crop_square" title="Single screen" active={plType === "single"} onClick={() => setPlType("single")} desc="Plays on one display." />
          <ChoiceCard icon="grid_view" title="Video wall" active={plType === "wall"} onClick={() => setPlType("wall")} desc="Spans a synced wall." />
        </div>
      </div>
    </WizardFrame>
  );

  if (step === "content") return (
    <WizardFrame step={usage === "group" ? 6 : 5} total={total} name="ADD CONTENT" title="Add your first content"
      subtitle="Your playlist is empty. Upload media or design something."
      onExit={onExit} onBack={back} onContinue={next} continueLabel="Continue" status="Draft saved">
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, maxWidth: 720, margin: "10px auto 0" }}>
        <UploadCard plId={plId} />
        <ChoiceCard icon="brush" title="Create a design" onClick={onOpenEditor} desc="Open the editor to build an HTML design, then come back." />
      </div>
    </WizardFrame>
  );

  // style
  return (
    <WizardFrame step={total} total={total} name="PLAY STYLE" title="Choose the play style"
      onExit={onExit} onBack={back} onContinue={async () => { await api.updateDevice(device.id, style === "single" ? { group_id: null, tile: null } : { tile: null }); toast.success("All set!", "Your screen is ready."); onExit(); }} continueLabel="Finish" status="Draft saved">
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, maxWidth: 620, margin: "10px auto 0" }}>
        <ChoiceCard icon="crop_square" title="Single screen" active={style === "single"} onClick={() => setStyle("single")} desc="One screen plays its own playlist." />
        <ChoiceCard icon="grid_view" title="Video wall" active={style === "wall"} onClick={() => setStyle("wall")} desc="This screen is one tile of a synced wall." />
      </div>
      {style === "wall" && (
        <div style={{ maxWidth: 520, margin: "20px auto 0", padding: 16, border: "1px dashed var(--border2)", borderRadius: 12, textAlign: "center", color: "var(--text2)", fontSize: 13 }}>
          <MI name="grid_view" size={26} color="var(--accent)" /><div style={{ marginTop: 6 }}>Set this screen's position in the wall from the Screens page after finishing — you'll see a live preview and a Set / Remove control there.</div>
        </div>
      )}
    </WizardFrame>
  );
}

function UploadCard({ plId }) {
  const [busy, setBusy] = useState(false);
  async function upload(e) {
    const file = e.target.files?.[0]; if (!file) return;
    setBusy(true);
    try { const m = await api.uploadMedia(file, 0); if (plId) await api.addItem(plId, m.id, 0, 0); toast.success("Uploaded & added"); }
    catch (err) { toast.error("Upload failed", err.message); }
    setBusy(false);
  }
  return (
    <label className="choice-card" style={{ padding: 22, borderRadius: 16, cursor: "pointer", display: "flex", gap: 14, alignItems: "flex-start", border: "2px dashed var(--border2)", background: "var(--bg2)" }}>
      <span style={{ width: 46, height: 46, borderRadius: 12, background: "var(--bg3)", display: "grid", placeItems: "center", flex: "0 0 auto" }}>
        <MI name="upload" size={24} color="var(--accent)" />
      </span>
      <span>
        <span style={{ fontWeight: 700, fontSize: 16 }}>{busy ? "Uploading…" : "Upload media"}</span>
        <span style={{ display: "block", fontSize: 13, color: "var(--text2)", marginTop: 4, lineHeight: 1.5 }}>Drag &amp; drop or browse images and videos (max 500MB).</span>
      </span>
      <input type="file" accept="image/*,video/*" onChange={upload} disabled={busy} style={{ display: "none" }} />
    </label>
  );
}
