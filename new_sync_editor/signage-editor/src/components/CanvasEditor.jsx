import { useState, useRef, useEffect } from "react";
import JSZip from "jszip";
import { saveAs } from "file-saver";
import { flattenTree, assignSplitIds, cloneTree } from "../utils/treeLayout.js";
import { generateExportZip, buildTreeHTML, buildTextLayersHTML, buildFontImports, buildAnimationKeyframes, VIDEO_KICK_SCRIPT } from "../utils/exportHTML.js";
import { buildGoogleFontsUrl } from "../utils/fonts.js";
import useUndoRedo from "../utils/undoRedo.js";
import TextLayer from "./TextLayer.jsx";
import TextToolbar from "./TextToolbar.jsx";
import ImageControls from "./ImageControls.jsx";
import PanelTextControls from "./PanelTextControls.jsx";
import PreviewModal from "./PreviewModal.jsx";
import { toast } from "../ui/alerts.jsx";
import { api } from "../api/client.js";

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

function makeInitialEditorState(divisionTree) {
  return {
    tree: assignSplitIds(cloneTree(divisionTree)),
    panels: {},
    textLayers: [],
  };
}

let txtIdCounter = 1;
const newTxtId = () => `txt-${txtIdCounter++}`;

function getCanvasDimensions(canvasW, canvasH, rotationDeg, availW, availH) {
  const isSwapped = rotationDeg === 90 || rotationDeg === 270;
  const physW = isSwapped ? canvasH : canvasW;
  const physH = isSwapped ? canvasW : canvasH;
  const scale = Math.min((availW * 0.96) / physW, (availH * 0.96) / physH, 1);
  const dispPhysW = Math.round(physW * scale);
  const dispPhysH = Math.round(physH * scale);
  const dispLogW = isSwapped ? dispPhysH : dispPhysW;
  const dispLogH = isSwapped ? dispPhysW : dispPhysH;
  return { dispPhysW, dispPhysH, dispLogW, dispLogH, scale };
}

function getSplitHandles(node, x, y, w, h, result = []) {
  if (node.type === "leaf") return result;
  const { direction, ratios, children } = node;
  let cursor = 0;
  children.forEach((child, i) => {
    const cw = direction === "horizontal" ? w * ratios[i] : w;
    const ch = direction === "vertical" ? h * ratios[i] : h;
    const cx = direction === "horizontal" ? x + cursor : x;
    const cy = direction === "vertical" ? y + cursor : y;
    getSplitHandles(child, cx, cy, cw, ch, result);
    if (i < children.length - 1) {
      if (direction === "horizontal")
        result.push({
          dir: "horizontal",
          x: cx + cw,
          y: cy,
          w: 0,
          h: ch,
          splitNode: node,
          handleIdx: i,
        });
      else
        result.push({
          dir: "vertical",
          x: cx,
          y: cy + ch,
          w: cw,
          h: 0,
          splitNode: node,
          handleIdx: i,
        });
    }
    if (direction === "horizontal") cursor += cw;
    else cursor += ch;
  });
  return result;
}

function applyRatiosToSplit(root, splitId, newRatios) {
  if (!newRatios?.length) return root;
  const apply = (node) => {
    if (node.type === "split" && node.id === splitId)
      return { ...node, ratios: newRatios };
    if (node.type === "split")
      return { ...node, children: node.children.map(apply) };
    return node;
  };
  return apply(cloneTree(root));
}

function getLeafIds(node) {
  if (node.type === "leaf") return [node.id];
  return node.children.flatMap(getLeafIds);
}

function screenDeltaToLogical(dxScreen, dyScreen, rotationDeg) {
  const rad = (-rotationDeg * Math.PI) / 180;
  return {
    dx: dxScreen * Math.cos(rad) - dyScreen * Math.sin(rad),
    dy: dxScreen * Math.sin(rad) + dyScreen * Math.cos(rad),
  };
}

