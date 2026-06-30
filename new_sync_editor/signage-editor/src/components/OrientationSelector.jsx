import { useState } from "react";
import WizardFrame from "./WizardFrame.jsx";

const ANGLES = [
  { deg: 0, name: "Default" },
  { deg: 90, name: "CW" },
  { deg: 180, name: "Inverted" },
  { deg: 270, name: "CCW" },
];

export default function OrientationSelector({ screen, onSelect, onBack, onExit, step = 2, total = 5 }) {
  const widerDim = Math.max(screen.w, screen.h);
  const tallerDim = Math.min(screen.w, screen.h);
  const landscape = { label: "Landscape", w: widerDim, h: tallerDim };
  const portrait = { label: "Portrait", w: tallerDim, h: widerDim };

  const [chosen, setChosen] = useState(screen.h > screen.w ? portrait : landscape);
  const [rotated, setRotated] = useState(false);
  const [deg, setDeg] = useState(0);

  const handleContinue = () =>
    onSelect({ ...chosen, physicallyRotated: rotated, rotationDeg: rotated ? deg : 0 });

  const Card = ({ ori, icon, kind }) => {
    const sel = chosen.label === ori.label;
    const isPort = ori.label === "Portrait";
    return (
      <div className={`ori-big ${sel ? "selected" : ""}`} onClick={() => setChosen(ori)}>
        <div className="ori-diagram">
          <div style={{
            width: isPort ? 58 : 116, height: isPort ? 92 : 66,
            border: "2.5px solid var(--text)", borderRadius: 4, background: "var(--bg2)",
            display: "grid", placeItems: "center",
          }}>
            <span className="material-symbols-outlined" style={{ fontSize: 22, color: "var(--text3)" }}>{icon}</span>
          </div>
        </div>
        <div className="ori-kind">{kind}</div>
        <div className="ori-name">{ori.label}</div>
        <div className="ori-dims">{ori.w} × {ori.h} pixels</div>
      </div>
    );
  };

  return (
    <WizardFrame
      step={step} total={total} name="ORIENTATION"
      title="Screen Orientation"
      subtitle="Define how your content will be displayed on the physical signage hardware."
      onExit={onExit} onBack={onBack}
      onContinue={handleContinue} canContinue={!!chosen}
      status="Changes are saved automatically"
    >
      <div style={{ maxWidth: 720, margin: "0 auto" }}>
        <div className="choice-grid" style={{ gap: 16, marginBottom: 18 }}>
          <Card ori={landscape} icon="tv" kind="Standard" />
          <Card ori={portrait} icon="smartphone" kind="Vertical" />
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between",
          background: "var(--bg3)", borderRadius: 14, padding: "14px 18px", marginBottom: 18 }}>
          <div style={{ textAlign: "left" }}>
            <div style={{ fontWeight: 700, fontSize: 14 }}>Is it physically rotated?</div>
            <div style={{ fontSize: 12.5, color: "var(--text3)", marginTop: 2 }}>
              Choose 'Yes' if your display is mounted at an angle.
            </div>
          </div>
          <div className="seg">
            <button className={!rotated ? "on" : ""} onClick={() => setRotated(false)}>No</button>
            <button className={rotated ? "on" : ""} onClick={() => setRotated(true)}>Yes</button>
          </div>
        </div>

        <div className="wiz-seclabel">Rotation Angle</div>
        <div className={`angle-strip ${rotated ? "" : "disabled"}`}>
          {ANGLES.map((a) => (
            <div key={a.deg} className={`angle-card ${deg === a.deg ? "selected" : ""}`}
              onClick={() => rotated && setDeg(a.deg)}>
              <div className="angle-deg">{a.deg}°</div>
              <div className="angle-name">{a.name}</div>
            </div>
          ))}
        </div>
      </div>
    </WizardFrame>
  );
}
