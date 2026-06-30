import { useState } from "react";
import { IMAGE_ANIMATION_OPTIONS } from "../utils/exportHTML.js";

const FIT_OPTIONS = [
  { val: "cover", label: "Cover", desc: "Fill, crop edges" },
  { val: "contain", label: "Contain", desc: "Fit, show all" },
  { val: "fill", label: "Fill", desc: "Stretch to fit" },
  { val: "scale-down", label: "Scale Down", desc: "Smaller of contain/none" },
];

const ROT_OPTIONS = [0, 90, 180, 270];

export default function ImageControls({ panel, onChange }) {
  const [cropMode, setCropMode] = useState(false);

  if (!panel || !panel.url)
    return (
      <div style={{ color: "var(--text3)", fontSize: 12, padding: "8px 0" }}>
        Upload media to this panel first.
      </div>
    );

  const update = (patch) => onChange({ ...panel, ...patch });
  const zoom = panel.zoom || 1;
  const panX = panel.panX ?? 50;
  const panY = panel.panY ?? 50;
  const bgColor = panel.bgColor || "#111111";
  const contentRot = panel.contentRotation ?? 0;
  const isVideo = panel.type === "video";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {/* Thumbnail preview */}
      <div
        style={{
          width: "100%",
          height: 76,
          borderRadius: 6,
          overflow: "hidden",
          background: "#000",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          position: "relative",
        }}
      >
        {isVideo ? (
          <VideoPreview
            src={panel.url}
            fit={panel.fit}
            zoom={zoom}
            panX={panX}
            panY={panY}
            contentRot={contentRot}
          />
        ) : (
          <img
            src={panel.url}
            alt=""
            style={{
              width: "100%",
              height: "100%",
              objectFit: panel.fit || "cover",
              transform: `rotate(${contentRot}deg) scale(${zoom})`,
              transformOrigin: `${panX}% ${panY}%`,
              ...(panel.crop
                ? {
                    clipPath: `inset(${panel.crop.top}% ${panel.crop.right}% ${panel.crop.bottom}% ${panel.crop.left}%)`,
                  }
                : {}),
            }}
          />
        )}
      </div>

      {/* Content Rotation — works for both image and video */}
      <div>
        <div className="ctrl-label">Content Rotation</div>
        <div style={{ display: "flex", gap: 6 }}>
          {ROT_OPTIONS.map((deg) => (
            <button
              key={deg}
              onClick={() => update({ contentRotation: deg })}
              style={{
                flex: 1,
                padding: "7px 4px",
                borderRadius: 6,
                border: "1px solid",
                borderColor:
                  contentRot === deg ? "var(--accent)" : "var(--border2)",
                background:
                  contentRot === deg ? "rgba(79,70,229,0.1)" : "var(--bg3)",
                color: contentRot === deg ? "var(--accent)" : "var(--text2)",
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
                fontFamily: "var(--font-body)",
              }}
            >
              {deg}°
            </button>
          ))}
        </div>
      </div>

      {/* Fit mode — now works for video too */}
      <div>
        <div className="ctrl-label">Fit Mode</div>
        <div
          style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}
        >
          {FIT_OPTIONS.map(({ val, label, desc }) => (
            <button
              key={val}
              onClick={() => update({ fit: val })}
              className={`fit-mode-btn ${(panel.fit || "cover") === val ? "active" : ""}`}
            >
              <span style={{ fontWeight: 600, fontSize: 12 }}>{label}</span>
              <span style={{ fontSize: 10, opacity: 0.6, display: "block" }}>
                {desc}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Zoom */}
      <div>
        <div
          className="ctrl-label"
          style={{ display: "flex", justifyContent: "space-between" }}
        >
          <span>Zoom</span>
          <span style={{ color: "var(--accent)", fontWeight: 600 }}>
            {zoom.toFixed(2)}×
          </span>
        </div>
        <input
          type="range"
          min={0.5}
          max={4}
          step={0.05}
          value={zoom}
          onChange={(e) => update({ zoom: parseFloat(e.target.value) })}
          className="ctrl-range"
        />
      </div>

      {/* Pan X / Y */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <div>
          <div
            className="ctrl-label"
            style={{ display: "flex", justifyContent: "space-between" }}
          >
            <span>Pan X</span>
            <span style={{ color: "var(--accent)", fontWeight: 600 }}>
              {Math.round(panX)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={panX}
            onChange={(e) => update({ panX: parseInt(e.target.value) })}
            className="ctrl-range"
          />
        </div>
        <div>
          <div
            className="ctrl-label"
            style={{ display: "flex", justifyContent: "space-between" }}
          >
            <span>Pan Y</span>
            <span style={{ color: "var(--accent)", fontWeight: 600 }}>
              {Math.round(panY)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={panY}
            onChange={(e) => update({ panY: parseInt(e.target.value) })}
            className="ctrl-range"
          />
        </div>
      </div>

      {/* Crop — images only */}
      {!isVideo && (
        <div>
          <div className="ctrl-label">Crop (inset %)</div>
          {!cropMode ? (
            <button className="ctrl-btn" onClick={() => setCropMode(true)}>
              ✂ Set Crop Insets
            </button>
          ) : (
            <div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 6,
                  marginBottom: 8,
                }}
              >
                {["top", "right", "bottom", "left"].map((side) => (
                  <div key={side}>
                    <div
                      className="ctrl-label"
                      style={{ textTransform: "capitalize" }}
                    >
                      {side}
                    </div>
                    <input
                      type="number"
                      min={0}
                      max={49}
                      step={1}
                      value={panel.crop?.[side] || 0}
                      onChange={(e) =>
                        update({
                          crop: {
                            ...(panel.crop || {
                              top: 0,
                              right: 0,
                              bottom: 0,
                              left: 0,
                            }),
                            [side]: parseInt(e.target.value) || 0,
                          },
                        })
                      }
                      className="ctrl-input"
                      style={{ width: "100%" }}
                    />
                  </div>
                ))}
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                <button
                  className="ctrl-btn"
                  onClick={() => setCropMode(false)}
                  style={{ flex: 1 }}
                >
                  Done
                </button>
                <button
                  className="ctrl-btn danger"
                  onClick={() => {
                    update({ crop: null });
                    setCropMode(false);
                  }}
                  style={{ flex: 1 }}
                >
                  Reset
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Background color */}
      <div>
        <div className="ctrl-label">Background Color</div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input
            type="color"
            value={bgColor}
            onChange={(e) => update({ bgColor: e.target.value })}
            style={{
              width: 32,
              height: 28,
              padding: 0,
              border: "none",
              background: "transparent",
              cursor: "pointer",
            }}
          />
          <input
            type="text"
            value={bgColor}
            onChange={(e) => update({ bgColor: e.target.value })}
            className="ctrl-input"
            style={{ flex: 1 }}
          />
        </div>
      </div>

      {/* Animation */}
      {(() => {
        const anim = panel.mediaAnimation || {
          type: "none",
          duration: 1,
          delay: 0,
          loop: false,
        };
        const updateAnim = (patch) =>
          update({ mediaAnimation: { ...anim, ...patch } });
        return (
          <div style={{ borderTop: "1px solid var(--border)", paddingTop: 12 }}>
            <div className="ctrl-label" style={{ marginBottom: 8 }}>
              Animation
            </div>
            <div style={{ marginBottom: 8 }}>
              <div className="ctrl-label">Type</div>
              <select
                value={anim.type || "none"}
                onChange={(e) => updateAnim({ type: e.target.value })}
                className="ctrl-select"
              >
                {IMAGE_ANIMATION_OPTIONS.map((o) => (
                  <option key={o.val} value={o.val}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
            {anim.type && anim.type !== "none" && (
              <>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: 8,
                    marginBottom: 8,
                  }}
                >
                  <div>
                    <div className="ctrl-label">Duration (s)</div>
                    <input
                      type="number"
                      min={0.1}
                      max={10}
                      step={0.1}
                      value={anim.duration || 1}
                      onChange={(e) =>
                        updateAnim({
                          duration: parseFloat(e.target.value) || 1,
                        })
                      }
                      className="ctrl-input"
                    />
                  </div>
                  <div>
                    <div className="ctrl-label">Delay (s)</div>
                    <input
                      type="number"
                      min={0}
                      max={10}
                      step={0.1}
                      value={anim.delay || 0}
                      onChange={(e) =>
                        updateAnim({ delay: parseFloat(e.target.value) || 0 })
                      }
                      className="ctrl-input"
                    />
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <input
                    type="checkbox"
                    id="media-anim-loop"
                    checked={!!anim.loop}
                    onChange={(e) => updateAnim({ loop: e.target.checked })}
                    style={{
                      accentColor: "var(--accent)",
                      width: 14,
                      height: 14,
                    }}
                  />
                  <label
                    htmlFor="media-anim-loop"
                    style={{
                      fontSize: 12,
                      color: "var(--text2)",
                      cursor: "pointer",
                    }}
                  >
                    Loop animation
                  </label>
                </div>
                <div
                  style={{
                    marginTop: 8,
                    padding: "6px 10px",
                    borderRadius: 6,
                    background: "rgba(79,70,229,0.07)",
                    border: "1px solid rgba(79,70,229,0.15)",
                    fontSize: 11,
                    color: "var(--accent)",
                  }}
                >
                  {anim.type} · {anim.duration}s · {anim.delay}s delay
                  {anim.loop ? " · looping" : ""}
                </div>
              </>
            )}
          </div>
        );
      })()}
    </div>
  );
}

/**
 * Video preview thumbnail that applies fit/zoom/pan/rotation.
 * Thumbnail is ~230×76px (approx 3:1 landscape). We use those proportions
 * for the fill scale calculation so the thumbnail preview matches the canvas.
 * Note: this is a preview only — the canvas and export use actual panel px dims.
 */
function VideoPreview({ src, fit, zoom, panX, panY, contentRot, panelAspect }) {
  const hasRot = contentRot !== 0;
  const hasZoom = zoom !== 1;

  const videoStyle = {
    width: "100%",
    height: "100%",
    objectFit: fit || "cover",
    display: "block",
    ...(hasZoom
      ? { transform: `scale(${zoom})`, transformOrigin: `${panX}% ${panY}%` }
      : {}),
    ...(!hasZoom ? { objectPosition: `${panX}% ${panY}%` } : {}),
  };

  if (hasRot) {
    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          overflow: "hidden",
          position: "relative",
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            transform: `rotate(${contentRot}deg)`,
            transformOrigin: "center center",
          }}
        >
          <video src={src} style={videoStyle} muted autoPlay loop playsInline />
        </div>
      </div>
    );
  }

  return <video src={src} style={videoStyle} muted autoPlay loop playsInline />;
}
