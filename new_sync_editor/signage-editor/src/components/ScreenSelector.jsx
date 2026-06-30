import { useState } from "react";
import WizardFrame from "./WizardFrame.jsx";

const PRESETS = [
  { label: "Full HD", w: 1920, h: 1080, sub: "1920 × 1080 (16:9)", kind: "land" },
  { label: "4K UHD", w: 3840, h: 2160, sub: "3840 × 2160 (16:9)", kind: "4k" },
  { label: "Portrait", w: 1080, h: 1920, sub: "1080 × 1920 (9:16)", kind: "port" },
  { label: "HD Ready", w: 1280, h: 720, sub: "1280 × 720 (16:9)", kind: "land" },
  { label: "2K QHD", w: 2560, h: 1440, sub: "2560 × 1440 (16:9)", kind: "land" },
  { label: "Custom", w: null, h: null, sub: "Define your own", kind: "custom" },
];

export default function ScreenSelector({ onSelect, onExit, step = 1, total = 5 }) {
  const [selected, setSelected] = useState(null);
  const [customW, setCustomW] = useState("");
  const [customH, setCustomH] = useState("");
  const [projectName, setProjectName] = useState("");

  const isCustom = selected?.label === "Custom";
  const customWVal = parseInt(customW);
  const customHVal = parseInt(customH);
  const customValid = customWVal >= 100 && customHVal >= 100;
  const canProceed = projectName.trim() && selected && (!isCustom || customValid);

  const handleNext = () => {
    const w = isCustom ? customWVal : selected.w;
    const h = isCustom ? customHVal : selected.h;
    onSelect({ w, h, label: selected.label }, projectName.trim());
  };

  return (
    <WizardFrame
      step={step} total={total} name="NEW PROJECT"
      title="Create New Project"
      subtitle="Configure your digital signage canvas dimensions and naming to get started with the design editor."
      onExit={onExit} onBack={onExit} backLabel="Cancel"
      onContinue={handleNext} canContinue={!!canProceed} continueLabel="Continue"
    >
      <div style={{ maxWidth: 720, margin: "0 auto 28px" }}>
        <div className="wiz-seclabel">Project Identity</div>
        <input
          type="text" className="wiz-input"
          placeholder="Enter a descriptive project name…"
          value={projectName} onChange={(e) => setProjectName(e.target.value)}
        />
      </div>

      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 12 }}>
        <div className="wiz-seclabel" style={{ marginBottom: 0 }}>Canvas Resolution</div>
        <div style={{ fontSize: 12.5, color: "var(--text3)" }}>Select a preset or enter custom dimensions</div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 16 }}>
        {PRESETS.map((p) => (
          <div key={p.label}
            className={`card-item ${selected?.label === p.label ? "selected" : ""}`}
            style={{ padding: 0, textAlign: "left" }}
            onClick={() => setSelected(p)}>
            <div style={{ height: 110, background: "var(--bg3)", borderRadius: "var(--radius) var(--radius) 0 0",
              display: "grid", placeItems: "center", borderBottom: "1px solid var(--border)" }}>
              <ResThumb kind={p.kind} />
            </div>
            <div style={{ padding: "12px 16px 16px" }}>
              <div className="card-label">{p.label}</div>
              <div className="card-sub">{p.sub}</div>
            </div>
          </div>
        ))}
      </div>

      {isCustom && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, maxWidth: 460, marginTop: 18 }}>
          <div>
            <div className="wiz-seclabel">Width (px)</div>
            <input type="number" className="wiz-input" placeholder="e.g. 1920" min={100}
              value={customW} onChange={(e) => setCustomW(e.target.value)} />
          </div>
          <div>
            <div className="wiz-seclabel">Height (px)</div>
            <input type="number" className="wiz-input" placeholder="e.g. 1080" min={100}
              value={customH} onChange={(e) => setCustomH(e.target.value)} />
          </div>
          {(customW || customH) && !customValid && (
            <div style={{ gridColumn: "1/-1", fontSize: 12, color: "var(--danger)" }}>
              Width and height must both be at least 100px.
            </div>
          )}
        </div>
      )}
    </WizardFrame>
  );
}

function ResThumb({ kind }) {
  const frame = { border: "2px solid var(--text3)", borderRadius: 4, background: "var(--bg2)" };
  if (kind === "port")
    return <div style={{ width: 46, height: 64, ...frame, background: "var(--accent-soft)", borderColor: "var(--accent)" }} />;
  if (kind === "4k")
    return (
      <div style={{ width: 86, height: 50, ...frame, display: "grid", placeItems: "center" }}>
        <span style={{ fontSize: 13, fontWeight: 800, color: "var(--accent)" }}>4K</span>
      </div>
    );
  if (kind === "custom")
    return <span className="material-symbols-outlined" style={{ fontSize: 34, color: "var(--text3)" }}>settings_overscan</span>;
  return <div style={{ width: 86, height: 50, border: "2px dashed var(--accent)", borderRadius: 6, background: "var(--accent-soft)" }} />;
}
