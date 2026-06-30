import { useState, useRef, useEffect } from "react";
import {
  flattenTree,
  splitLeaf,
  removeSplit,
  countLeaves,
  makeInitialTree,
  assignSplitIds,
  findParentSplit,
  cloneTree,
} from "../utils/treeLayout.js";

const MAX_PANELS = 16;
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

function getPreviewDimensions(canvasW, canvasH, rotationDeg, maxW, maxH) {
  const isSwapped = rotationDeg === 90 || rotationDeg === 270;
  const physW = isSwapped ? canvasH : canvasW;
  const physH = isSwapped ? canvasW : canvasH;
  const scale = Math.min(maxW / physW, maxH / physH);
  const dispPhysW = Math.round(physW * scale);
  const dispPhysH = Math.round(physH * scale);
  const dispLogW = isSwapped ? dispPhysH : dispPhysW;
  const dispLogH = isSwapped ? dispPhysW : dispPhysH;
  return { dispPhysW, dispPhysH, dispLogW, dispLogH };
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

function getLeafIdsInOrder(node) {
  if (node.type === "leaf") return [node.id];
  return node.children.flatMap(getLeafIdsInOrder);
}

export default function PanelTreeBuilder({
  orientation,
  initialTree,
  onTreeChange,
  hideIntro = false,
}) {
  const [tree, setTree] = useState(() =>
    assignSplitIds(initialTree || makeInitialTree()),
  );
  const [selectedLeaf, setSelectedLeaf] = useState(null); // persistent selection — no popup
  const [dragging, setDragging] = useState(null);
  const [localRatios, setLocalRatios] = useState({});
  const canvasRef = useRef(null);
  const lastPos = useRef(null);

  const { w: canvasW, h: canvasH, rotationDeg = 0 } = orientation;
  const { dispPhysW, dispPhysH, dispLogW, dispLogH } = getPreviewDimensions(
    canvasW,
    canvasH,
    rotationDeg,
    620,
    460,
  );

  const leafCount = countLeaves(tree);
  const leafIds = getLeafIdsInOrder(tree);

  // ── Auto-select the first leaf so the right-side panel is never empty ──
  useEffect(() => {
    if (!selectedLeaf && leafIds.length > 0) setSelectedLeaf(leafIds[0]);
    else if (selectedLeaf && !leafIds.includes(selectedLeaf))
      setSelectedLeaf(leafIds[0] || null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leafIds.join(",")]);

  const updateTree = (newTree) => {
    const t = assignSplitIds(newTree);
    setTree(t);
    onTreeChange?.(t);
  };

  // ── Click a panel → select it (no popup) ──
  const handlePanelClick = (e, leafId) => {
    e.stopPropagation();
    setSelectedLeaf(leafId);
  };

  const doSplit = (dir) => {
    if (leafCount >= MAX_PANELS || !selectedLeaf) return;
    const newTree = splitLeaf(tree, selectedLeaf, dir);
    updateTree(newTree);
    // The split replaced selectedLeaf with a parent split — selection will be auto-fixed by useEffect.
    setSelectedLeaf(null);
  };

  const doRemove = () => {
    if (!selectedLeaf || !findParentSplit(tree, selectedLeaf)) return;
    updateTree(removeSplit(tree, selectedLeaf));
    setSelectedLeaf(null);
  };

  // ── Resize-handle drag (incremental, rotation-aware) ──
  const onHandleMouseDown = (e, splitNode, handleIdx) => {
    e.preventDefault();
    e.stopPropagation();
    lastPos.current =
      splitNode.direction === "horizontal" ? e.clientX : e.clientY;
    setDragging({
      splitId: splitNode.id,
      splitDirection: splitNode.direction,
      handleIdx,
      ratios: [...splitNode.ratios],
    });
  };

  const onMouseMove = (e) => {
    if (!dragging) return;
    const currentPos =
      dragging.splitDirection === "horizontal" ? e.clientX : e.clientY;
    const delta =
      (currentPos - lastPos.current) /
      (dragging.splitDirection === "horizontal" ? dispLogW : dispLogH);
    lastPos.current = currentPos;

    setDragging((prev) => {
      if (!prev) return prev;
      const next = [...prev.ratios];
      const minR = 0.05;
      let a = next[prev.handleIdx] + delta;
      let b = next[prev.handleIdx + 1] - delta;
      if (a < minR) {
        b += a - minR;
        a = minR;
      }
      if (b < minR) {
        a += b - minR;
        b = minR;
      }
      next[prev.handleIdx] = a;
      next[prev.handleIdx + 1] = b;
      setLocalRatios((lr) => ({ ...lr, [prev.splitId]: next }));
      return { ...prev, ratios: next };
    });
  };

  const onMouseUp = () => {
    if (!dragging) return;
    const updated = localRatios[dragging.splitId];
    if (updated)
      updateTree(applyRatiosToSplit(tree, dragging.splitId, updated));
    setDragging(null);
    lastPos.current = null;
  };

  const liveTree = dragging
    ? applyRatiosToSplit(
        tree,
        dragging.splitId,
        localRatios[dragging.splitId] || [],
      )
    : tree;
  const liveRects = flattenTree(liveTree, 0, 0, dispLogW, dispLogH);
  const handles = getSplitHandles(liveTree, 0, 0, dispLogW, dispLogH);

  const canSplit = leafCount < MAX_PANELS && !!selectedLeaf;
  const canRemove = !!selectedLeaf && !!findParentSplit(tree, selectedLeaf);
  const selectedIndex = selectedLeaf ? leafIds.indexOf(selectedLeaf) + 1 : null;

  return (
    <div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          marginBottom: 10,
          flexWrap: "wrap",
        }}
      >
        <div className="sidebar-title" style={{ margin: 0 }}>
          Canvas Layout Builder
        </div>
        <span
          style={{
            fontSize: 12,
            padding: "3px 10px",
            borderRadius: 999,
            fontWeight: 600,
            background:
              leafCount >= MAX_PANELS
                ? "rgba(220,38,38,0.15)"
                : "rgba(79,70,229,0.1)",
            color: leafCount >= MAX_PANELS ? "var(--danger)" : "var(--accent)",
          }}
        >
          {leafCount} / {MAX_PANELS} panels
        </span>
        {rotationDeg !== 0 && (
          <span
            style={{
              fontSize: 11,
              padding: "3px 10px",
              borderRadius: 999,
              fontWeight: 600,
              background: "rgba(79,70,229,0.08)",
              color: "var(--accent)",
            }}
          >
            {rotationDeg}° physical rotation
          </span>
        )}
      </div>
      {!hideIntro && (
      <div
        style={{
          fontSize: 12,
          color: "var(--text3)",
          marginBottom: 14,
          lineHeight: 1.6,
        }}
      >
        Select a panel on the canvas, then use the{" "}
        <span style={{ color: "var(--accent)" }}>Split Options</span> on the
        right to divide it. Drag the handles to resize.
      </div>
      )}

      {/* ── Two-column layout: canvas | persistent right-side controls ── */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 240px",
          gap: 18,
          alignItems: "start",
        }}
      >
        {/* ─── Left: Canvas ─── */}
        <div>
          <div
            style={{
              width: dispPhysW,
              height: dispPhysH,
              position: "relative",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              marginBottom: 12,
              marginInline: "auto",
            }}
          >
            <div
              ref={canvasRef}
              style={{
                width: dispLogW,
                height: dispLogH,
                position: "absolute",
                transform:
                  rotationDeg !== 0 ? `rotate(${rotationDeg}deg)` : undefined,
                transformOrigin: "center center",
                background: "#0c0c0f",
                border: "1.5px solid rgba(255,255,255,0.12)",
                borderRadius: 6,
                overflow: "hidden",
                cursor: dragging
                  ? dragging.splitDirection === "horizontal"
                    ? "col-resize"
                    : "row-resize"
                  : "default",
                userSelect: "none",
              }}
              onMouseMove={onMouseMove}
              onMouseUp={onMouseUp}
              onMouseLeave={onMouseUp}
            >
              {liveRects.map((rect) => {
                const ci = leafIds.indexOf(rect.id);
                const color = PANEL_COLORS[ci % PANEL_COLORS.length];
                const isSel = selectedLeaf === rect.id;
                return (
                  <div
                    key={rect.id}
                    style={{
                      position: "absolute",
                      left: rect.x,
                      top: rect.y,
                      width: rect.w,
                      height: rect.h,
                      border: `1.5px solid ${isSel ? color : "rgba(255,255,255,0.07)"}`,
                      background: isSel
                        ? `${color}1f`
                        : "rgba(255,255,255,0.02)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      cursor: "pointer",
                      boxSizing: "border-box",
                      boxShadow: isSel
                        ? `inset 0 0 0 1px ${color}55`
                        : undefined,
                    }}
                    onClick={(e) => handlePanelClick(e, rect.id)}
                  >
                    <span
                      style={{
                        fontSize: Math.max(
                          9,
                          Math.min(13, rect.w / 8, rect.h / 4),
                        ),
                        fontWeight: 700,
                        color: isSel ? color : `${color}88`,
                        letterSpacing: 1,
                        textTransform: "uppercase",
                        pointerEvents: "none",
                      }}
                    >
                      P{ci + 1}
                    </span>
                  </div>
                );
              })}

              {handles.map((h, i) => (
                <div
                  key={`h${i}`}
                  style={{
                    position: "absolute",
                    left: h.dir === "horizontal" ? h.x - 2 : h.x,
                    top: h.dir === "vertical" ? h.y - 2 : h.y,
                    width: h.dir === "horizontal" ? 4 : h.w,
                    height: h.dir === "vertical" ? 4 : h.h,
                    background: "var(--accent)",
                    opacity: 0.8,
                    cursor:
                      h.dir === "horizontal" ? "col-resize" : "row-resize",
                    zIndex: 5,
                    borderRadius: 2,
                  }}
                  onMouseDown={(e) =>
                    onHandleMouseDown(e, h.splitNode, h.handleIdx)
                  }
                />
              ))}
            </div>

            {/* Physical screen border */}
            <div
              style={{
                position: "absolute",
                inset: 0,
                border: "2px solid rgba(255,255,255,0.07)",
                borderRadius: 8,
                pointerEvents: "none",
              }}
            />
          </div>

          <div
            style={{ fontSize: 11, color: "var(--text3)", textAlign: "center" }}
          >
            Canvas: {canvasW}×{canvasH}px
            {rotationDeg !== 0 &&
              ` · Physical footprint: ${rotationDeg === 90 || rotationDeg === 270 ? `${canvasH}×${canvasW}` : `${canvasW}×${canvasH}`}px`}
          </div>
        </div>

        {/* ─── Right: Persistent Split Options panel ─── */}
        <aside
          style={{
            background: "var(--bg2)",
            border: "1px solid var(--border)",
            borderRadius: 10,
            padding: 14,
            position: "sticky",
            top: 16,
          }}
        >
          <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom: 10 }}>
            <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: 1.5, textTransform: "uppercase", color: "var(--text3)" }}>
              Split Options
            </div>
            <span style={{ fontSize: 11, fontWeight: 700, color: "var(--accent)", background: "var(--accent-soft)", borderRadius: 999, padding: "2px 9px" }}>
              {leafCount} / {MAX_PANELS}
            </span>
          </div>

          {selectedLeaf ? (
            <>
              <div
                style={{
                  padding: "8px 10px",
                  marginBottom: 12,
                  borderRadius: 6,
                  background: "var(--bg3)",
                  border: "1px solid var(--border2)",
                  fontSize: 12,
                  color: "var(--text2)",
                }}
              >
                Selected:{" "}
                <span style={{ color: "var(--accent)", fontWeight: 600 }}>
                  Panel {selectedIndex}
                </span>
              </div>

              <button
                onClick={() => doSplit("horizontal")}
                disabled={!canSplit}
                style={splitBtnStyle(canSplit)}
              >
                <span className="material-symbols-outlined" style={{fontSize:18,marginRight:8}}>vertical_split</span>
                <span style={{ flex: 1, textAlign: "left" }}>
                  <div style={{ fontWeight: 600 }}>Split Horizontal</div>
                  <div style={{ fontSize: 11, opacity: 0.6 }}>
                    Divide left ↔ right
                  </div>
                </span>
              </button>

              <button
                onClick={() => doSplit("vertical")}
                disabled={!canSplit}
                style={splitBtnStyle(canSplit)}
              >
                <span className="material-symbols-outlined" style={{fontSize:18,marginRight:8}}>horizontal_split</span>
                <span style={{ flex: 1, textAlign: "left" }}>
                  <div style={{ fontWeight: 600 }}>Split Vertical</div>
                  <div style={{ fontSize: 11, opacity: 0.6 }}>
                    Divide top ↕ bottom
                  </div>
                </span>
              </button>

              <button
                onClick={doRemove}
                disabled={!canRemove}
                style={{ ...splitBtnStyle(canRemove, true), marginTop: 12 }}
                title={
                  !canRemove
                    ? "Root panel can't be removed"
                    : "Remove this split"
                }
              >
                <span className="material-symbols-outlined" style={{fontSize:16,marginRight:8}}>delete</span>
                <span style={{ flex: 1, textAlign: "left", fontWeight: 600 }}>
                  Remove Split
                </span>
              </button>

              {leafCount >= MAX_PANELS && (
                <div
                  style={{
                    marginTop: 12,
                    padding: "8px 10px",
                    fontSize: 11,
                    color: "var(--danger)",
                    background: "var(--danger-soft)",
                    border: "1px solid rgba(220,38,38,0.25)",
                    borderRadius: 6,
                  }}
                >
                  Maximum of {MAX_PANELS} panels reached.
                </div>
              )}
            </>
          ) : (
            <div
              style={{ fontSize: 12, color: "var(--text3)", lineHeight: 1.6 }}
            >
              Click any panel on the canvas to start splitting.
            </div>
          )}

          <div style={{ marginTop: 14, padding: "12px", borderRadius: 10, background: "var(--accent-soft)", display: "flex", gap: 10, alignItems: "flex-start" }}>
            <span className="material-symbols-outlined" style={{ fontSize: 18, color: "var(--accent)" }}>lightbulb</span>
            <div style={{ fontSize: 11.5, color: "var(--text2)", lineHeight: 1.5 }}>
              <strong style={{ color: "var(--text)" }}>Pro tip:</strong> click a panel to select it, then drag the handles between panels to resize. Up to {MAX_PANELS} panels.
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

// Helper to build button styles cleanly.
function splitBtnStyle(enabled, danger = false) {
  return {
    display: "flex",
    alignItems: "center",
    width: "100%",
    padding: "10px 12px",
    marginBottom: 6,
    border: `1px solid ${danger ? "rgba(220,38,38,0.25)" : "var(--border2)"}`,
    borderRadius: 6,
    background: danger ? "rgba(220,38,38,0.06)" : "var(--bg3)",
    color: enabled ? (danger ? "#ff7c7c" : "var(--text)") : "var(--text3)",
    cursor: enabled ? "pointer" : "not-allowed",
    opacity: enabled ? 1 : 0.5,
    fontFamily: "var(--font-body)",
    fontSize: 13,
    textAlign: "left",
    transition: "all 0.15s",
  };
}
