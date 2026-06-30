import { useState, useMemo } from "react";
import { GOOGLE_FONTS, FONT_FAMILIES } from "../utils/fonts.js";
import { TEXT_ANIMATION_OPTIONS } from "../utils/exportHTML.js";

/**
 * PanelTextControls
 * ---------------------------------------------------------------------------
 * Sidebar controls shown when a panel is in `mode: 'text'` — i.e. when the
 * user picked "Add Text" instead of "Add Media" on an empty panel.
 *
 * Panel-text fills the panel's flex box exactly. No absolute positioning, no
 * drag. The user controls:
 *   - text content
 *   - font family (filtered/searchable, same picker as floating text)
 *   - font size (px, in design coords)
 *   - bold / italic / underline
 *   - color
 *   - alignment (horizontal: left/center/right/justify, vertical: top/center/bottom)
 *   - line height, letter spacing
 *   - padding around the text (px)
 *   - panel background color (since panel-text panels are typically used as
 *     coloured banner cards rather than image overlays)
 */

const COLORS = [
  "#ffffff",
  "#f0f0f0",
  "#cccccc",
  "#999999",
  "#555555",
  "#111111",
  "#e8ff47",
  "#b8f5a0",
  "#60e0ff",
  "#ff9f5a",
  "#ff7eb3",
  "#c4b5fd",
];

const BG_COLORS = [
  "#111111",
  "#1c1c22",
  "#0c0c0f",
  "#000000",
  "#1e3a8a",
  "#7c2d12",
  "#064e3b",
  "#581c87",
  "#9a3412",
  "#365314",
  "#1e293b",
  "#831843",
];

