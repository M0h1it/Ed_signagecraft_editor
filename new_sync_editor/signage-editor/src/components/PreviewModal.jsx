import { useEffect, useState } from "react";
import { toast } from "../ui/alerts.jsx";
import JSZip from "jszip";
import { saveAs } from "file-saver";
import {
  generateExportZip,
  buildTreeHTML,
  buildTextLayersHTML,
  buildFontImports,
  buildAnimationKeyframes,
  VIDEO_KICK_SCRIPT,
} from "../utils/exportHTML.js";
import { flattenTree } from "../utils/treeLayout.js";

const PANEL_COLORS = [
  "#e8ff47",
  "#b8f5a0",
  "#60e0ff",
  "#ff9f5a",
  "#ff7eb3",
  "#c4b5fd",
  "#fdba74",
  "#6ee7b7",
  "#7dd3fc",
  "#fca5a5",
  "#a3e635",
  "#fb923c",
  "#e879f9",
  "#38bdf8",
  "#4ade80",
  "#f472b6",
];

function getLeafIds(node) {
  if (node.type === "leaf") return [node.id];
  return node.children.flatMap(getLeafIds);
}

// Get pixel dims of each leaf in design space (for wall media crop)
function getLeafPixelDims(tree, canvasW, canvasH) {
  const out = {};
  function walk(node, x, y, w, h) {
    if (node.type === "leaf") {
      out[node.id] = { w, h, x, y };
      return;
    }
    const { direction, ratios, children } = node;
    let cursor = 0;
    children.forEach((c, i) => {
      const r = ratios[i];
      if (direction === "horizontal") {
        walk(c, x + cursor, y, w * r, h);
        cursor += w * r;
      } else {
        walk(c, x, y + cursor, w, h * r);
        cursor += h * r;
      }
    });
  }
  walk(tree, 0, 0, canvasW, canvasH);
  return out;
}

