import { useMemo } from "react";

/**
 * TextLayer
 * ---------------------------------------------------------------------------
 * Renders a draggable / resizable text layer on the editor canvas.
 *
 * Key behaviours:
 *   • The OUTER bounding box rotates with `layer.rotation` so the dashed
 *     selection border always wraps the visible text.
 *   • Width and height are stored in LOGICAL canvas px (not screen px) — they
 *     get multiplied by `scale` on render.
 *   • Drag / resize math inverse-rotates the screen delta by the canvas's
 *     `rotationDeg` AND the text's own `rotation` (so dragging the right
 *     handle widens the text even when text is rotated 90°).
 *   • Resize handles are always rendered AT the screen corners of the
 *     post-rotation bounding box, so they remain reachable for the user.
 */

const MIN_W = 60;
const MIN_H = 30;

export default function TextLayer({
  layer,
  scale,
  rotationDeg = 0,
  isSelected,
  onSelect,
  onChange,
  onDelete,
}) {
  const sx = layer.x * scale;
  const sy = layer.y * scale;
  const sw = layer.w * scale;
  const sh = (layer.h || 80) * scale;
  const textRot = layer.rotation ?? 0;

  // ── Map a screen-space delta into LOGICAL canvas coordinates ──────────────
  // The canvas itself may be physically rotated (rotationDeg); the text layer
  // may additionally have its own rotation. For drag (moving the WHOLE box)
  // we invert only the CANVAS rotation. For resize handles attached to the
  // edges of a rotated text box, we invert BOTH rotations so dragging the
  // right edge actually grows width regardless of orientation.
  const toLogical = (dxScreen, dyScreen, includeTextRot = false) => {
    const totalDeg = includeTextRot ? rotationDeg + textRot : rotationDeg;
    const rad = (-totalDeg * Math.PI) / 180;
    return {
      dx: dxScreen * Math.cos(rad) - dyScreen * Math.sin(rad),
      dy: dxScreen * Math.sin(rad) + dyScreen * Math.cos(rad),
    };
  };

  const onMouseDownMove = (e) => {
    if (e.target.dataset.handle) return; // resize handles handle their own drag
    e.stopPropagation();
    onSelect(layer.id);
    const startX = e.clientX,
      startY = e.clientY;
    const origX = layer.x,
      origY = layer.y;
    const move = (me) => {
      const { dx, dy } = toLogical(
        (me.clientX - startX) / scale,
        (me.clientY - startY) / scale,
        false, // canvas rotation only — text rotation doesn't affect translation
      );
      onChange({
        ...layer,
        x: Math.round(origX + dx),
        y: Math.round(origY + dy),
      });
    };
    const up = () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  };

  const onMouseDownResizeW = (e) => {
    e.stopPropagation();
    onSelect(layer.id);
    const startX = e.clientX,
      startY = e.clientY;
    const origW = layer.w;
    const move = (me) => {
      const { dx } = toLogical(
        (me.clientX - startX) / scale,
        (me.clientY - startY) / scale,
        true, // include text rotation — right-handle = grow width along text's local X
      );
      onChange({ ...layer, w: Math.max(MIN_W, Math.round(origW + dx)) });
    };
    const up = () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  };

  const onMouseDownResizeH = (e) => {
    e.stopPropagation();
    onSelect(layer.id);
    const startX = e.clientX,
      startY = e.clientY;
    const origH = layer.h || 80;
    const move = (me) => {
      const { dy } = toLogical(
        (me.clientX - startX) / scale,
        (me.clientY - startY) / scale,
        true, // include text rotation — bottom-handle = grow height along text's local Y
      );
      onChange({ ...layer, h: Math.max(MIN_H, Math.round(origH + dy)) });
    };
    const up = () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  };

  // Corner resize (both width + height at once) ─────────────────────────────
  const onMouseDownResizeCorner = (e) => {
    e.stopPropagation();
    onSelect(layer.id);
    const startX = e.clientX,
      startY = e.clientY;
    const origW = layer.w,
      origH = layer.h || 80;
    const move = (me) => {
      const { dx, dy } = toLogical(
        (me.clientX - startX) / scale,
        (me.clientY - startY) / scale,
        true,
      );
      onChange({
        ...layer,
        w: Math.max(MIN_W, Math.round(origW + dx)),
        h: Math.max(MIN_H, Math.round(origH + dy)),
      });
    };
    const up = () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  };

  const textInnerStyle = useMemo(
    () => ({
      width: "100%",
      height: "100%",
      fontSize: layer.fontSize * scale,
      fontFamily: `"${layer.fontFamily || "DM Sans"}", sans-serif`,
      color: layer.color || "#fff",
      textAlign: layer.align || "left",
      lineHeight: layer.lineHeight || 1.3,
      letterSpacing: layer.letterSpacing
        ? `${layer.letterSpacing * scale}px`
        : undefined,
      fontWeight: layer.bold ? 700 : layer.fontWeight || 400,
      fontStyle: layer.italic ? "italic" : "normal",
      textDecoration: layer.underline ? "underline" : "none",
      whiteSpace: "pre-wrap",
      wordBreak: "break-word",
      pointerEvents: "none",
      userSelect: "none",
      overflow: "hidden",
    }),
    [
      layer.fontSize,
      layer.fontFamily,
      layer.color,
      layer.align,
      layer.lineHeight,
      layer.letterSpacing,
      layer.bold,
      layer.italic,
      layer.underline,
      layer.fontWeight,
      scale,
    ],
  );

  return (
    <div
      style={{
        position: "absolute",
        left: sx,
        top: sy,
        width: sw,
        height: sh,
        transform: textRot !== 0 ? `rotate(${textRot}deg)` : undefined,
        transformOrigin: "center center",
        cursor: "move",
        zIndex: isSelected ? 30 : 20,
        outline: isSelected
          ? "1.5px solid var(--accent)"
          : "1.5px dashed rgba(255,255,255,0.18)",
        borderRadius: 2,
        boxSizing: "border-box",
        overflow: "visible",
      }}
      onMouseDown={onMouseDownMove}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(layer.id);
      }}
    >
      <div
        style={textInnerStyle}
        // Render plain text (text might still arrive as html for backward-compat).
        // Replace newlines with <br> so multi-line input displays correctly.
        dangerouslySetInnerHTML={{
          __html: (layer.html || layer.text || "Text")
            .toString()
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/\n/g, "<br>"),
        }}
      />

      {isSelected && (
        <>
          {/* Width resize — right centre */}
          <div
            data-handle="w"
            onMouseDown={onMouseDownResizeW}
            style={{
              position: "absolute",
              right: -5,
              top: "50%",
              transform: "translateY(-50%)",
              width: 10,
              height: 26,
              background: "var(--accent)",
              borderRadius: 3,
              cursor: "ew-resize",
              zIndex: 31,
            }}
          />
          {/* Height resize — bottom centre */}
          <div
            data-handle="h"
            onMouseDown={onMouseDownResizeH}
            style={{
              position: "absolute",
              bottom: -5,
              left: "50%",
              transform: "translateX(-50%)",
              width: 26,
              height: 10,
              background: "var(--accent)",
              borderRadius: 3,
              cursor: "ns-resize",
              zIndex: 31,
            }}
          />
          {/* Corner resize — bottom-right */}
          <div
            data-handle="corner"
            onMouseDown={onMouseDownResizeCorner}
            style={{
              position: "absolute",
              bottom: -6,
              right: -6,
              width: 14,
              height: 14,
              background: "var(--accent)",
              borderRadius: 3,
              cursor: "nwse-resize",
              zIndex: 32,
              border: "1.5px solid #0c0c0f",
            }}
          />
          {/* Delete */}
          <div
            onMouseDown={(e) => {
              e.stopPropagation();
              onDelete(layer.id);
            }}
            style={{
              position: "absolute",
              top: -10,
              right: -10,
              width: 20,
              height: 20,
              background: "var(--danger)",
              borderRadius: "50%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 11,
              color: "#fff",
              fontWeight: 700,
              cursor: "pointer",
              zIndex: 32,
            }}
          >
            ✕
          </div>
        </>
      )}
    </div>
  );
}
