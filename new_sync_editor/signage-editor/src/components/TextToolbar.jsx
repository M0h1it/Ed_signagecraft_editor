import { useState, useMemo } from "react";
import { TEXT_ANIMATION_OPTIONS } from "../utils/exportHTML.js";
import { GOOGLE_FONTS, FONT_FAMILIES } from "../utils/fonts.js";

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

const ROT_OPTIONS = [0, 90, 180, 270];

export default function TextToolbar({ layer, onChange }) {
  const [customColor, setCustomColor] = useState(layer?.color || "#ffffff");
  const [fontFilter, setFontFilter] = useState("");
  const [fontCategory, setFontCategory] = useState("all");

  if (!layer)
    return (
      <div style={{ color: "var(--text3)", fontSize: 12, padding: "8px 0" }}>
        Select a text layer to edit it.
      </div>
    );

  const update = (patch) => onChange({ ...layer, ...patch });
  const anim = layer.animation || {
    type: "none",
    duration: 1,
    delay: 0,
    loop: false,
  };
  const updateAnim = (patch) => update({ animation: { ...anim, ...patch } });
  const textRot = layer.rotation ?? 0;

  // ── Filterable font list ───────────────────────────────────────────────────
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

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {/* ─── Font picker with category filter + search ─── */}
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
          value={layer.fontFamily || "DM Sans"}
          onChange={(e) => update({ fontFamily: e.target.value })}
          className="ctrl-select"
          size={6}
          style={{ height: 130 }}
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
        <div style={{ marginTop: 6, fontSize: 11, color: "var(--text3)" }}>
          Selected:{" "}
          <span
            style={{
              color: "var(--accent)",
              fontFamily: `"${layer.fontFamily}"`,
            }}
          >
            {layer.fontFamily}
          </span>
        </div>
      </div>

      {/* Size + Line Height */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <div>
          <div className="ctrl-label">Size (px)</div>
          <input
            type="number"
            min={8}
            max={500}
            value={layer.fontSize || 48}
            onChange={(e) =>
              update({ fontSize: Math.max(8, parseInt(e.target.value) || 48) })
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
            value={layer.lineHeight || 1.3}
            onChange={(e) =>
              update({ lineHeight: parseFloat(e.target.value) || 1.3 })
            }
            className="ctrl-input"
          />
        </div>
      </div>

      {/* Letter Spacing */}
      <div>
        <div
          className="ctrl-label"
          style={{ display: "flex", justifyContent: "space-between" }}
        >
          <span>Letter Spacing</span>
          <span style={{ color: "var(--accent)", fontWeight: 600 }}>
            {layer.letterSpacing || 0}px
          </span>
        </div>
        <input
          type="range"
          min={-5}
          max={20}
          step={0.5}
          value={layer.letterSpacing || 0}
          onChange={(e) =>
            update({ letterSpacing: parseFloat(e.target.value) })
          }
          className="ctrl-range"
        />
      </div>

      {/* Style toggles */}
      <div>
        <div className="ctrl-label">Style</div>
        <div style={{ display: "flex", gap: 6 }}>
          {[
            { key: "bold", label: "B", s: { fontWeight: 700 } },
            { key: "italic", label: "I", s: { fontStyle: "italic" } },
            {
              key: "underline",
              label: "U",
              s: { textDecoration: "underline" },
            },
          ].map(({ key, label, s }) => (
            <button
              key={key}
              className={`style-toggle-btn ${layer[key] ? "active" : ""}`}
              onClick={() => update({ [key]: !layer[key] })}
              style={s}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Alignment */}
      <div>
        <div className="ctrl-label">Alignment</div>
        <div style={{ display: "flex", gap: 6 }}>
          {[
            { val: "left", icon: "⬅" },
            { val: "center", icon: "↔" },
            { val: "right", icon: "➡" },
            { val: "justify", icon: "☰" },
          ].map(({ val, icon }) => (
            <button
              key={val}
              className={`style-toggle-btn ${(layer.align || "left") === val ? "active" : ""}`}
              onClick={() => update({ align: val })}
              title={val}
            >
              {icon}
            </button>
          ))}
        </div>
      </div>

      {/* Color */}
      <div>
        <div className="ctrl-label">Color</div>
        <div
          style={{ display: "flex", flexWrap: "wrap", gap: 5, marginBottom: 8 }}
        >
          {COLORS.map((c) => (
            <div
              key={c}
              onClick={() => {
                update({ color: c });
                setCustomColor(c);
              }}
              style={{
                width: 22,
                height: 22,
                borderRadius: 4,
                background: c,
                cursor: "pointer",
                border:
                  (layer.color || "#ffffff") === c
                    ? "2px solid var(--accent)"
                    : "1.5px solid rgba(255,255,255,0.15)",
              }}
            />
          ))}
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input
            type="color"
            value={customColor}
            onChange={(e) => {
              setCustomColor(e.target.value);
              update({ color: e.target.value });
            }}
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
            value={layer.color || "#ffffff"}
            onChange={(e) => update({ color: e.target.value })}
            placeholder="#ffffff"
            className="ctrl-input"
            style={{ flex: 1 }}
          />
        </div>
      </div>

      {/* ── Text Rotation ── */}
      <div style={{ borderTop: "1px solid var(--border)", paddingTop: 12 }}>
        <div className="ctrl-label" style={{ marginBottom: 8 }}>
          Text Rotation
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          {ROT_OPTIONS.map((deg) => (
            <button
              key={deg}
              onClick={() => update({ rotation: deg })}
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
          <div style={{ marginTop: 6, fontSize: 11, color: "var(--text3)" }}>
            Bounding box rotates with the text — resize handles still work as
            expected.
          </div>
        )}
      </div>

      {/* ── Animation ── */}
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
                    updateAnim({ duration: parseFloat(e.target.value) || 1 })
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
                id="anim-loop"
                checked={!!anim.loop}
                onChange={(e) => updateAnim({ loop: e.target.checked })}
                style={{ accentColor: "var(--accent)", width: 14, height: 14 }}
              />
              <label
                htmlFor="anim-loop"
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
    </div>
  );
}
