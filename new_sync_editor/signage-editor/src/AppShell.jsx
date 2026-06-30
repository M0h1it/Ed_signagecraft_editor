// src/AppShell.jsx
// Top-level wrapper. Decides what to show:
//   - not logged in        -> AuthScreen
//   - logged in, dashboard -> Dashboard (remote management)
//   - logged in, editor    -> your EXISTING App wizard (unchanged)
//
// Your existing App.jsx is reused as-is for the editor flow. We only changed
// main.jsx to render <AppShell/> instead of <App/>.

import { useState } from "react";
import { getToken } from "./api/client.js";
import AuthScreen from "./auth/AuthScreen.jsx";
import Dashboard from "./dashboard/Dashboard.jsx";
import App from "./App.jsx"; // your existing editor wizard
import AlertHost from "./ui/alerts.jsx";

export default function AppShell() {
  const [authed, setAuthed] = useState(!!getToken());
  const [view, setView] = useState("dashboard"); // 'dashboard' | 'editor'

  return (
    <>
      <AlertHost />
      {!authed ? (
        <AuthScreen onAuthed={() => setAuthed(true)} />
      ) : view === "editor" ? (
        <App onExit={() => setView("dashboard")} />
      ) : (
        <Dashboard
          onOpenEditor={() => setView("editor")}
          onLogout={() => setAuthed(false)}
        />
      )}
    </>
  );
}