// ─── Compute the EXACT pixel dimensions of each leaf in design space ─────────
// Used for the "Frame size" indicator on the upload zone so users know what
// resolution to upload at (avoids quality loss / unnecessary upscale).
function getLeafPixelDims(tree, canvasW, canvasH) {
  const out = {};
  function walk(node, x, y, w, h) {
    if (node.type === "leaf") {
      out[node.id] = {
        w: Math.round(w),
        h: Math.round(h),
        x: Math.round(x),
        y: Math.round(y),
      };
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

// ─── Style builders for canvas preview (rotation-aware) ──────────────────────

function getContentRotWrapperStyle(cRot, panelW, panelH) {
  if (cRot === 0) return null;
  // For rectangular panels rotated 90/270, the visual bounding box swaps W/H.
  // The wrapper's overall box stays panelW × panelH, but the inner rotated
  // element is sized to the rotated bounding box, then `rotate()` brings it
  // back to fill the panel.
  return {
    position: "absolute",
    inset: 0,
    transform: `rotate(${cRot}deg)`,
    transformOrigin: "center center",
    overflow: "hidden",
  };
}

function getRotationFillScale(deg) {
  if (deg === 0 || deg === 180) return 1;
  // For 90/270, the wrapper is panel-sized but the inner box is rotated;
  // we need to scale up so the rotated box covers the panel.
  // For a generic deg, scale = max(|cos|+|sin| terms). But since we apply
  // rotate first via wrapper at inset:0, the inner content's "natural" box
  // is the panel — when rotated 90°, its visual box swaps. We need scale
  // such that visual fills the panel. For a panelW × panelH at 90°:
  //   visW = panelH, visH = panelW
  //   scaleX = panelW / visW = panelW / panelH
  //   scaleY = panelH / visH = panelH / panelW
  //   scale  = max(scaleX, scaleY)
  // The editor uses a square-ish handler; the EXPORT does the proper math
  // per-panel. Here we approximate using container's own aspect via JS, but
  // since we set inset:0 already covers it, no extra scale needed for img
  // with object-fit:cover (it'll auto-cover the rotated inner box).
  return 1;
}

function buildEditorImageStyle(p, panelW, panelH) {
  const fit = p.fit || "cover";
  const zoom = p.zoom || 1;
  const panX = p.panX ?? 50;
  const panY = p.panY ?? 50;
  const cRot = p.contentRotation ?? 0;
  const hasRot = cRot !== 0;
  const hasZoom = zoom !== 1;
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

  if (!hasRot) {
    const imgStyle = hasZoom
      ? {
          ...base,
          transform: `scale(${zoom})`,
          transformOrigin: `${panX}% ${panY}%`,
          ...cropStyle,
        }
      : { ...base, objectPosition: `${panX}% ${panY}%`, ...cropStyle };
    return { wrapperStyle: null, innerStyle: null, imgStyle };
  }

  // Rotation case: rotate a wrapper that's sized to panel's bounding box.
  const wrapperStyle = {
    width: "100%",
    height: "100%",
    overflow: "hidden",
    position: "relative",
  };
  // Inner box must be the ROTATED bounding box to fully cover panel.
  const isSwap = cRot === 90 || cRot === 270;
  const innerW = isSwap ? panelH : panelW;
  const innerH = isSwap ? panelW : panelH;
  const innerStyle = {
    position: "absolute",
    left: `${(panelW - innerW) / 2}px`,
    top: `${(panelH - innerH) / 2}px`,
    width: `${innerW}px`,
    height: `${innerH}px`,
    transform: `rotate(${cRot}deg)`,
    transformOrigin: "center center",
    overflow: "hidden",
  };
  const imgStyle = hasZoom
    ? {
        ...base,
        transform: `scale(${zoom})`,
        transformOrigin: `${panX}% ${panY}%`,
        ...cropStyle,
      }
    : { ...base, objectPosition: `${panX}% ${panY}%`, ...cropStyle };
  return { wrapperStyle, innerStyle, imgStyle };
}

function buildEditorVideoStyle(p, panelW, panelH) {
  const fit = p.fit || "cover";
  const zoom = p.zoom || 1;
  const panX = p.panX ?? 50;
  const panY = p.panY ?? 50;
  const cRot = p.contentRotation ?? 0;
  const hasRot = cRot !== 0;
  const hasZoom = zoom !== 1;

  const base = {
    width: "100%",
    height: "100%",
    objectFit: fit,
    display: "block",
  };
  const videoStyle = hasZoom
    ? {
        ...base,
        transform: `scale(${zoom})`,
        transformOrigin: `${panX}% ${panY}%`,
      }
    : { ...base, objectPosition: `${panX}% ${panY}%` };

  if (!hasRot) return { wrapperStyle: null, innerStyle: null, videoStyle };

  const wrapperStyle = {
    width: "100%",
    height: "100%",
    overflow: "hidden",
    position: "relative",
  };
  const isSwap = cRot === 90 || cRot === 270;
  const innerW = isSwap ? panelH : panelW;
  const innerH = isSwap ? panelW : panelH;
  const innerStyle = {
    position: "absolute",
    left: `${(panelW - innerW) / 2}px`,
    top: `${(panelH - innerH) / 2}px`,
    width: `${innerW}px`,
    height: `${innerH}px`,
    transform: `rotate(${cRot}deg)`,
    transformOrigin: "center center",
    overflow: "hidden",
  };
  return { wrapperStyle, innerStyle, videoStyle };
}

// ─────────────────────────────────────────────────────────────────────────────

export default function CanvasEditor({
  screen,
  orientation,
  division,
  projectName,
  videoWall,
  onBack,
}) {
  const { w: canvasW, h: canvasH, rotationDeg = 0 } = orientation;

  const [editorState, setEditorState, undo, redo, canUndo, canRedo] =
    useUndoRedo(makeInitialEditorState(division.tree));
  const { tree, panels, textLayers } = editorState;

  const [activePanel, setActivePanel] = useState(null);
  const [activeText, setActiveText] = useState(null);
  const [activeSidebarTab, setActiveSidebarTab] = useState("panels");
  const [showPreview, setShowPreview] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [addTextDialog, setAddTextDialog] = useState(false);
  // Wall media — one file fills the entire canvas (video wall only)
  // Video wall always uses ONE full-wall media (no per-panel for walls).
  const [wallMedia, setWallMedia] = useState(null); // { file, url, type, name, fit }
  const [wallMediaMode] = useState("per-panel"); // walls edit per-panel, same as single
  const [newTextValue, setNewTextValue] = useState("");
// ─────────────────────────────────────────────────────────────────────────────
// Phase 4: "Publish" SAVES the design to the Designs dashboard (DB) only.
// It does NOT create a playlist or push to any live screen. For a video wall it
// saves one named design per cell (row/col in the name, e.g. "Menu r2c1").
// Scheduling a saved design to a screen/group is done later from the dashboard.
// ─────────────────────────────────────────────────────────────────────────────
// Reads a video's duration (seconds, rounded up) from its object URL without
// disturbing the UI. Resolves 0 on no-url / error / timeout.
function readVideoDurationSec(url) {
  return new Promise((resolve) => {
    if (!url) { resolve(0); return; }
    const v = document.createElement("video");
    let settled = false;
    const finish = (val) => {
      if (settled) return; settled = true;
      try { v.removeAttribute("src"); v.load(); } catch (e) {}
      resolve(val);
    };
    v.preload = "metadata";
    v.muted = true;
    v.onloadedmetadata = () =>
      finish(isFinite(v.duration) && v.duration > 0 ? Math.ceil(v.duration) : 0);
    v.onerror = () => finish(0);
    setTimeout(() => finish(0), 6000);   // safety: never hang publish
    v.src = url;
  });
}

async function handlePublish() {
  const design = {
    projectName, canvasW, canvasH, rotationDeg,
    divisionTree: tree, panels, textLayers,
    wallMedia: wallMediaMode === "full-wall" ? wallMedia : null,
  };

  // Auto-fetch the design's video length (the first video in it) so the playlist
  // can default the item's seconds to it — and the sync loop math stays correct.
  let videoUrl = null;
  if (wallMediaMode === "full-wall") {
    if (wallMedia && wallMedia.type === "video" && wallMedia.url) videoUrl = wallMedia.url;
  } else {
    const vp = Object.values(panels || {}).find(
      (p) => p && p.type === "video" && p.mode !== "text" && p.url
    );
    if (vp) videoUrl = vp.url;
  }
  const videoSec = await readVideoDurationSec(videoUrl);

  try {
    if (videoWall) {
      const { cols, rows } = videoWall;
      const { publishFullTemplate } = await import("../api/publish.js");
      await publishFullTemplate({ design, cols, rows, videoSec });
      toast.success("Design saved", `"${design.projectName || "Untitled"}" saved as a ${cols}×${rows} wall design. Assign it to a group from the Designs tab.`);
      return;
    }

    const { publishTemplate } = await import("../api/publish.js");
    await publishTemplate({ design, videoSec });
    toast.success("Design saved", `"${design.projectName || "Untitled"}" saved to the Designs tab. Assign it to a screen from there.`);
  } catch (e) {
    toast.error("Save failed", e.message);
  }
}
  const draggingRef = useRef(null);
  const localRatiosRef = useRef({});
  const lastPosRef = useRef(null);
  const [dragTick, setDragTick] = useState(0);

  const containerRef = useRef(null);
  const [availSize, setAvailSize] = useState({ w: 900, h: 600 });

  // ── Load the full Google Fonts library once for the editor ──
  useEffect(() => {
    if (document.querySelector("link[data-sc-fonts]")) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = buildGoogleFontsUrl(); // null → all fonts
    link.setAttribute("data-sc-fonts", "true");
    document.head.appendChild(link);
  }, []);

  useEffect(() => {
    if (!containerRef.current) return;
    const ro = new ResizeObserver((entries) => {
      for (const e of entries)
        setAvailSize({ w: e.contentRect.width, h: e.contentRect.height });
    });
    ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, []);

  const { dispPhysW, dispPhysH, dispLogW, dispLogH, scale } =
    getCanvasDimensions(
      canvasW,
      canvasH,
      rotationDeg,
      availSize.w,
      availSize.h,
    );

  const liveTree = draggingRef.current
    ? applyRatiosToSplit(
        tree,
        draggingRef.current.splitId,
        localRatiosRef.current[draggingRef.current.splitId] || [],
      )
    : tree;

  const rects = flattenTree(liveTree, 0, 0, dispLogW, dispLogH);
  const leafIds = getLeafIds(tree);
  const handles = getSplitHandles(liveTree, 0, 0, dispLogW, dispLogH);
  const leafPixelDims = getLeafPixelDims(tree, canvasW, canvasH);

  useEffect(() => {
    const handler = (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key === "z") {
        e.preventDefault();
        undo();
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "y") {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [undo, redo]);

  const updatePanel = (id, patch) =>
    setEditorState((s) => ({
      ...s,
      panels: { ...s.panels, [id]: { ...(s.panels[id] || {}), ...patch } },
    }));

  const updateTextLayers = (newLayers) =>
    setEditorState((s) => ({ ...s, textLayers: newLayers }));

  const updateTreeState = (newTree) =>
    setEditorState((s) => ({ ...s, tree: assignSplitIds(newTree) }));

  const onHandleMouseDown = (e, splitNode, handleIdx) => {
    e.preventDefault();
    e.stopPropagation();
    lastPosRef.current = { x: e.clientX, y: e.clientY };
    draggingRef.current = {
      splitId: splitNode.id,
      splitDirection: splitNode.direction,
      handleIdx,
      ratios: [...splitNode.ratios],
    };
    setDragTick((t) => t + 1);
  };

  useEffect(() => {
    const onMove = (e) => {
      const d = draggingRef.current;
      if (!d || !lastPosRef.current) return;
      const dxScreen = e.clientX - lastPosRef.current.x;
      const dyScreen = e.clientY - lastPosRef.current.y;
      lastPosRef.current = { x: e.clientX, y: e.clientY };
      const { dx, dy } = screenDeltaToLogical(dxScreen, dyScreen, rotationDeg);
      const logicalDelta =
        d.splitDirection === "horizontal" ? dx / dispLogW : dy / dispLogH;
      const next = [...d.ratios];
      const minR = 0.05;
      let a = next[d.handleIdx] + logicalDelta;
      let b = next[d.handleIdx + 1] - logicalDelta;
      if (a < minR) {
        b += a - minR;
        a = minR;
      }
      if (b < minR) {
        a += b - minR;
        b = minR;
      }
      next[d.handleIdx] = a;
      next[d.handleIdx + 1] = b;
      draggingRef.current = { ...d, ratios: next };
      localRatiosRef.current = { ...localRatiosRef.current, [d.splitId]: next };
      setDragTick((t) => t + 1);
    };
    const onUp = () => {
      const d = draggingRef.current;
      if (!d) return;
      const updated = localRatiosRef.current[d.splitId];
      if (updated)
        updateTreeState(applyRatiosToSplit(tree, d.splitId, updated));
      draggingRef.current = null;
      lastPosRef.current = null;
      setDragTick((t) => t + 1);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tree, dispLogW, dispLogH, rotationDeg]);

  const uploadMedia = (panelId, file) => {
    if (!file) return;
    // Phase 2: one video per design. A design's loop time is driven by its
    // single video, so two videos in different panels would fight over the
    // timing. Block a 2nd video (replacing this panel's own video is fine).
    if (file.type.startsWith("video")) {
      const otherHasVideo = Object.entries(panels || {}).some(
        ([pid, p]) =>
          pid !== String(panelId) && p && p.type === "video" && p.mode !== "text" && p.url
      );
      if (otherHasVideo) {
        toast.warn("One video per design", "Remove the existing video first, or use an image in this panel — this keeps the playlist time and screen sync correct.");
        return;
      }
    }
    const old = panels[panelId];
    if (old?.url) URL.revokeObjectURL(old.url);
    updatePanel(panelId, {
      mode: "media",
      file,
      url: URL.createObjectURL(file),
      type: file.type.startsWith("video") ? "video" : "image",
      fit: "cover",
      zoom: 1,
      panX: 50,
      panY: 50,
      crop: null,
      bgColor: "#111111",
      contentRotation: 0,
      // Clear any text-mode fields if the panel was previously text.
      text: undefined,
      // Capture original file dimensions if available (asynchronously)
      sourceFileName: file.name,
      sourceFileSize: file.size,
    });
  };

  const removeMedia = (panelId) => {
    const p = panels[panelId];
    if (p?.url) URL.revokeObjectURL(p.url);
    updatePanel(panelId, { mode: undefined, file: null, url: null, type: null });
  };

  // ── Wall media (video wall only) ──────────────────────────
  const uploadWallMedia = (file) => {
    if (!file) return;
    const prevFit = wallMedia?.fit || "cover";
    if (wallMedia?.url) URL.revokeObjectURL(wallMedia.url);
    setWallMedia({
      file,
      url: URL.createObjectURL(file),
      type: file.type.startsWith("video") ? "video" : "image",
      name: file.name,
      fit: prevFit,                 // "cover" | "contain" — applied to the wall media
    });
  };

  const setWallFit = (fit) => {
    setWallMedia((m) => (m ? { ...m, fit } : m));
  };

  const removeWallMedia = () => {
    if (wallMedia?.url) URL.revokeObjectURL(wallMedia.url);
    setWallMedia(null);
  };

  // Switch a panel into text mode. Initializes sensible defaults so the user
  // immediately sees text rather than a blank panel.
  const setPanelTextMode = (panelId) => {
    const p = panels[panelId] || {};
    if (p.url) URL.revokeObjectURL(p.url);
    updatePanel(panelId, {
      mode: "text",
      file: null,
      url: null,
      type: null,
      text: p.text || "Your text here",
      textFontFamily: p.textFontFamily || "Inter",
      textFontSize: p.textFontSize || Math.max(24, Math.round(canvasH * 0.05)),
      textColor: p.textColor || "#ffffff",
      textAlign: p.textAlign || "center",
      textVAlign: p.textVAlign || "center",
      textLineHeight: p.textLineHeight || 1.3,
      textLetterSpacing: p.textLetterSpacing || 0,
      textBold: p.textBold || false,
      textItalic: p.textItalic || false,
      textUnderline: p.textUnderline || false,
      textPadding: p.textPadding ?? 24,
      textRotation: p.textRotation ?? 0,
      textAnimation: p.textAnimation || {
        type: "none",
        duration: 1,
        delay: 0,
        loop: false,
      },
      bgColor: p.bgColor || "#111111",
    });
  };

  // Reset a panel back to empty (no mode, no content).
  const clearPanel = (panelId) => {
    const p = panels[panelId];
    if (p?.url) URL.revokeObjectURL(p.url);
    updatePanel(panelId, {
      mode: undefined,
      file: null,
      url: null,
      type: null,
      text: undefined,
    });
  };

  const addTextLayer = () => {
    if (!newTextValue.trim()) return;
    const layer = {
      id: newTxtId(),
      x: Math.round(canvasW * 0.05),
      y: Math.round(canvasH * 0.05),
      w: Math.round(canvasW * 0.45),
      h: Math.round(canvasH * 0.12),
      text: newTextValue,
      html: newTextValue,
      fontSize: Math.round(canvasH * 0.05),
      fontFamily: "Inter",
      color: "#ffffff",
      align: "left",
      lineHeight: 1.3,
      letterSpacing: 0,
      bold: false,
      italic: false,
      underline: false,
      rotation: 0,
      animation: { type: "none", duration: 1, delay: 0, loop: false },
    };
    updateTextLayers([...textLayers, layer]);
    setActiveText(layer.id);
    setActiveSidebarTab("text");
    setAddTextDialog(false);
    setNewTextValue("");
  };

  const updateTextLayer = (updated) =>
    updateTextLayers(
      textLayers.map((t) => (t.id === updated.id ? updated : t)),
    );

  const deleteTextLayer = (id) => {
    updateTextLayers(textLayers.filter((t) => t.id !== id));
    if (activeText === id) setActiveText(null);
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      if (videoWall) {
        // ONE full ZIP — the whole wall in a single bundle. The player slices
        // it per screen at runtime (no more per-screen ZIPs).
        const design = {
          projectName, canvasW, canvasH, rotationDeg,
          divisionTree: tree, panels, textLayers,
          wallMedia: wallMediaMode === "full-wall" ? wallMedia : null,
        };
        const { buildBundle } = await import("../api/buildBundle.js");
        const { html, assets } = buildBundle(design);
        const zip = new JSZip();
        zip.file("index.html", html);
        for (const a of assets) zip.file(a.name, a.file);
        const blob = await zip.generateAsync({ type: "blob" });
        saveAs(blob, `${(projectName || "wall").replace(/[^a-z0-9_\-]+/gi, "_")}.zip`);
        toast.success("Downloaded", `Full-wall ZIP (${videoWall.cols}×${videoWall.rows}) — the player slices it per screen.`);
      } else {
        await generateExportZip(JSZip, saveAs, {
          projectName, canvasW, canvasH, rotationDeg,
          divisionTree: tree, panels, textLayers,
        });
      }
    } catch (err) {
      toast.error("Export failed", err.message);
    }
    setExporting(false);
  };

  const selectPanel = (id) => {
    setActivePanel(id);
    setActiveText(null);
    setActiveSidebarTab("media");
  };
  const selectText = (id) => {
    setActiveText(id);
    setActivePanel(null);
    setActiveSidebarTab("text");
  };

  const activeTextLayer = textLayers.find((t) => t.id === activeText) || null;
  const isDragging = !!draggingRef.current;

  const getDragCursor = () => {
    if (!isDragging) return "default";
    const d = draggingRef.current;
    const isSwapped = rotationDeg === 90 || rotationDeg === 270;
    const physHoriz = isSwapped
      ? d.splitDirection === "vertical"
      : d.splitDirection === "horizontal";
    return physHoriz ? "col-resize" : "row-resize";
  };

  // Aspect ratio of the active panel (for upload guidance) ─────────────────
  const activePanelDims = activePanel ? leafPixelDims[activePanel] : null;

  return (
    <div className="editor-root">
      <div className="editor-toolbar">
        <div className="toolbar-left">
          <button className="btn btn-ghost toolbar-btn" onClick={onBack}>
            ← Back
          </button>
          <div className="toolbar-divider" />
          <button
            className={`toolbar-btn ${!canUndo ? "disabled" : ""}`}
            onClick={undo}
            disabled={!canUndo}
            title="Ctrl+Z"
          >
            <span className="material-symbols-outlined" style={{fontSize:18}}>undo</span>
          </button>
          <button
            className={`toolbar-btn ${!canRedo ? "disabled" : ""}`}
            onClick={redo}
            disabled={!canRedo}
            title="Ctrl+Y"
          >
            <span className="material-symbols-outlined" style={{fontSize:18}}>redo</span>
          </button>
        </div>
        <div className="toolbar-center">
          <span className="toolbar-info">
            {projectName} · {canvasW}×{canvasH}
            {rotationDeg !== 0 && (
              <span className="toolbar-rot-badge">{rotationDeg}° rotated</span>
            )}
          </span>
        </div>
        <div className="toolbar-right">
  <button
    className="toolbar-btn add-text-btn"
    onClick={() => setAddTextDialog(true)}
  >
    <span className="material-symbols-outlined" style={{fontSize:18}}>add_box</span> Add Text
  </button>
  <button
    className="toolbar-btn preview-btn"
    onClick={() => setShowPreview(true)}
  >
    <span className="material-symbols-outlined" style={{fontSize:18}}>visibility</span> Preview
  </button>
  <button
    className="toolbar-btn export-btn"
    onClick={handleExport}
    disabled={exporting}
  >
    {exporting
      ? (videoWall ? "Building ZIP..." : "Building...")
      : (<>{<span className="material-symbols-outlined" style={{fontSize:18}}>download</span>} {videoWall ? "Full ZIP" : "Export"}</>)
    }
  </button>
<button className="toolbar-btn save-btn" onClick={handlePublish}><span className="material-symbols-outlined" style={{fontSize:18}}>save</span> Save</button>
</div>
      </div>

      <div className="editor-body">
        <aside className="editor-sidebar-v2">
          <div className="sidebar-tabs">
            {[
              { id: "panels", label: "Canvas Panels", icon: "dashboard" },
              { id: "media", label: "Media", icon: "perm_media" },
              { id: "text", label: "Text Layers", icon: "format_size" },
            ].map((tab) => (
              <button
                key={tab.id}
                className={`sidebar-tab ${activeSidebarTab === tab.id ? "active" : ""}`}
                onClick={() => setActiveSidebarTab(tab.id)}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 18 }}>{tab.icon}</span>
                {tab.label}
              </button>
            ))}
          </div>

          <div className="sidebar-tab-content">
            {activeSidebarTab === "panels" && (
              <div>
                <div className="sidebar-section-label">Canvas Panels</div>
                <div className="panel-list-v2">
                  {leafIds.map((id, i) => {
                    const p = panels[id] || {};
                    const dims = leafPixelDims[id];
                    return (
                      <div
                        key={id}
                        className={`panel-row-v2 ${activePanel === id ? "active" : ""}`}
                        onClick={() => selectPanel(id)}
                      >
                        <div
                          className="panel-color-dot"
                          style={{
                            background: PANEL_COLORS[i % PANEL_COLORS.length],
                          }}
                        />
                        <div className="panel-row-info">
                          <div
                            style={{
                              display: "flex",
                              flexDirection: "column",
                              flex: 1,
                              minWidth: 0,
                            }}
                          >
                            <span className="panel-row-name">
                              Panel {i + 1}
                            </span>
                            {dims && (
                              <span
                                style={{ fontSize: 10, color: "var(--text3)" }}
                              >
                                {dims.w}×{dims.h}px
                              </span>
                            )}
                          </div>
                          {(() => {
                            const label =
                              p.mode === "text"
                                ? "text"
                                : p.type === "image"
                                  ? "image"
                                  : p.type === "video"
                                    ? "video"
                                    : "empty";
                            const cls =
                              label === "text"
                                ? "pill-text"
                                : label === "image"
                                  ? "pill-image"
                                  : label === "video"
                                    ? "pill-video"
                                    : "pill-empty";
                            return (
                              <span className={`panel-type-pill ${cls}`}>
                                {label}
                              </span>
                            );
                          })()}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="sidebar-divider" />
                <div className="sidebar-section-label">Text Layers</div>
                {textLayers.length === 0 && (
                  <div
                    style={{
                      fontSize: 12,
                      color: "var(--text3)",
                      padding: "4px 0 8px",
                    }}
                  >
                    No text layers yet.
                  </div>
                )}
                <div className="panel-list-v2">
                  {textLayers.map((t, i) => (
                    <div
                      key={t.id}
                      className={`panel-row-v2 ${activeText === t.id ? "active" : ""}`}
                      onClick={() => selectText(t.id)}
                    >
                      <div
                        className="panel-color-dot"
                        style={{ background: "var(--text2)" }}
                      />
                      <div className="panel-row-info">
                        <span className="panel-row-name">Text {i + 1}</span>
                        <span
                          style={{
                            fontSize: 11,
                            color: "var(--text3)",
                            maxWidth: 80,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {t.text?.slice(0, 14) || "—"}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="sidebar-divider" />
                <div
                  style={{
                    fontSize: 11,
                    color: "var(--text3)",
                    lineHeight: 1.7,
                  }}
                >
                  Drag{" "}
                  <span style={{ color: "var(--accent)" }}>yellow handles</span>{" "}
                  on canvas to resize panels.
                  {rotationDeg !== 0 && (
                    <span style={{ display: "block", marginTop: 4 }}>
                      Drag direction follows the physical screen orientation.
                    </span>
                  )}
                </div>
              </div>
            )}

            {activeSidebarTab === "media" && (
              <div>
                {/* Full-wall media removed — a video wall edits per-panel exactly like a single screen */}
                {false && (
                  <div style={{ marginBottom: 14 }}>
                    {/* ── Phase 11: Wall Layout detail panel ──
                        Surfaces the grid and the EXACT per-tile pixel size so the
                        design is authored at the right scale for each physical
                        screen (avoids the cell≠screen letterboxing). */}
                    {(() => {
                      const wcols = videoWall.cols || 1;
                      const wrows = videoWall.rows || 1;
                      const tileW = Math.round(canvasW / wcols);
                      const tileH = Math.round(canvasH / wrows);
                      const aspect = (tileW / tileH).toFixed(2);
                      return (
                        <div style={{ marginBottom: 14, padding: "10px 12px", borderRadius: 8,
                          background: "var(--bg3)", border: "1px solid var(--border2)" }}>
                          <div className="ctrl-label" style={{ marginBottom: 8 }}>
                            Wall Layout — {wcols}×{wrows}
                          </div>
                          <div style={{
                            display: "grid",
                            gridTemplateColumns: `repeat(${wcols}, 1fr)`,
                            gridTemplateRows: `repeat(${wrows}, 1fr)`,
                            gap: 3, marginBottom: 8,
                            aspectRatio: `${canvasW} / ${canvasH}`,
                          }}>
                            {Array.from({ length: wrows }).map((_, r) =>
                              Array.from({ length: wcols }).map((_, c) => (
                                <div key={`${r}-${c}`} style={{
                                  border: "1px solid var(--border2)", borderRadius: 4,
                                  background: "rgba(79,70,229,0.04)",
                                  display: "flex", flexDirection: "column",
                                  alignItems: "center", justifyContent: "center",
                                  padding: 4, minHeight: 34, textAlign: "center",
                                }}>
                                  <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text2)" }}>
                                    r{r + 1}·c{c + 1}
                                  </div>
                                  <div style={{ fontSize: 9, color: "var(--text3)", marginTop: 2 }}>
                                    {tileW}×{tileH}
                                  </div>
                                </div>
                              ))
                            )}
                          </div>
                          <div style={{ fontSize: 10, color: "var(--text3)", lineHeight: 1.6 }}>
                            Each screen renders{" "}
                            <strong style={{ color: "var(--text2)" }}>{tileW}×{tileH}px</strong>{" "}
                            (aspect {aspect}). For a clean wall, your screens should be this
                            resolution — or size the wall so each tile matches your screens.
                            Full wall: {canvasW}×{canvasH}px.
                          </div>
                        </div>
                      );
                    })()}
                    <div className="ctrl-label" style={{ marginBottom: 6 }}>Wall Media</div>
                    {true && (
                      <div style={{ marginTop: 2 }}>
                        <div style={{ fontSize: 11, color: "var(--text3)", marginBottom: 8, lineHeight: 1.6 }}>
                          Upload one file at full wall size ({canvasW}×{canvasH}px).
                          It is sliced per screen on export.
                        </div>
                        {!wallMedia ? (
                          <label className="upload-zone-v2">
                            <input type="file" accept="image/*,video/mp4,video/webm"
                              onChange={e => uploadWallMedia(e.target.files?.[0])} />
                            <div style={{ fontSize: 20, marginBottom: 4, opacity: 0.5 }}>⬆</div>
                            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 2 }}>
                              Upload Wall Media
                            </div>
                            <div style={{ fontSize: 10, color: "var(--text3)" }}>
                              JPG PNG GIF WebP MP4 WebM
                            </div>
                          </label>
                        ) : (
                          <div>
                            {/* Preview thumbnail */}
                            <div style={{ width: "100%", height: 80, borderRadius: 6,
                              overflow: "hidden", background: "#000", marginBottom: 8, position: "relative" }}>
                              {wallMedia.type === "video"
                                ? <video src={wallMedia.url} muted autoPlay loop playsInline
                                    style={{ width:"100%", height:"100%", objectFit: wallMedia.fit || "cover" }} />
                                : <img src={wallMedia.url} alt=""
                                    style={{ width:"100%", height:"100%", objectFit: wallMedia.fit || "cover" }} />
                              }
                              <div style={{ position:"absolute", bottom:4, left:4,
                                background:"rgba(0,0,0,0.7)", color:"#fff",
                                fontSize:9, padding:"2px 6px", borderRadius:3 }}>
                                {wallMedia.type === "video" ? "🎬" : "🖼"} {wallMedia.name}
                              </div>
                            </div>

                            {/* Cover / Contain for the full wall media */}
                            <div className="ctrl-label" style={{ marginBottom: 6 }}>Fill</div>
                            <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
                              {["cover", "contain"].map(f => (
                                <button key={f} onClick={() => setWallFit(f)} style={{
                                  flex: 1, padding: "7px 6px", borderRadius: 8, cursor: "pointer",
                                  fontSize: 12, fontWeight: 700, border: "1.5px solid",
                                  borderColor: (wallMedia.fit || "cover") === f ? "var(--accent)" : "var(--border2)",
                                  background: (wallMedia.fit || "cover") === f ? "rgba(79,70,229,0.1)" : "var(--bg3)",
                                  color: (wallMedia.fit || "cover") === f ? "var(--accent)" : "var(--text2)",
                                }}>
                                  {f === "cover" ? "Cover (fill)" : "Contain (whole)"}
                                </button>
                              ))}
                            </div>

                            <div style={{ display:"flex", gap:6 }}>
                              <label style={{ flex:1 }} className="ctrl-btn" >
                                <input type="file" accept="image/*,video/mp4,video/webm" style={{ display:"none" }}
                                  onChange={e => uploadWallMedia(e.target.files?.[0])} />
                                ↺ Replace
                              </label>
                              <button className="ctrl-btn danger" style={{ flex:1 }}
                                onClick={removeWallMedia}>
                                ✕ Remove
                              </button>
                            </div>
                          </div>
                        )}
                        <div style={{ marginTop: 10, padding:"8px 10px", borderRadius:6,
                          background:"rgba(79,70,229,0.05)", border:"1px solid rgba(79,70,229,0.15)",
                          fontSize:10, color:"var(--text3)", lineHeight:1.6 }}>
                          The video wall plays one full-wall file across all screens.
                          Text layers still work on top.
                        </div>
                      </div>
                    )}
                    <div style={{ height:1, background:"var(--border)", margin:"14px 0" }} />
                  </div>
                )}
                {activePanel ? (
                  (() => {
                    // In full-wall video-wall mode there is NO per-panel media —
                    // the wall plays one shared file. Don't offer per-panel upload.
                    if (wallMediaMode === "full-wall") {
                      return (
                        <div style={{ color: "var(--text3)", fontSize: 12, lineHeight: 1.7, padding: "8px 0" }}>
                          This is a <strong style={{ color: "var(--text2)" }}>full video wall</strong>.
                          Content is one shared file across all screens — upload it under
                          <strong style={{ color: "var(--accent)" }}> Wall Media</strong> above and
                          choose Cover/Contain there. Panels aren’t edited individually.
                          Floating text layers still work from the Text tab.
                        </div>
                      );
                    }
                    const ap = panels[activePanel] || {};
                    const panelMode = ap.mode || (ap.url ? "media" : null);
                    const sectionTitle =
                      panelMode === "text"
                        ? "Text"
                        : panelMode === "media"
                          ? "Media"
                          : "Content";

                    return (
                      <>
                        <div className="sidebar-section-label">
                          Panel {leafIds.indexOf(activePanel) + 1} —{" "}
                          {sectionTitle}
                        </div>

                        {/* ── Frame size & aspect ratio info ── */}
                        {activePanelDims && (
                          <div
                            style={{
                              background: "var(--bg3)",
                              border: "1px solid var(--border2)",
                              borderRadius: 6,
                              padding: "8px 10px",
                              marginBottom: 10,
                              fontSize: 11,
                            }}
                          >
                            <div
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                marginBottom: 4,
                              }}
                            >
                              <span style={{ color: "var(--text3)" }}>
                                Frame Size
                              </span>
                              <span
                                style={{
                                  color: "var(--accent)",
                                  fontWeight: 700,
                                }}
                              >
                                {activePanelDims.w} × {activePanelDims.h} px
                              </span>
                            </div>
                            <div
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                              }}
                            >
                              <span style={{ color: "var(--text3)" }}>
                                Aspect Ratio
                              </span>
                              <span
                                style={{
                                  color: "var(--text2)",
                                  fontWeight: 600,
                                }}
                              >
                                {(
                                  activePanelDims.w / activePanelDims.h
                                ).toFixed(3)}{" "}
                                : 1
                              </span>
                            </div>
                            {panelMode === "media" && (
                              <div
                                style={{
                                  marginTop: 6,
                                  padding: "6px 8px",
                                  borderRadius: 4,
                                  background: "rgba(79,70,229,0.06)",
                                  border: "1px solid rgba(79,70,229,0.12)",
                                  fontSize: 10,
                                  color: "var(--accent)",
                                  lineHeight: 1.5,
                                }}
                              >
                                Tip: Upload at{" "}
                                <strong>
                                  {activePanelDims.w} × {activePanelDims.h}
                                </strong>{" "}
                                (or proportional) to avoid scaling artifacts.
                              </div>
                            )}
                          </div>
                        )}

                        {/* ── EMPTY panel: choose Media or Text ── */}
                        {!panelMode && (
                          <>
                            <div
                              style={{
                                fontSize: 11,
                                color: "var(--text3)",
                                lineHeight: 1.6,
                                marginBottom: 10,
                              }}
                            >
                              Each panel can hold either a media file or a block
                              of text. Choose one to get started:
                            </div>
                            <label
                              className="upload-zone-v2"
                              style={{ marginBottom: 10 }}
                            >
                              <input
                                type="file"
                                accept="image/*,video/mp4,video/webm"
                                onChange={(e) =>
                                  uploadMedia(activePanel, e.target.files?.[0])
                                }
                              />
                              <div
                                style={{
                                  fontSize: 20,
                                  marginBottom: 4,
                                  opacity: 0.5,
                                }}
                              >
                                ⬆
                              </div>
                              <div
                                style={{
                                  fontSize: 13,
                                  fontWeight: 600,
                                  marginBottom: 2,
                                }}
                              >
                                Add Media
                              </div>
                              <div
                                style={{ fontSize: 10, color: "var(--text3)" }}
                              >
                                JPG PNG GIF WebP MP4 WebM
                              </div>
                            </label>
                            <button
                              className="ctrl-btn"
                              style={{
                                width: "100%",
                                padding: "14px 12px",
                                display: "flex",
                                flexDirection: "column",
                                alignItems: "center",
                                gap: 4,
                              }}
                              onClick={() => setPanelTextMode(activePanel)}
                            >
                              <span style={{ fontSize: 18, opacity: 0.7 }}>
                                T
                              </span>
                              <span style={{ fontSize: 13, fontWeight: 600 }}>
                                Add Text
                              </span>
                              <span
                                style={{ fontSize: 10, color: "var(--text3)" }}
                              >
                                Text fills the panel
                              </span>
                            </button>
                          </>
                        )}

                        {/* ── MEDIA mode ── */}
                        {panelMode === "media" && (
                          <>
                            <ImageControls
                              panel={panels[activePanel]}
                              onChange={(u) => updatePanel(activePanel, u)}
                            />
                            <button
                              className="ctrl-btn danger"
                              style={{ marginTop: 10, width: "100%" }}
                              onClick={() => removeMedia(activePanel)}
                            >
                              ✕ Remove Media
                            </button>
                          </>
                        )}

                        {/* ── TEXT mode ── */}
                        {panelMode === "text" && (
                          <>
                            <PanelTextControls
                              panel={panels[activePanel]}
                              onChange={(u) => updatePanel(activePanel, u)}
                              panelDims={activePanelDims}
                            />
                            <button
                              className="ctrl-btn danger"
                              style={{ marginTop: 10, width: "100%" }}
                              onClick={() => clearPanel(activePanel)}
                            >
                              ✕ Remove Text
                            </button>
                          </>
                        )}
                      </>
                    );
                  })()
                ) : (
                  <div
                    style={{
                      color: "var(--text3)",
                      fontSize: 12,
                      padding: "8px 0",
                    }}
                  >
                    Click a panel on the canvas to select it.
                  </div>
                )}
              </div>
            )}

            {activeSidebarTab === "text" && (
              <div>
                <button
                  className="ctrl-btn"
                  style={{ width: "100%", marginBottom: 12 }}
                  onClick={() => setAddTextDialog(true)}
                >
                  + New Text Layer
                </button>
                {activeTextLayer ? (
                  <>
                    <div className="sidebar-section-label">Edit Text</div>
                    <div style={{ marginBottom: 10 }}>
                      <div className="ctrl-label">Content</div>
                      {/* ── Auto-grow textarea: works for long text, supports resize ── */}
                      <AutoGrowTextarea
                        value={activeTextLayer.text || ""}
                        onChange={(v) =>
                          updateTextLayer({
                            ...activeTextLayer,
                            text: v,
                            html: v,
                          })
                        }
                        placeholder="Type your text here..."
                      />
                    </div>
                    <TextToolbar
                      layer={activeTextLayer}
                      onChange={updateTextLayer}
                    />
                    <button
                      className="ctrl-btn danger"
                      style={{ marginTop: 12, width: "100%" }}
                      onClick={() => deleteTextLayer(activeTextLayer.id)}
                    >
                      ✕ Delete Layer
                    </button>
                  </>
                ) : (
                  <div
                    style={{
                      color: "var(--text3)",
                      fontSize: 12,
                      padding: "4px 0",
                    }}
                  >
                    Click a text layer on the canvas to edit it.
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="sidebar-foot">
            <div className="sidebar-foot-row">
              <span><span className="material-symbols-outlined" style={{ fontSize: 16, verticalAlign: "-3px", marginRight: 6, color: "var(--text3)" }}>aspect_ratio</span>Canvas</span>
              <strong>{canvasW}×{canvasH}</strong>
            </div>
            <div className="sidebar-foot-row">
              <span><span className="material-symbols-outlined" style={{ fontSize: 16, verticalAlign: "-3px", marginRight: 6, color: "var(--text3)" }}>layers</span>Layers</span>
              <strong>{leafIds.length} panel{leafIds.length === 1 ? "" : "s"} · {textLayers.length} text</strong>
            </div>
          </div>
        </aside>

        {/* Canvas Area */}
        <div
          className="canvas-area"
          ref={containerRef}
          style={{ cursor: getDragCursor() }}
        >
          <div
            style={{
              width: dispPhysW,
              height: dispPhysH,
              position: "relative",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <div
              className="canvas-outer-v2"
              style={{
                width: dispLogW,
                height: dispLogH,
                position: "absolute",
                transform:
                  rotationDeg !== 0 ? `rotate(${rotationDeg}deg)` : undefined,
                transformOrigin: "center center",
              }}
              onClick={() => {
                setActivePanel(null);
                setActiveText(null);
              }}
            >
              {/* FULL-WALL media — rendered ONCE across the entire wall canvas so
                  the preview shows the true Cover/Contain result of the whole
                  wall (not per-panel letterboxing). Panels render transparent on
                  top so their grid lines still show. */}
              {wallMediaMode === "full-wall" && wallMedia && (
                <div style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none", background: "#000" }}>
                  {wallMedia.type === "video"
                    ? <video src={wallMedia.url} muted autoPlay loop playsInline
                        style={{ width: "100%", height: "100%", objectFit: wallMedia.fit || "cover", display: "block" }} />
                    : <img src={wallMedia.url} alt=""
                        style={{ width: "100%", height: "100%", objectFit: wallMedia.fit || "cover", display: "block" }} />
                  }
                </div>
              )}
              {rects.map((rect) => {
                const ci = leafIds.indexOf(rect.id);
                const color = PANEL_COLORS[ci % PANEL_COLORS.length];
                const p = panels[rect.id] || {};
                const isActive = activePanel === rect.id;
                const fullWall = wallMediaMode === "full-wall";

                return (
                  <div
                    key={rect.id}
                    className="panel-zone-v2"
                    style={{
                      left: rect.x,
                      top: rect.y,
                      width: rect.w,
                      height: rect.h,
                      background: fullWall ? "transparent" : (p.bgColor || "#111"),
                      outline: isActive ? `2px solid ${color}` : undefined,
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      selectPanel(rect.id);
                    }}
                  >
                    {p.mode === "text" &&
                      (() => {
                        // Scale font/padding from design pixels to display pixels using
                        // `scale` so the editor preview matches what the export emits.
                        const justify =
                          p.textVAlign === "top"
                            ? "flex-start"
                            : p.textVAlign === "bottom"
                              ? "flex-end"
                              : "center";
                        const txtRot = p.textRotation ?? 0;
                        return (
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
                              pointerEvents: "none",
                              userSelect: "none",
                              ...(txtRot !== 0
                                ? {
                                    transform: `rotate(${txtRot}deg)`,
                                    transformOrigin: "center center",
                                  }
                                : {}),
                            }}
                          >
                            {p.text || ""}
                          </div>
                        );
                      })()}

                    {p.url &&
                      p.type === "video" &&
                      wallMediaMode !== "full-wall" &&
                      (() => {
                        const { wrapperStyle, innerStyle, videoStyle } =
                          buildEditorVideoStyle(p, rect.w, rect.h);
                        const vid = (
                          <video
                            src={p.url}
                            autoPlay
                            muted
                            loop
                            playsInline
                            style={videoStyle}
                          />
                        );
                        if (!wrapperStyle) return vid;
                        return (
                          <div style={wrapperStyle}>
                            <div style={innerStyle}>{vid}</div>
                          </div>
                        );
                      })()}

                    {p.url &&
                      p.type === "image" &&
                      wallMediaMode !== "full-wall" &&
                      (() => {
                        const { wrapperStyle, innerStyle, imgStyle } =
                          buildEditorImageStyle(p, rect.w, rect.h);
                        const img = <img src={p.url} alt="" style={imgStyle} />;
                        if (!wrapperStyle) return img;
                        return (
                          <div style={wrapperStyle}>
                            <div style={innerStyle}>{img}</div>
                          </div>
                        );
                      })()}

                    {!p.url && p.mode !== "text" && wallMediaMode !== "full-wall" && (
                      <div className="panel-empty-v2">
                        <span style={{ fontSize: 18, opacity: 0.3 }}>⬆</span>
                        <span
                          style={{
                            fontSize: 10,
                            color: `${color}66`,
                            fontWeight: 700,
                            marginTop: 4,
                            letterSpacing: 1,
                          }}
                        >
                          P{ci + 1}
                        </span>
                      </div>
                    )}
                    {isActive && (
                      <div
                        className="panel-label-badge"
                        style={{ borderColor: color, color }}
                      >
                        P{ci + 1}
                      </div>
                    )}
                  </div>
                );
              })}

              {handles.map((h, i) => {
                const isSwapped = rotationDeg === 90 || rotationDeg === 270;
                const visHoriz = isSwapped
                  ? h.dir === "vertical"
                  : h.dir === "horizontal";
                return (
                  <div
                    key={`rh${i}`}
                    style={{
                      position: "absolute",
                      left: h.dir === "horizontal" ? h.x - 3 : h.x,
                      top: h.dir === "vertical" ? h.y - 3 : h.y,
                      width: h.dir === "horizontal" ? 6 : h.w,
                      height: h.dir === "vertical" ? 6 : h.h,
                      background: "var(--accent)",
                      opacity:
                        isDragging &&
                        draggingRef.current?.splitId === h.splitNode.id &&
                        draggingRef.current?.handleIdx === h.handleIdx
                          ? 1
                          : 0.6,
                      cursor: visHoriz ? "col-resize" : "row-resize",
                      zIndex: 10,
                      borderRadius: 3,
                      transition: "opacity 0.1s",
                    }}
                    onMouseDown={(e) =>
                      onHandleMouseDown(e, h.splitNode, h.handleIdx)
                    }
                  />
                );
              })}

              {textLayers.map((t) => (
                <TextLayer
                  key={t.id}
                  layer={t}
                  scale={scale}
                  rotationDeg={rotationDeg}
                  isSelected={activeText === t.id}
                  onSelect={selectText}
                  onChange={updateTextLayer}
                  onDelete={deleteTextLayer}
                />
              ))}
            </div>

            <div
              style={{
                position: "absolute",
                inset: 0,
                border: "1.5px solid rgba(255,255,255,0.06)",
                borderRadius: 8,
                pointerEvents: "none",
              }}
            />
          </div>
        </div>
      </div>

      {addTextDialog && (
        <div className="dialog-overlay" onClick={() => setAddTextDialog(false)}>
          <div className="dialog-box" onClick={(e) => e.stopPropagation()}>
            <div className="dialog-title">Add Text Layer</div>
            <div className="ctrl-label" style={{ marginBottom: 6 }}>
              Text Content
            </div>
            <AutoGrowTextarea
              value={newTextValue}
              onChange={setNewTextValue}
              placeholder="Enter your text..."
              autoFocus
              onCtrlEnter={addTextLayer}
            />
            <div
              style={{ fontSize: 11, color: "var(--text3)", marginBottom: 12 }}
            >
              Ctrl+Enter to confirm
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                className="btn btn-primary"
                style={{ flex: 1 }}
                onClick={addTextLayer}
                disabled={!newTextValue.trim()}
              >
                Add to Canvas
              </button>
              <button
                className="btn btn-ghost"
                onClick={() => {
                  setAddTextDialog(false);
                  setNewTextValue("");
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {showPreview && (
        <PreviewModal
          orientation={orientation}
          divisionTree={tree}
          panels={panels}
          textLayers={textLayers}
          projectName={projectName}
          videoWall={videoWall}
          wallMedia={wallMediaMode === "full-wall" ? wallMedia : null}
          onClose={() => setShowPreview(false)}
        />
      )}
    </div>
  );
}

// ─── AutoGrowTextarea ────────────────────────────────────────────────────────
// Grows the textarea height to fit content (so long text is never hidden),
// while still allowing manual resize via the bottom-right grip.
function AutoGrowTextarea({
  value,
  onChange,
  placeholder,
  autoFocus,
  onCtrlEnter,
}) {
  const ref = useRef(null);

  // Resize after every value change.
  useEffect(() => {
    const ta = ref.current;
    if (!ta) return;
    ta.style.height = "auto";
    // 64px min, content-fit, capped at 280 to avoid eating the whole sidebar.
    const next = Math.min(280, Math.max(64, ta.scrollHeight));
    ta.style.height = `${next}px`;
  }, [value]);

  return (
    <textarea
      ref={ref}
      value={value}
      autoFocus={autoFocus}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        if (onCtrlEnter && e.key === "Enter" && (e.ctrlKey || e.metaKey))
          onCtrlEnter();
      }}
      className="ctrl-textarea"
      style={{
        minHeight: 64,
        maxHeight: 320,
        resize: "vertical",
        overflowY: "auto",
        whiteSpace: "pre-wrap",
      }}
    />
  );
}