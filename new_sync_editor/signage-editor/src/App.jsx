import { useState } from "react";
import ScreenSelector      from "./components/ScreenSelector.jsx";
import OrientationSelector from "./components/OrientationSelector.jsx";
import VideoWallSelector   from "./components/VideoWallSelector.jsx";
import DivisionSelector    from "./components/DivisionSelector.jsx";
import CanvasEditor        from "./components/CanvasEditor.jsx";
import WizardFrame         from "./components/WizardFrame.jsx";
import "./App.css";

export default function App({ onExit = () => {} }) {
  const [step, setStep]                     = useState("screen");
  const [projectName, setProjectName]       = useState("");
  const [screenConfig, setScreenConfig]     = useState(null);
  const [orientation, setOrientation]       = useState(null);
  const [isVideoWall, setIsVideoWall]         = useState(false);
  const [videoWallConfig, setVideoWallConfig] = useState(null);
  const [divisionConfig, setDivisionConfig]   = useState(null);

  // Video Wall keeps a compact size step (columns × rows) so the design is
  // saved as a wall (screen_type="full") and sliced/synced per screen. After
  // sizing, it panelises exactly like a single screen.
  const effectiveOrientation = isVideoWall && videoWallConfig
    ? { ...orientation, w: videoWallConfig.totalW, h: videoWallConfig.totalH,
        label: `${orientation.label} — ${videoWallConfig.cols}×${videoWallConfig.rows} Wall` }
    : orientation;

  const total = isVideoWall ? 5 : 4;
  const divisionStep = isVideoWall ? 5 : 4;

  if (step === "screen")
    return (
      <ScreenSelector step={1} total={total} onExit={onExit}
        onSelect={(cfg, name) => { setScreenConfig(cfg); setProjectName(name); setStep("orientation"); }} />
    );

  if (step === "orientation")
    return (
      <OrientationSelector step={2} total={total} screen={screenConfig} onExit={onExit}
        onSelect={(ori) => { setOrientation(ori); setStep("wallmode"); }}
        onBack={() => setStep("screen")} />
    );

  if (step === "wallmode")
    return (
      <WallModeSelector step={3} total={total} onExit={onExit}
        onSelect={(mode) => {
          if (mode === "wall") { setIsVideoWall(true); setStep("videowall"); }
          else { setIsVideoWall(false); setVideoWallConfig(null); setStep("division"); }
        }}
        onBack={() => setStep("orientation")} />
    );

  if (step === "videowall")
    return (
      <VideoWallSelector step={4} total={total} screenW={orientation.w} screenH={orientation.h} onExit={onExit}
        onSelect={(cfg) => { setVideoWallConfig(cfg); setStep("division"); }}
        onBack={() => setStep("wallmode")} />
    );

  if (step === "division")
    return (
      <DivisionSelector step={divisionStep} total={total} screen={screenConfig}
        orientation={effectiveOrientation} onExit={onExit}
        onSelect={(div) => { setDivisionConfig(div); setStep("editor"); }}
        onBack={() => setStep(isVideoWall ? "videowall" : "wallmode")} />
    );

  return (
    <CanvasEditor
      screen={screenConfig}
      orientation={effectiveOrientation}
      division={divisionConfig}
      projectName={projectName}
      videoWall={isVideoWall ? videoWallConfig : null}
      onBack={() => setStep("division")}
    />
  );
}

// ─── Display Mode (Step 03) ───────────────────────────────────
function WallModeSelector({ onSelect, onBack, onExit, step = 3, total = 4 }) {
  const [mode, setMode] = useState("single");
  const previewText = mode === "single"
    ? "Your content is rendered as a single high-definition stream optimized for hardware acceleration."
    : "Design it panel-by-panel just like a single screen — it just spans a larger canvas across your wall.";

  return (
    <WizardFrame
      step={step} total={total} name="DISPLAY MODE"
      title="How should this design be displayed?"
      subtitle="Configure your screen layout. You can change these settings later in the display management suite."
      onExit={onExit} onBack={onBack}
      onContinue={() => onSelect(mode)} canContinue
      status="Changes are saved automatically"
    >
      <div className="choice-grid">
        <div className={`choice-card ${mode === "single" ? "selected" : ""}`} onClick={() => setMode("single")}>
          <div style={{ width: 64, height: 64, borderRadius: "50%", background: "var(--accent)", display: "grid", placeItems: "center", margin: "0 auto 18px" }}>
            <span className="material-symbols-outlined" style={{ fontSize: 30, color: "var(--on-accent)" }}>monitor</span>
          </div>
          <div style={{ fontFamily: "var(--font-display)", fontSize: 20, fontWeight: 700 }}>Single Screen</div>
          <div style={{ fontSize: 13.5, color: "var(--text2)", margin: "10px 0", lineHeight: 1.5 }}>
            Standard output for a single monitor or standalone device. Perfect for menus and simple informational boards.
          </div>
          <div style={{ fontSize: 13, fontWeight: 700, color: "var(--accent)" }}>Recommended for 90% of users</div>
        </div>

        <div className={`choice-card ${mode === "wall" ? "selected" : ""}`} onClick={() => setMode("wall")}>
          <div style={{ width: 64, height: 64, borderRadius: "50%", background: "var(--bg4)", display: "grid", placeItems: "center", margin: "0 auto 18px" }}>
            <span className="material-symbols-outlined" style={{ fontSize: 30, color: "var(--text)" }}>grid_view</span>
          </div>
          <div style={{ fontFamily: "var(--font-display)", fontSize: 20, fontWeight: 700 }}>Video Wall</div>
          <div style={{ fontSize: 13.5, color: "var(--text2)", margin: "10px 0", lineHeight: 1.5 }}>
            Same panel-based editing as a single screen, on a larger canvas across multiple screens.
          </div>
          <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text3)" }}>Choose your wall size next</div>
        </div>
      </div>

      <div className="preview-sel">
        <div className="preview-sel-thumb">
          <span className="material-symbols-outlined" style={{ fontSize: 34, color: "rgba(255,255,255,0.85)" }}>
            {mode === "single" ? "fullscreen" : "grid_view"}
          </span>
        </div>
        <div>
          <div className="wiz-seclabel" style={{ color: "var(--accent)" }}>Preview Selection</div>
          <div style={{ fontSize: 14, color: "var(--text2)", lineHeight: 1.5 }}>{previewText}</div>
        </div>
      </div>
    </WizardFrame>
  );
}