export default function PanelTextControls({ panel, onChange, panelDims }) {
  const [fontFilter, setFontFilter] = useState("");
  const [fontCategory, setFontCategory] = useState("all");

  const update = (patch) => onChange({ ...panel, ...patch });

  const filteredFonts = useMemo(() => {
    let list = FONT_FAMILIES.slice();
    if (fontCategory !== "all") {
      const byCat = new Set(
        GOOGLE_FONTS.filter((f) => f.category === fontCategory).map(
          (f) => f.family,
        ),
      );
      list = list.filter((f) => byCat.has(f));
    }
    if (fontFilter.trim()) {
      const q = fontFilter.toLowerCase();
      list = list.filter((f) => f.toLowerCase().includes(q));
    }
    return list;
  }, [fontFilter, fontCategory]);

  const text = panel.text || "";
  const fontFamily = panel.textFontFamily || "Inter";
  const fontSize = panel.textFontSize || 48;
  const color = panel.textColor || "#ffffff";
  const align = panel.textAlign || "center";
  const vAlign = panel.textVAlign || "center";
  const lineHeight = panel.textLineHeight || 1.3;
  const letterSpacing = panel.textLetterSpacing || 0;
  const padding = panel.textPadding ?? 24;
  const bgColor = panel.bgColor || "#111111";
  const bold = !!panel.textBold;
  const italic = !!panel.textItalic;
  const underline = !!panel.textUnderline;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {/* ── Content ── */}
      <div>
        <div className="ctrl-label">Text Content</div>
        <textarea
          value={text}
          onChange={(e) => update({ text: e.target.value })}
          placeholder="Type the text that fills this panel…"
          className="ctrl-textarea"
          style={{
            minHeight: 80,
            maxHeight: 240,
            resize: "vertical",
            whiteSpace: "pre-wrap",
          }}
        />
      </div>

      {/* ── Font picker (same UI as floating-text toolbar) ── */}
      <div>
        <div className="ctrl-label">Font ({GOOGLE_FONTS.length} available)</div>
        <div style={{ display: "flex", gap: 6, marginBottom: 6 }}>
          <select
            value={fontCategory}
            onChange={(e) => setFontCategory(e.target.value)}
            className="ctrl-select"
            style={{ flex: "0 0 90px", fontSize: 11 }}
          >
            <option value="all">All</option>
            <option value="sans">Sans</option>
            <option value="serif">Serif</option>
            <option value="display">Display</option>
            <option value="mono">Mono</option>
            <option value="handwriting">Script</option>
          </select>
          <input
            type="text"
            value={fontFilter}
            onChange={(e) => setFontFilter(e.target.value)}
            placeholder="Search fonts…"
            className="ctrl-input"
            style={{ flex: 1, fontSize: 11 }}
          />
        </div>
        <select
          value={fontFamily}
          onChange={(e) => update({ textFontFamily: e.target.value })}
          className="ctrl-select"
          size={5}
          style={{ height: 110 }}
        >
          {filteredFonts.length === 0 ? (
            <option disabled>No fonts match</option>
          ) : (
            filteredFonts.map((f) => (
              <option
                key={f}
                value={f}
                style={{ fontFamily: `"${f}", sans-serif` }}
              >
                {f}
              </option>
            ))
          )}
        </select>
      </div>

      {/* ── Size + Line height ── */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <div>
          <div className="ctrl-label">Size (px)</div>
          <input
            type="number"
            min={8}
            max={500}
            value={fontSize}
            onChange={(e) =>
              update({
                textFontSize: Math.max(8, parseInt(e.target.value) || 48),
              })
            }
            className="ctrl-input"
          />
        </div>
        <div>
          <div className="ctrl-label">Line Height</div>
          <input
            type="number"
            min={0.8}
            max={4}
            step={0.1}
            value={lineHeight}
            onChange={(e) =>
              update({ textLineHeight: parseFloat(e.target.value) || 1.3 })
            }
            className="ctrl-input"
          />
        </div>
      </div>

      {/* ── Letter spacing ── */}
      <div>
        <div
          className="ctrl-label"
          style={{ display: "flex", justifyContent: "space-between" }}
        >
          <span>Letter Spacing</span>
          <span style={{ color: "var(--accent)", fontWeight: 600 }}>
            {letterSpacing}px
          </span>
        </div>
        <input
          type="range"
          min={-5}
          max={20}
          step={0.5}
          value={letterSpacing}
          onChange={(e) =>
            update({ textLetterSpacing: parseFloat(e.target.value) })
          }
          className="ctrl-range"
        />
      </div>

      {/* ── Style toggles ── */}
      <div>
        <div className="ctrl-label">Style</div>
        <div style={{ display: "flex", gap: 6 }}>
          {[
            { key: "textBold", label: "B", s: { fontWeight: 700 } },
            { key: "textItalic", label: "I", s: { fontStyle: "italic" } },
            {
              key: "textUnderline",
              label: "U",
              s: { textDecoration: "underline" },
            },
          ].map(({ key, label, s }) => (
            <button
              key={key}
              className={`style-toggle-btn ${panel[key] ? "active" : ""}`}
              onClick={() => update({ [key]: !panel[key] })}
              style={s}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Horizontal alignment ── */}
      <div>
        <div className="ctrl-label">Alignment (horizontal)</div>
        <div style={{ display: "flex", gap: 6 }}>
          {[
            { val: "left", icon: "⬅" },
            { val: "center", icon: "↔" },
            { val: "right", icon: "➡" },
            { val: "justify", icon: "☰" },
          ].map(({ val, icon }) => (
            <button
              key={val}
              className={`style-toggle-btn ${align === val ? "active" : ""}`}
              onClick={() => update({ textAlign: val })}
              title={val}
            >
              {icon}
            </button>
          ))}
        </div>
      </div>

      {/* ── Vertical alignment ── */}
      <div>
        <div className="ctrl-label">Alignment (vertical)</div>
        <div style={{ display: "flex", gap: 6 }}>
          {[
            { val: "top", label: "Top" },
            { val: "center", label: "Middle" },
            { val: "bottom", label: "Bottom" },
          ].map(({ val, label }) => (
            <button
              key={val}
              className={`style-toggle-btn ${vAlign === val ? "active" : ""}`}
              onClick={() => update({ textVAlign: val })}
              style={{ fontSize: 11, padding: "6px 8px" }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Padding ── */}
      <div>
        <div
          className="ctrl-label"
          style={{ display: "flex", justifyContent: "space-between" }}
        >
          <span>Padding</span>
          <span style={{ color: "var(--accent)", fontWeight: 600 }}>
            {padding}px
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={120}
          step={2}
          value={padding}
          onChange={(e) => update({ textPadding: parseInt(e.target.value) })}
          className="ctrl-range"
        />
      </div>

      {/* ── Text color ── */}
      <div>
        <div className="ctrl-label">Text Color</div>
        <div
          style={{ display: "flex", flexWrap: "wrap", gap: 5, marginBottom: 8 }}
        >
          {COLORS.map((c) => (
            <div
              key={c}
              onClick={() => update({ textColor: c })}
              style={{
                width: 22,
                height: 22,
                borderRadius: 4,
                background: c,
                cursor: "pointer",
                border:
                  color === c
                    ? "2px solid var(--accent)"
                    : "1.5px solid rgba(255,255,255,0.15)",
              }}
            />
          ))}
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input
            type="color"
            value={color}
            onChange={(e) => update({ textColor: e.target.value })}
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
            value={color}
            onChange={(e) => update({ textColor: e.target.value })}
            placeholder="#ffffff"
            className="ctrl-input"
            style={{ flex: 1 }}
          />
        </div>
      </div>

      {/* ── Panel background ── */}
      <div style={{ borderTop: "1px solid var(--border)", paddingTop: 12 }}>
        <div className="ctrl-label">Panel Background</div>
        <div
          style={{ display: "flex", flexWrap: "wrap", gap: 5, marginBottom: 8 }}
        >
          {BG_COLORS.map((c) => (
            <div
              key={c}
              onClick={() => update({ bgColor: c })}
              style={{
                width: 22,
                height: 22,
                borderRadius: 4,
                background: c,
                cursor: "pointer",
                border:
                  bgColor === c
                    ? "2px solid var(--accent)"
                    : "1.5px solid rgba(255,255,255,0.15)",
              }}
            />
          ))}
        </div>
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
            placeholder="#111111"
            className="ctrl-input"
            style={{ flex: 1 }}
          />
        </div>
      </div>

      {/* ── Text Rotation (rotates the text block inside the panel) ── */}
      {(() => {
        const ROT_OPTIONS = [0, 90, 180, 270];
        const textRot = panel.textRotation ?? 0;
        return (
          <div style={{ borderTop: "1px solid var(--border)", paddingTop: 12 }}>
            <div className="ctrl-label" style={{ marginBottom: 8 }}>
              Text Rotation
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              {ROT_OPTIONS.map((deg) => (
                <button
                  key={deg}
                  onClick={() => update({ textRotation: deg })}
                  style={{
                    flex: 1,
                    padding: "7px 4px",
                    borderRadius: 6,
                    border: "1px solid",
                    borderColor:
                      textRot === deg ? "var(--accent)" : "var(--border2)",
                    background:
                      textRot === deg ? "rgba(79,70,229,0.1)" : "var(--bg3)",
                    color: textRot === deg ? "var(--accent)" : "var(--text2)",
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
            {textRot !== 0 && (
              <div
                style={{ marginTop: 6, fontSize: 11, color: "var(--text3)" }}
              >
                The text block rotates inside the panel. The panel itself stays
                in place.
              </div>
            )}
          </div>
        );
      })()}

      {/* ── Animation (identical to floating-text toolbar) ── */}
      {(() => {
        const anim = panel.textAnimation || {
          type: "none",
          duration: 1,
          delay: 0,
          loop: false,
        };
        const updateAnim = (patch) =>
          update({ textAnimation: { ...anim, ...patch } });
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
                {TEXT_ANIMATION_OPTIONS.map((o) => (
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
                    id="panel-anim-loop"
                    checked={!!anim.loop}
                    onChange={(e) => updateAnim({ loop: e.target.checked })}
                    style={{
                      accentColor: "var(--accent)",
                      width: 14,
                      height: 14,
                    }}
                  />
                  <label
                    htmlFor="panel-anim-loop"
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
