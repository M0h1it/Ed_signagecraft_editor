// src/auth/AuthScreen.jsx
import { useState } from "react";
import { api, setToken } from "../api/client.js";
import { toast } from "../ui/alerts.jsx";

export default function AuthScreen({ onAuthed }) {
  const [mode, setMode] = useState("login"); // 'login' | 'register'
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    try {
      const fn = mode === "login" ? api.login(email, password) : api.register(email, password, name);
      const { token, user } = await fn;
      setToken(token);
      toast.success(mode === "login" ? "Welcome back" : "Account created");
      onAuthed(user);
    } catch (e) {
      toast.error(mode === "login" ? "Couldn't sign in" : "Couldn't create account", e.message);
    } finally {
      setBusy(false);
    }
  }

  const field = { marginBottom: 14 };
  const label = { display: "block", fontSize: 11, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--text3)", marginBottom: 6 };
  const input = {
    width: "100%", padding: "12px 14px", background: "var(--bg3)", border: "1px solid var(--border2)",
    borderRadius: "var(--radius-sm)", color: "var(--text)", fontSize: 14, outline: "none",
  };
  const onFocus = (e) => { e.target.style.borderColor = "var(--accent)"; e.target.style.boxShadow = "0 0 0 3px var(--accent-soft)"; };
  const onBlur = (e) => { e.target.style.borderColor = "var(--border2)"; e.target.style.boxShadow = "none"; };

  const seg = (id, text) => {
    const on = mode === id;
    return (
      <button onClick={() => setMode(id)} style={{
        flex: 1, padding: "9px 0", borderRadius: 8, border: "none", cursor: "pointer", fontSize: 13.5, fontWeight: 700,
        background: on ? "var(--bg2)" : "transparent", color: on ? "var(--accent)" : "var(--text2)",
        boxShadow: on ? "var(--shadow)" : "none", transition: "all .15s",
      }}>{text}</button>
    );
  };

  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 20,
      background: "radial-gradient(1100px 520px at 50% -10%, rgba(79,70,229,0.10), transparent 60%), var(--bg)" }}>
      <div className="sweet-pop" style={{ width: 400, maxWidth: "100%", padding: 34, background: "var(--bg2)",
        border: "1px solid var(--border)", borderRadius: 20, boxShadow: "var(--shadow-lg)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
          <span style={{ width: 40, height: 40, borderRadius: 11, background: "var(--accent-soft)", display: "grid", placeItems: "center" }}>
            <span className="material-symbols-outlined" style={{ color: "var(--accent)", fontSize: 24 }}>dashboard</span>
          </span>
          <span style={{ fontFamily: "var(--font-display)", fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em" }}>
            Signage<span style={{ color: "var(--accent)" }}>Craft</span>
          </span>
        </div>
        <div style={{ color: "var(--text2)", fontSize: 13.5, marginBottom: 20 }}>
          {mode === "login" ? "Sign in to manage your screens." : "Create your account to get started."}
        </div>

        <div style={{ display: "flex", gap: 4, padding: 4, background: "var(--bg3)", borderRadius: 11, marginBottom: 20 }}>
          {seg("login", "Sign in")}{seg("register", "Register")}
        </div>

        {mode === "register" && (
          <div style={field}>
            <label style={label}>Name</label>
            <input style={input} placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} onFocus={onFocus} onBlur={onBlur} />
          </div>
        )}
        <div style={field}>
          <label style={label}>Email</label>
          <input style={input} placeholder="you@company.com" value={email} onChange={(e) => setEmail(e.target.value)} onFocus={onFocus} onBlur={onBlur} />
        </div>
        <div style={field}>
          <label style={label}>Password</label>
          <input style={input} type="password" placeholder="••••••••" value={password}
            onChange={(e) => setPassword(e.target.value)} onFocus={onFocus} onBlur={onBlur}
            onKeyDown={(e) => e.key === "Enter" && submit()} />
        </div>

        <button onClick={submit} disabled={busy}
          style={{ width: "100%", padding: 13, marginTop: 6, background: "var(--accent)", color: "var(--on-accent)",
            border: "none", borderRadius: "var(--radius-sm)", fontWeight: 700, fontSize: 14.5, cursor: "pointer",
            boxShadow: "var(--shadow)", opacity: busy ? 0.7 : 1 }}>
          {busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}
        </button>
      </div>
    </div>
  );
}
