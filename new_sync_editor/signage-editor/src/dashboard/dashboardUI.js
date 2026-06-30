// src/dashboard/dashboardUI.js  — shared tokens + helpers (no JSX; valid .js)
import { useState, useEffect, useCallback, createElement } from "react";
import { confirmDialog, promptDialog } from "../ui/alerts.jsx";

export const card = {
  background: "var(--bg2)", border: "1px solid var(--border)",
  borderRadius: "var(--radius)", padding: 22, marginBottom: 16,
  boxShadow: "var(--shadow)",
};
export const btnSm = {
  padding: "8px 14px", borderRadius: 10, fontSize: 13, cursor: "pointer", fontWeight: 600,
  border: "1px solid var(--border2)", background: "var(--bg2)", color: "var(--text)",
};
export const btnPrimary = {
  ...btnSm, background: "var(--accent)", color: "var(--on-accent)", fontWeight: 700, border: "none",
};
export const btnDanger = {
  ...btnSm, color: "var(--danger)", borderColor: "rgba(220,38,38,0.35)", background: "var(--bg2)",
};
export const sel = {
  padding: "8px 12px", borderRadius: 10, background: "var(--bg3)",
  color: "var(--text)", border: "1px solid var(--border2)", fontSize: 13, cursor: "pointer",
};
export const iconBtn = {
  width: 34, height: 34, borderRadius: 9, cursor: "pointer", fontSize: 14,
  border: "1px solid var(--border2)", background: "var(--bg2)", color: "var(--text2)",
  display: "inline-flex", alignItems: "center", justifyContent: "center",
};
export const sectionLabel = {
  fontSize: 11, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase",
  color: "var(--text3)",
};

// Sweet-alert helpers (async). Callers: `if (!(await confirmDelete(...))) return;`
export function confirmDelete(label) {
  return confirmDialog({
    title: `Delete ${label}?`,
    message: "This can't be undone.",
    confirmText: "Delete",
    danger: true,
  });
}
export function promptRename(title, value) {
  return promptDialog({ title, value, confirmText: "Save" });
}

// Material Symbols icon span (returns a React element; usable from .js)
export function Icon(name, props = {}) {
  return createElement("span", {
    className: "material-symbols-outlined",
    style: { fontSize: props.size || 20, color: props.color || "inherit", ...(props.style || {}) },
  }, name);
}

export function Empty({ text, icon }) {
  return createElement(
    "div",
    { style: { textAlign: "center", color: "var(--text3)", padding: 48, fontSize: 14,
      background: "var(--bg2)", border: "1px dashed var(--border2)", borderRadius: "var(--radius)" } },
    icon ? createElement("div", { style: { marginBottom: 8 } }, Icon(icon, { size: 30, color: "var(--text3)" })) : null,
    text
  );
}

export function useAsync(fn, deps = []) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const run = useCallback(() => {
    fn().then(setData).catch((e) => setErr(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { run(); }, [run]);
  return { data, err, reload: run };
}
// ── Device sync status ─────────────────────────────────────────────────────
// Only meaningful for ONLINE devices. Offline devices never show "updating".
// "updating" appears only when there's a pending content change the device
// hasn't picked up yet; it clears to "synced" once the device checks in.
export function syncState(d) {
  if (!d || !d.online) return "offline";
  const target = Number(d.target_refresh_at || 0);
  if (!target) return "idle";                 // nothing assigned/changed yet
  return d.content_synced ? "synced" : "updating";
}
export const SYNC_META = {
  offline: { label: "Offline", icon: "cloud_off", color: "var(--danger)" },
  idle:    { label: "Ready",   icon: "check_circle", color: "var(--text3)" },
  updating:{ label: "Updating…", icon: "cloud_sync", color: "var(--warn)" },
  synced:  { label: "Up to date", icon: "cloud_done", color: "var(--success)" },
};
