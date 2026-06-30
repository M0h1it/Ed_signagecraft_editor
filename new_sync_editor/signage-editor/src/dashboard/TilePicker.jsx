// src/dashboard/TilePicker.jsx
// Video-wall tile picker. DISPLAYS positions as 1-based (row 1, col 1...) for
// humans, but STORES 0-based { cols, rows, col, row } (backend/player unchanged).
import { useState } from "react";
import { btnSm, btnPrimary, btnDanger } from "./dashboardUI.js";

export default function TilePicker({ device, onSave }) {
  const has = !!device.tile_cols;
  const [on, setOn] = useState(has);
  const [cols, setCols] = useState(device.tile_cols || 2);
  const [rows, setRows] = useState(device.tile_rows || 1);
  const [col, setCol] = useState(device.tile_col ?? 0);
  const [row, setRow] = useState(device.tile_row ?? 0);
  const [busy, setBusy] = useState(false);

  const c = Math.min(col, cols - 1);
  const r = Math.min(row, rows - 1);
  const clamp = (v, min, max) => { const n = parseInt(v, 10); return isNaN(n) ? min : Math.max(min, Math.min(max, n)); };

  async function save() { setBusy(true); try { await onSave({ cols, rows, col: c, row: r }); } finally { setBusy(false); } }
  async function clear() { setBusy(true); try { await onSave(null); setOn(false); } finally { setBusy(false); } }

  const numInput = { width: 54, padding: "4px 6px", borderRadius: 6, fontSize: 13, background: "var(--bg3)", color: "var(--text)", border: "1px solid var(--border2)" };

  if (!on) return <button style={btnSm} onClick={() => setOn(true)}>+ Video wall tile</button>;

  const cell = Math.max(20, Math.min(48, Math.floor(260 / cols)));

  return (
    <div style={{ marginTop: 12, padding: 14, borderRadius: 8, background: "var(--bg3)", border: "1px solid var(--border2)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 10, fontSize: 13, color: "var(--text2)", flexWrap: "wrap" }}>
        <span style={{ fontWeight: 600, color: "var(--text)" }}>Video wall</span>
        <label>Columns <input type="number" min="1" max="20" style={numInput} value={cols} onChange={(e) => setCols(clamp(e.target.value, 1, 20))} /></label>
        <label>Rows <input type="number" min="1" max="20" style={numInput} value={rows} onChange={(e) => setRows(clamp(e.target.value, 1, 20))} /></label>
      </div>
      <div style={{ fontSize: 12, color: "var(--text3)", marginBottom: 8 }}>Click this screen's position in the wall:</div>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, ${cell}px)`, gap: 4, marginBottom: 12 }}>
        {Array.from({ length: rows }).map((_, ri) =>
          Array.from({ length: cols }).map((_, ci) => {
            const isSel = ci === c && ri === r;
            return (
              <div key={`${ri}-${ci}`} onClick={() => { setCol(ci); setRow(ri); }}
                title={`row ${ri + 1}, col ${ci + 1}`}
                style={{ width: cell, height: Math.round(cell * 0.62), cursor: "pointer", borderRadius: 4, fontSize: 9,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  background: isSel ? "var(--accent)" : "var(--bg2)", color: isSel ? "#111" : "var(--text3)",
                  border: "1px solid " + (isSel ? "var(--accent)" : "var(--border2)"), fontWeight: isSel ? 700 : 400 }}>
                {/* 1-based label */}
                {`${ri + 1},${ci + 1}`}
              </div>
            );
          })
        )}
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <button style={btnPrimary} onClick={save} disabled={busy}>
          {busy ? "Saving…" : `Set tile (${rows}×${cols}, row ${r + 1}, col ${c + 1})`}
        </button>
        <button style={btnDanger} onClick={clear} disabled={busy}>Remove from wall</button>
      </div>
    </div>
  );
}