export default function PreviewModal({
  orientation,
  divisionTree,
  panels,
  textLayers,
  onClose,
  projectName,
  videoWall,
  wallMedia,
}) {
  const { w: canvasW, h: canvasH, rotationDeg = 0, label } = orientation;
  const isSwapped = rotationDeg === 90 || rotationDeg === 270;

  const [exporting, setExporting] = useState(false);
  const [activeScreen, setActiveScreen] = useState({ row: 0, col: 0 });
  // For wall media preview toggle
  const [wallPreviewMode, setWallPreviewMode] = useState("full"); // "full" | "crop"

  const handleDownload = async () => {
    setExporting(true);
    try {
      if (videoWall) {
        // ONE full ZIP — whole wall in a single bundle; player slices per screen.
        const design = {
          projectName: projectName || label,
          canvasW, canvasH, rotationDeg,
          divisionTree, panels, textLayers, wallMedia,
        };
        const { buildBundle } = await import("../api/buildBundle.js");
        const { html, assets } = buildBundle(design);
        const zip = new JSZip();
        zip.file("index.html", html);
        for (const a of assets) zip.file(a.name, a.file);
        const blob = await zip.generateAsync({ type: "blob" });
        saveAs(blob, `${(projectName || label || "wall").replace(/[^a-z0-9_\-]+/gi, "_")}.zip`);
        toast.success("Downloaded", `Full-wall ZIP (${videoWall.cols}×${videoWall.rows}).`);
      } else {
        await generateExportZip(JSZip, saveAs, {
          projectName: projectName || label,
          canvasW,
          canvasH,
          rotationDeg,
          divisionTree,
          panels,
          textLayers,
        });
      }
    } catch (err) {
      toast.error("Export failed", err.message);
    }
    setExporting(false);
  };

  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => {
    const handler = () =>
      setVp({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", handler);
    return () => window.removeEventListener("resize", handler);
  }, []);

  useEffect(() => {
    const handler = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  // ── Dimensions ──────────────────────────────────────────────
  // Wall media full view: show entire canvas
  // Wall media crop view / single screen: show one screen's portion
  const showFullWall = wallMedia && wallPreviewMode === "full";
  const previewW = showFullWall
    ? isSwapped
      ? canvasH
      : canvasW
    : videoWall
      ? videoWall.screenW
      : isSwapped
        ? canvasH
        : canvasW;
  const previewH = showFullWall
    ? isSwapped
      ? canvasW
      : canvasH
    : videoWall
      ? videoWall.screenH
      : isSwapped
        ? canvasW
        : canvasH;

  const maxW = vp.w - 80;
  const maxH = vp.h - 220;
  const scale = Math.min(maxW / previewW, maxH / previewH, 1);

  const dispPhysW = Math.round(previewW * scale);
  const dispPhysH = Math.round(previewH * scale);

  const physW = isSwapped ? canvasH : canvasW;
  const physH = isSwapped ? canvasW : canvasH;
  const dispLogW = Math.round(physW * scale);
  const dispLogH = Math.round(physH * scale);

  // Offset to show active screen (crop view)
  const screenOffsetX =
    !showFullWall && videoWall
      ? activeScreen.col * videoWall.screenW * scale
      : 0;
  const screenOffsetY =
    !showFullWall && videoWall
      ? activeScreen.row * videoWall.screenH * scale
      : 0;

  const rects = flattenTree(divisionTree, 0, 0, dispLogW, dispLogH);
  const leafIds = getLeafIds(divisionTree);
  const leafPixDims = getLeafPixelDims(divisionTree, canvasW, canvasH);

  const PREVIEW_KEYFRAMES = `
    @keyframes sc-fadeIn{from{opacity:0}to{opacity:1}}
    @keyframes sc-zoomIn{from{opacity:0;transform:scale(0.6)}to{opacity:1;transform:scale(1)}}
    @keyframes sc-slideUp{from{opacity:0;transform:translateY(40px)}to{opacity:1;transform:translateY(0)}}
    @keyframes sc-slideDown{from{opacity:0;transform:translateY(-40px)}to{opacity:1;transform:translateY(0)}}
    @keyframes sc-slideLeft{from{opacity:0;transform:translateX(60px)}to{opacity:1;transform:translateX(0)}}
    @keyframes sc-slideRight{from{opacity:0;transform:translateX(-60px)}to{opacity:1;transform:translateX(0)}}
    @keyframes sc-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.08)}}
    @keyframes sc-blink{0%,100%{opacity:1}50%{opacity:0}}
    @keyframes sc-bounce{0%,100%{transform:translateY(0)}40%{transform:translateY(-18px)}60%{transform:translateY(-9px)}}
    @keyframes sc-typewriter{from{width:0}to{width:100%}}
  `;

  return (
    <>
      <style>{PREVIEW_KEYFRAMES}</style>
      <div
        style={{
          position: "fixed",
          inset: 0,
          background: "rgba(20,26,40,0.55)",
          backdropFilter: "blur(8px)",
          zIndex: 1000,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "flex-start",
          paddingTop: 64,
          gap: 10,
          overflowY: "auto",
        }}
        onClick={onClose}
      >
        {/* Top bar */}
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            zIndex: 10,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "12px 24px",
            background: "rgba(12,12,15,0.95)",
            borderBottom: "1px solid rgba(255,255,255,0.07)",
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div>
            <span
              style={{
                fontWeight: 700,
                fontSize: 14,
                fontFamily: "var(--font-display)",
              }}
            >
              Preview
            </span>
            <span
              style={{ fontSize: 12, color: "var(--text3)", marginLeft: 12 }}
            >
              {canvasW}×{canvasH} · {label}
              {rotationDeg !== 0 && ` · ${rotationDeg}° rotation`}
              {videoWall && ` · ${videoWall.cols}×${videoWall.rows} wall`}
              {wallMedia && ` · Full Wall ${wallMedia.type}`}
            </span>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              onClick={handleDownload}
              disabled={exporting}
              style={{
                background: "var(--accent)",
                border: "none",
                borderRadius: 8,
                color: "#000",
                padding: "6px 16px",
                fontSize: 13,
                cursor: "pointer",
                fontFamily: "var(--font-body)",
                fontWeight: 700,
                opacity: exporting ? 0.6 : 1,
              }}
            >
              {exporting
                ? "Building..."
                : videoWall
                  ? `⬇ ${videoWall.cols * videoWall.rows} ZIPs`
                  : "⬇ Download ZIP"}
            </button>
            <button
              onClick={onClose}
              style={{
                background: "var(--bg3)",
                border: "1px solid var(--border2)",
                borderRadius: 8,
                color: "var(--text)",
                padding: "6px 16px",
                fontSize: 13,
                cursor: "pointer",
                fontFamily: "var(--font-body)",
              }}
            >
              ✕ Close{" "}
              <span
                style={{ fontSize: 11, color: "var(--text3)", marginLeft: 4 }}
              >
                Esc
              </span>
            </button>
          </div>
        </div>

        {/* Controls row */}
        <div
          style={{
            display: "flex",
            gap: 8,
            flexWrap: "wrap",
            justifyContent: "center",
            alignItems: "center",
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Wall media view toggle */}
          {wallMedia && videoWall && (
            <div
              style={{
                display: "flex",
                gap: 4,
                background: "var(--bg2)",
                borderRadius: 8,
                padding: 3,
                border: "1px solid var(--border2)",
              }}
            >
              {["full", "crop"].map((mode) => (
                <button
                  key={mode}
                  onClick={() => setWallPreviewMode(mode)}
                  style={{
                    padding: "4px 12px",
                    borderRadius: 6,
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: "pointer",
                    border: "none",
                    background:
                      wallPreviewMode === mode
                        ? "var(--accent)"
                        : "transparent",
                    color: wallPreviewMode === mode ? "#000" : "var(--text2)",
                  }}
                >
                  {mode === "full" ? "Full Wall" : "Per Screen"}
                </button>
              ))}
            </div>
          )}

          {/* Screen switcher for crop view */}
          {videoWall && (!wallMedia || wallPreviewMode === "crop") && (
            <>
              <span style={{ fontSize: 11, color: "var(--text3)" }}>
                Screen:
              </span>
              {Array.from({ length: videoWall.rows }).map((_, row) =>
                Array.from({ length: videoWall.cols }).map((_, col) => {
                  const isActive =
                    activeScreen.row === row && activeScreen.col === col;
                  return (
                    <button
                      key={`${row}-${col}`}
                      onClick={() => setActiveScreen({ row, col })}
                      style={{
                        padding: "4px 10px",
                        borderRadius: 6,
                        fontSize: 11,
                        fontWeight: 700,
                        cursor: "pointer",
                        border: "1.5px solid",
                        borderColor: isActive
                          ? "var(--accent)"
                          : "var(--border2)",
                        background: isActive
                          ? "rgba(79,70,229,0.15)"
                          : "var(--bg2)",
                        color: isActive ? "var(--accent)" : "var(--text2)",
                      }}
                    >
                      {row + 1},{col + 1}
                    </button>
                  );
                }),
              )}
            </>
          )}
        </div>

        {/* Preview container */}
        <div
          style={{
            width: dispPhysW,
            height: dispPhysH,
            position: "relative",
            flexShrink: 0,
            overflow: "hidden",
            borderRadius: 4,
            boxShadow:
              "0 0 0 1px rgba(255,255,255,0.25), 0 30px 70px rgba(16,24,40,0.45)",
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Full canvas, shifted to show active screen (crop) or full (full wall) */}
          <div
            style={{
              width: dispLogW,
              height: dispLogH,
              position: "absolute",
              left: -screenOffsetX,
              top: -screenOffsetY,
              transform:
                rotationDeg !== 0 ? `rotate(${rotationDeg}deg)` : undefined,
              transformOrigin: "center center",
              overflow: "visible",
            }}
          >
            {/* Wall media — full canvas behind everything */}
            {wallMedia && (
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  overflow: "hidden",
                  zIndex: 0,
                }}
              >
                {wallMedia.type === "video" ? (
                  <video
                    src={wallMedia.url}
                    muted
                    autoPlay
                    loop
                    playsInline
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: wallMedia.fit || "cover",
                      display: "block",
                    }}
                  />
                ) : (
                  <img
                    src={wallMedia.url}
                    alt=""
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: wallMedia.fit || "cover",
                      display: "block",
                    }}
                  />
                )}
              </div>
            )}

            {/* Panel grid — only show when no wall media */}
            {!wallMedia &&
              rects.map((rect) => {
                const ci = leafIds.indexOf(rect.id);
                const p = panels[rect.id] || {};
                return (
                  <div
                    key={rect.id}
                    style={{
                      position: "absolute",
                      left: rect.x,
                      top: rect.y,
                      width: rect.w,
                      height: rect.h,
                      background: p.bgColor || "#111",
                      overflow: "hidden",
                    }}
                  >
                    {p.mode === "text" &&
                      (() => {
                        const justify =
                          p.textVAlign === "top"
                            ? "flex-start"
                            : p.textVAlign === "bottom"
                              ? "flex-end"
                              : "center";
                        const txtRot = p.textRotation ?? 0;
                        const tAnim = p.textAnimation;
                        const txtAnimStyle =
                          tAnim && tAnim.type && tAnim.type !== "none"
                            ? {
                                animation: `sc-${tAnim.type} ${tAnim.duration || 1}s ${tAnim.delay || 0}s ${tAnim.loop ? "infinite" : "1"} ${tAnim.loop ? "none" : "forwards"} ${tAnim.type === "typewriter" ? "steps(40,end)" : "ease"}`,
                                ...(tAnim.type === "typewriter"
                                  ? { overflow: "hidden", whiteSpace: "nowrap" }
                                  : {}),
                              }
                            : {};
                        const innerDiv = (
                          <div
                            style={{
                              width: "100%",
                              height: "100%",
                              display: "flex",
                              flexDirection: "column",
                              justifyContent: justify,
                              alignItems: "stretch",
                              padding: (p.textPadding ?? 24) * scale,
                              fontFamily: `'${p.textFontFamily || "Inter"}', sans-serif`,
                              fontSize: (p.textFontSize || 48) * scale,
                              color: p.textColor || "#ffffff",
                              textAlign: p.textAlign || "center",
                              lineHeight: p.textLineHeight || 1.3,
                              letterSpacing: (p.textLetterSpacing || 0) * scale,
                              fontWeight: p.textBold ? 700 : 400,
                              fontStyle: p.textItalic ? "italic" : "normal",
                              textDecoration: p.textUnderline
                                ? "underline"
                                : "none",
                              wordBreak: "break-word",
                              whiteSpace: "pre-wrap",
                              overflow: "hidden",
                              boxSizing: "border-box",
                              ...txtAnimStyle,
                            }}
                          >
                            {p.text || ""}
                          </div>
                        );
                        if (txtRot !== 0)
                          return (
                            <div
                              style={{
                                width: "100%",
                                height: "100%",
                                transform: `rotate(${txtRot}deg)`,
                                transformOrigin: "center center",
                                overflow: "hidden",
                              }}
                            >
                              {innerDiv}
                            </div>
                          );
                        return innerDiv;
                      })()}
                    {p.url &&
                      p.type === "video" &&
                      (() => {
                        const fit = p.fit || "cover",
                          zoom = p.zoom || 1,
                          panX = p.panX ?? 50,
                          panY = p.panY ?? 50,
                          cRot = p.contentRotation ?? 0;
                        const vs = {
                          width: "100%",
                          height: "100%",
                          objectFit: fit,
                          display: "block",
                          ...(zoom !== 1
                            ? {
                                transform: `scale(${zoom})`,
                                transformOrigin: `${panX}% ${panY}%`,
                              }
                            : { objectPosition: `${panX}% ${panY}%` }),
                        };
                        if (!cRot)
                          return (
                            <video
                              src={p.url}
                              autoPlay
                              muted
                              loop
                              playsInline
                              style={vs}
                            />
                          );
                        const iW = rect.h,
                          iH = rect.w,
                          oL = (rect.w - iW) / 2,
                          oT = (rect.h - iH) / 2;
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
                                left: oL,
                                top: oT,
                                width: iW,
                                height: iH,
                                transform: `rotate(${cRot}deg)`,
                                transformOrigin: "center center",
                                overflow: "hidden",
                              }}
                            >
                              <video
                                src={p.url}
                                autoPlay
                                muted
                                loop
                                playsInline
                                style={vs}
                              />
                            </div>
                          </div>
                        );
                      })()}
                    {p.url &&
                      p.type === "image" &&
                      (() => {
                        const fit = p.fit || "cover",
                          zoom = p.zoom || 1,
                          panX = p.panX ?? 50,
                          panY = p.panY ?? 50,
                          cRot = p.contentRotation ?? 0;
                        const cropStyle = p.crop
                          ? {
                              clipPath: `inset(${p.crop.top}% ${p.crop.right}% ${p.crop.bottom}% ${p.crop.left}%)`,
                            }
                          : {};
                        const base = {
                          width: "100%",
                          height: "100%",
                          objectFit: fit,
                          display: "block",
                        };
                        const is =
                          zoom !== 1
                            ? {
                                ...base,
                                transform: `scale(${zoom})`,
                                transformOrigin: `${panX}% ${panY}%`,
                                ...cropStyle,
                              }
                            : {
                                ...base,
                                objectPosition: `${panX}% ${panY}%`,
                                ...cropStyle,
                              };
                        const anim = p.mediaAnimation;
                        const animStyle =
                          anim && anim.type && anim.type !== "none"
                            ? {
                                animation: `sc-${anim.type} ${anim.duration || 1}s ${anim.delay || 0}s ${anim.loop ? "infinite" : "1"} ${anim.loop ? "none" : "forwards"} ease`,
                              }
                            : {};
                        if (!cRot)
                          return (
                            <div
                              style={{
                                width: "100%",
                                height: "100%",
                                overflow: "hidden",
                                ...animStyle,
                              }}
                            >
                              <img src={p.url} alt="" style={is} />
                            </div>
                          );
                        const iW = rect.h,
                          iH = rect.w,
                          oL = (rect.w - iW) / 2,
                          oT = (rect.h - iH) / 2;
                        return (
                          <div
                            style={{
                              width: "100%",
                              height: "100%",
                              overflow: "hidden",
                              position: "relative",
                              ...animStyle,
                            }}
                          >
                            <div
                              style={{
                                position: "absolute",
                                left: oL,
                                top: oT,
                                width: iW,
                                height: iH,
                                transform: `rotate(${cRot}deg)`,
                                transformOrigin: "center center",
                                overflow: "hidden",
                              }}
                            >
                              <img src={p.url} alt="" style={is} />
                            </div>
                          </div>
                        );
                      })()}
                    {!p.url && p.mode !== "text" && (
                      <div
                        style={{
                          width: "100%",
                          height: "100%",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          background: "rgba(255,255,255,0.02)",
                        }}
                      >
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            letterSpacing: 1,
                            color: `${PANEL_COLORS[ci % PANEL_COLORS.length]}55`,
                          }}
                        >
                          P{ci + 1}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}

            {/* Text layers — always on top */}
            {(textLayers || []).map((t) => {
              const lAnim = t.animation;
              const layerAnimStyle =
                lAnim && lAnim.type && lAnim.type !== "none"
                  ? {
                      animation: `sc-${lAnim.type} ${lAnim.duration || 1}s ${lAnim.delay || 0}s ${lAnim.loop ? "infinite" : "1"} ${lAnim.loop ? "none" : "forwards"} ${lAnim.type === "typewriter" ? "steps(40,end)" : "ease"}`,
                      ...(lAnim.type === "typewriter"
                        ? { overflow: "hidden", whiteSpace: "nowrap" }
                        : {}),
                    }
                  : {};
              const layerRotStyle =
                t.rotation && t.rotation !== 0
                  ? {
                      transform: `rotate(${t.rotation}deg)`,
                      transformOrigin: "center center",
                    }
                  : {};
              const textContent = (
                <div
                  style={{
                    fontSize: (t.fontSize / canvasW) * dispLogW,
                    fontFamily: t.fontFamily || "sans-serif",
                    color: t.color || "#fff",
                    textAlign: t.align || "left",
                    lineHeight: t.lineHeight || 1.3,
                    fontWeight: t.bold ? 700 : t.fontWeight || 400,
                    fontStyle: t.italic ? "italic" : "normal",
                    textDecoration: t.underline ? "underline" : "none",
                    whiteSpace: "pre-wrap",
                    ...layerAnimStyle,
                  }}
                  dangerouslySetInnerHTML={{ __html: t.html || t.text || "" }}
                />
              );
              return (
                <div
                  key={t.id}
                  style={{
                    position: "absolute",
                    left: (t.x / canvasW) * dispLogW,
                    top: (t.y / canvasH) * dispLogH,
                    width: Math.min(
                      (t.w / canvasW) * dispLogW,
                      dispLogW - (t.x / canvasW) * dispLogW,
                    ),
                    height: t.h ? (t.h / canvasH) * dispLogH : undefined,
                    pointerEvents: "none",
                    zIndex: 10,
                    overflow: "hidden",
                    wordBreak: "break-word",
                    ...layerRotStyle,
                  }}
                >
                  {textContent}
                </div>
              );
            })}

            {/* Wall grid lines (full view only) */}
            {wallMedia && wallPreviewMode === "full" && videoWall && (
              <>
                {Array.from({ length: videoWall.cols - 1 }).map((_, i) => (
                  <div
                    key={`c${i}`}
                    style={{
                      position: "absolute",
                      left: (i + 1) * videoWall.screenW * scale,
                      top: 0,
                      bottom: 0,
                      width: 2,
                      background: "rgba(79,70,229,0.7)",
                      pointerEvents: "none",
                      zIndex: 20,
                    }}
                  />
                ))}
                {Array.from({ length: videoWall.rows - 1 }).map((_, i) => (
                  <div
                    key={`r${i}`}
                    style={{
                      position: "absolute",
                      top: (i + 1) * videoWall.screenH * scale,
                      left: 0,
                      right: 0,
                      height: 2,
                      background: "rgba(79,70,229,0.7)",
                      pointerEvents: "none",
                      zIndex: 20,
                    }}
                  />
                ))}
                {Array.from({ length: videoWall.rows }).map((_, row) =>
                  Array.from({ length: videoWall.cols }).map((_, col) => (
                    <div
                      key={`l${row}${col}`}
                      style={{
                        position: "absolute",
                        left: col * videoWall.screenW * scale + 4,
                        top: row * videoWall.screenH * scale + 4,
                        background: "rgba(79,70,229,0.85)",
                        color: "#000",
                        fontSize: 9,
                        fontWeight: 700,
                        padding: "1px 4px",
                        borderRadius: 3,
                        pointerEvents: "none",
                        zIndex: 21,
                        lineHeight: 1.4,
                      }}
                    >
                      {row + 1},{col + 1}
                    </div>
                  )),
                )}
              </>
            )}
          </div>

          {/* Screen border */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              border: "2px solid rgba(255,255,255,0.12)",
              borderRadius: 4,
              pointerEvents: "none",
              zIndex: 30,
            }}
          />
        </div>

        {/* Info bar */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            fontSize: 12,
            color: "var(--text3)",
            flexWrap: "wrap",
            justifyContent: "center",
            paddingBottom: 16,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <span
            style={{
              padding: "4px 12px",
              borderRadius: 999,
              background: "rgba(255,255,255,0.05)",
              border: "1px solid rgba(255,255,255,0.08)",
            }}
          >
            {label}
          </span>
          {rotationDeg !== 0 && (
            <span
              style={{
                padding: "4px 12px",
                borderRadius: 999,
                background: "rgba(79,70,229,0.07)",
                border: "1px solid rgba(79,70,229,0.15)",
                color: "var(--accent)",
              }}
            >
              {rotationDeg}° — physical rotation
            </span>
          )}
          {wallMedia && (
            <span
              style={{
                padding: "4px 12px",
                borderRadius: 999,
                background: "rgba(79,70,229,0.07)",
                border: "1px solid rgba(79,70,229,0.15)",
                color: "var(--accent)",
              }}
            >
              Full Wall {wallMedia.type} — yellow lines = screen boundaries
            </span>
          )}
          <span style={{ opacity: 0.4 }}>Click outside or Esc to close</span>
        </div>
      </div>
    </>
  );
}