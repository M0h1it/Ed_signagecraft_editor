// src/ui/alerts.jsx
// Bright "sweet alert" system — replaces native alert/confirm/prompt.
//   toast.success(title, msg) | toast.error | toast.info | toast.warn
//   await confirmDialog({ title, message, confirmText, danger })  -> boolean
//   await promptDialog({ title, message, value, placeholder })    -> string | null
// Mount <AlertHost/> once near the app root.
import { useEffect, useState } from "react";

// ── tiny store ────────────────────────────────────────────────────────────
let _id = 0;
const listeners = new Set();
let state = { toasts: [], dialog: null };
function emit() { listeners.forEach((l) => l(state)); }
function set(next) { state = { ...state, ...next }; emit(); }

function pushToast(type, title, message) {
  const id = ++_id;
  set({ toasts: [...state.toasts, { id, type, title, message }] });
  setTimeout(() => dismissToast(id), 4200);
  return id;
}
function dismissToast(id) {
  set({ toasts: state.toasts.filter((t) => t.id !== id) });
}

export const toast = {
  success: (title, message) => pushToast("success", title, message),
  error:   (title, message) => pushToast("error", title, message),
  info:    (title, message) => pushToast("info", title, message),
  warn:    (title, message) => pushToast("warn", title, message),
};

export function confirmDialog(opts = {}) {
  return new Promise((resolve) => {
    set({ dialog: { kind: "confirm", resolve, ...opts } });
  });
}
export function promptDialog(opts = {}) {
  return new Promise((resolve) => {
    set({ dialog: { kind: "prompt", resolve, value: opts.value || "", ...opts } });
  });
}

// ── styling helpers ─────────────────────────────────────────────────────────
const TOAST_STYLES = {
  success: { bar: "var(--accent2)", icon: "check_circle", tint: "var(--accent2-soft)", color: "var(--accent2)" },
  error:   { bar: "var(--danger)",  icon: "error",        tint: "var(--danger-soft)",  color: "var(--danger)" },
  warn:    { bar: "var(--warn)",    icon: "warning",      tint: "var(--warn-soft)",    color: "var(--warn)" },
  info:    { bar: "var(--accent)",  icon: "info",         tint: "var(--accent-soft)",  color: "var(--accent)" },
};

function Icon({ name, size = 20, color }) {
  return (
    <span className="material-symbols-outlined" style={{ fontSize: size, color }}>
      {name}
    </span>
  );
}

// ── host component ───────────────────────────────────────────────────────────
export default function AlertHost() {
  const [s, setS] = useState(state);
  useEffect(() => {
    const l = (next) => setS({ ...next });
    listeners.add(l);
    return () => listeners.delete(l);
  }, []);

  return (
    <>
      {/* toasts */}
      <div style={{ position: "fixed", right: 20, bottom: 20, zIndex: 4000, display: "flex", flexDirection: "column", gap: 10, maxWidth: "min(92vw, 380px)" }}>
        {s.toasts.map((t) => {
          const st = TOAST_STYLES[t.type] || TOAST_STYLES.info;
          return (
            <div key={t.id} className="sweet-pop" style={{
              display: "flex", gap: 12, alignItems: "flex-start", padding: "14px 14px 14px 16px",
              background: "var(--bg2)", borderRadius: 14, boxShadow: "var(--shadow-lg)",
              borderLeft: `4px solid ${st.bar}`,
            }}>
              <span style={{ width: 30, height: 30, borderRadius: 9, background: st.tint, display: "grid", placeItems: "center", flex: "0 0 auto" }}>
                <Icon name={st.icon} size={20} color={st.color} />
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 14, color: "var(--text)" }}>{t.title}</div>
                {t.message && <div style={{ fontSize: 13, color: "var(--text2)", marginTop: 2 }}>{t.message}</div>}
              </div>
              <button onClick={() => dismissToast(t.id)} style={{ background: "transparent", border: 0, cursor: "pointer", color: "var(--text3)", display: "grid", placeItems: "center" }}>
                <Icon name="close" size={18} color="var(--text3)" />
              </button>
            </div>
          );
        })}
      </div>

      {/* dialog */}
      {s.dialog && <Dialog dialog={s.dialog} />}
    </>
  );
}

function Dialog({ dialog }) {
  const isConfirm = dialog.kind === "confirm";
  const [val, setVal] = useState(dialog.value || "");
  const close = (result) => { dialog.resolve(result); set({ dialog: null }); };

  const danger = !!dialog.danger;
  const badgeTint = danger ? "var(--danger-soft)" : "var(--accent-soft)";
  const badgeColor = danger ? "var(--danger)" : "var(--accent)";
  const badgeIcon = danger ? "warning" : (isConfirm ? "help" : "edit");

  return (
    <div onMouseDown={(e) => e.target === e.currentTarget && close(isConfirm ? false : null)}
      style={{ position: "fixed", inset: 0, background: "rgba(16,24,40,0.45)", backdropFilter: "blur(2px)", display: "grid", placeItems: "center", zIndex: 4100, padding: 20 }}>
      <div className="sweet-pop" style={{ width: 420, maxWidth: "100%", background: "var(--bg2)", borderRadius: 18, boxShadow: "var(--shadow-lg)", padding: 26, textAlign: "center" }}>
        <div style={{ width: 52, height: 52, borderRadius: 14, background: badgeTint, display: "grid", placeItems: "center", margin: "0 auto 14px" }}>
          <Icon name={badgeIcon} size={28} color={badgeColor} />
        </div>
        <div style={{ fontFamily: "var(--font-display)", fontSize: 20, fontWeight: 700, color: "var(--text)" }}>{dialog.title}</div>
        {dialog.message && <div style={{ fontSize: 14, color: "var(--text2)", marginTop: 8, lineHeight: 1.5 }}>{dialog.message}</div>}

        {!isConfirm && (
          <input autoFocus value={val} placeholder={dialog.placeholder || ""}
            onChange={(e) => setVal(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") close(val.trim() || null); if (e.key === "Escape") close(null); }}
            style={{ width: "100%", marginTop: 16, padding: "12px 14px", borderRadius: 10, border: "1px solid var(--border2)", background: "var(--bg3)", color: "var(--text)", fontSize: 14, textAlign: "left" }} />
        )}

        <div style={{ display: "flex", gap: 10, marginTop: 22 }}>
          <button onClick={() => close(isConfirm ? false : null)}
            style={{ flex: 1, padding: "11px 16px", borderRadius: 10, cursor: "pointer", fontWeight: 600, fontSize: 14, background: "var(--bg2)", color: "var(--text2)", border: "1px solid var(--border2)" }}>
            {dialog.cancelText || "Cancel"}
          </button>
          <button autoFocus={isConfirm}
            onClick={() => close(isConfirm ? true : (val.trim() || null))}
            style={{ flex: 1, padding: "11px 16px", borderRadius: 10, cursor: "pointer", fontWeight: 700, fontSize: 14, border: "none",
              background: danger ? "var(--danger)" : "var(--accent)", color: "#fff" }}>
            {dialog.confirmText || (isConfirm ? "Confirm" : "Save")}
          </button>
        </div>
      </div>
    </div>
  );
}