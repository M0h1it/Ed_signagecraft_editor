import { useState } from "react";
import WizardFrame from "./WizardFrame.jsx";

const MI = ({ name, size = 18, color, style }) => (
  <span className="material-symbols-outlined" style={{ fontSize: size, color: color || "inherit", ...style }}>{name}</span>
);

const PRESETS = [
  { label: "2 × 1", cols: 2, rows: 1 },
  { label: "1 × 2", cols: 1, rows: 2 },
  { label: "2 × 2", cols: 2, rows: 2 },
  { label: "3 × 1", cols: 3, rows: 1 },
  { label: "1 × 3", cols: 1, rows: 3 },
  { label: "3 × 2", cols: 3, rows: 2 },
  { label: "4 × 1", cols: 4, rows: 1 },
];

function gcd(a, b) { return b ? gcd(b, a % b) : a; }

export default function VideoWallSelector({ screenW, screenH, onSelect, onBack, onExit, step = 4, total = 4, continueLabel = "Continue" }) {
  const [cols, setCols] = useState(2);
  const [rows, setRows] = useState(2);

  const totalW = screenW * cols;
  const totalH = screenH * rows;
  const g = gcd(totalW, totalH) || 1;
  const aspect = `${totalW / g}:${totalH / g}`;
  const matched = PRESETS.find((p) => p.cols === cols && p.rows === rows);

  // Fit the preview grid inside the stage while keeping the real wall aspect ratio.
  const stageMaxW = 300, stageMaxH = 210, ratio = totalW / totalH;
  let dispW = stageMaxW, dispH = stageMaxW / ratio;
  if (dispH > stageMaxH) { dispH = stageMaxH; dispW = stageMaxH * ratio; }

  const setPreset = (p) => { setCols(p.cols); setRows(p.rows); };

  return (
    <WizardFrame
      step={step} total={total} name="WALL LAYOUT"
      title="Wall Layout"
      subtitle="How many screens make up your wall? Pick a preset or set custom columns and rows."
      titleAlign="left"
      onExit={onExit} onBack={onBack}
      onContinue={() => onSelect({ cols, rows, screenW, screenH, totalW, totalH })}
      canContinue={cols >= 1 && rows >= 1}
      continueLabel={continueLabel}
      status="Next: design your wall"
    >
      <div className="wl-grid">
        {/* ── LEFT ── */}
        <div>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 14 }}>
            <div className="wiz-seclabel" style={{ marginBottom: 0 }}>Popular Presets</div>
            <span style={{ fontSize: 12.5, fontWeight: 700, color: "var(--accent)" }}>View All Configurations</span>
          </div>

          <div className="wl-presets">
            {PRESETS.map((p) => (
              <button key={p.label} className={`wl-card ${matched?.label === p.label ? "selected" : ""}`} onClick={() => setPreset(p)}>
                <MiniGrid cols={p.cols} rows={p.rows} />
                <span className="wl-card-label">{p.label}</span>
              </button>
            ))}
            <button className={`wl-card ${!matched ? "selected" : ""}`} onClick={() => {}}>
              <MI name="dashboard_customize" size={26} color={!matched ? "var(--accent)" : "var(--text2)"} />
              <span className="wl-card-label">Custom</span>
            </button>
          </div>

          <div className="wl-custom">
            <div className="wiz-seclabel" style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 18 }}>
              <MI name="tune" size={16} /> Custom Dimensions
            </div>
            <div style={{ display: "flex", alignItems: "flex-end", gap: 18, flexWrap: "wrap" }}>
              <div>
                <div className="wl-field-label">Columns</div>
                <Stepper value={cols} set={setCols} />
              </div>
              <div style={{ alignSelf: "center", paddingBottom: 10, color: "var(--text3)", fontSize: 18 }}>×</div>
              <div>
                <div className="wl-field-label">Rows</div>
                <Stepper value={rows} set={setRows} />
              </div>
            </div>
          </div>
        </div>

        {/* ── RIGHT ── */}
        <div>
          <div className="wiz-seclabel">Wall Preview</div>
          <div className="wl-preview">
            <div className="wl-preview-stage">
              <div className="wl-preview-grid" style={{
                gridTemplateColumns: `repeat(${cols}, 1fr)`,
                gridTemplateRows: `repeat(${rows}, 1fr)`,
                width: dispW, height: dispH,
              }}>
                {Array.from({ length: cols * rows }).map((_, i) => (
                  <div key={i} className="wl-tile">P{i + 1}</div>
                ))}
              </div>
            </div>
            <div className="wl-res-pill">
              <MI name="desktop_windows" size={15} /> Total Resolution: {totalW} x {totalH}px
            </div>
          </div>
        </div>
      </div>
    </WizardFrame>
  );
}

function Stepper({ value, set, min = 1, max = 12 }) {
  return (
    <div className="wl-stepper">
      <button onClick={() => set(Math.max(min, value - 1))} aria-label="decrease"
        style={{ fontSize: 20, fontWeight: 700, lineHeight: 1 }}>−</button>
      <span>{value}</span>
      <button onClick={() => set(Math.min(max, value + 1))} aria-label="increase"
        style={{ fontSize: 20, fontWeight: 700, lineHeight: 1 }}>+</button>
    </div>
  );
}

function MiniGrid({ cols, rows }) {
  return (
    <div className="wl-mini" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)`, gridTemplateRows: `repeat(${rows}, 1fr)` }}>
      {Array.from({ length: cols * rows }).map((_, i) => <div key={i} />)}
    </div>
  );
}
