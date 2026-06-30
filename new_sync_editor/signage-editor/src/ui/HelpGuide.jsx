// src/ui/HelpGuide.jsx — platform guidelines & guidance, opened from the header Help button.
const MI = ({ name, size = 20, color }) => (
  <span className="material-symbols-outlined" style={{ fontSize: size, color: color || "var(--accent)" }}>{name}</span>
);

const SECTIONS = [
  { icon: "rocket_launch", title: "Getting started",
    body: "SignageCraft turns any Android tablet or phone into a managed display. Create a design, pair your screens, then publish — screens poll the server and update automatically." },
  { icon: "add_box", title: "Create a design",
    body: "Click Create to open the editor wizard: name the project and pick a resolution, choose orientation, pick Single Screen or Video Wall, then design your layout by splitting panels. Drop media or text into each panel." },
  { icon: "dashboard", title: "Panels & layout",
    body: "Select a panel, then use Split Options to divide it horizontally or vertically (up to 16 panels). Drag the handles between panels to resize. Each panel can hold a video, image, or text layer with animation." },
  { icon: "grid_view", title: "Video walls",
    body: "A video wall slices one design across multiple synced screens. Pick a preset (2×2, 3×1…) or set custom columns and rows. The wall uses the exact same panel layout, text, and animations as a single screen — it's just rendered across more devices and exported as one ZIP per screen." },
  { icon: "monitor", title: "Pair & manage screens",
    body: "On the Screens tab, pair a device with its code. Online/offline status updates live. Assign screens to groups to control many at once." },
  { icon: "playlist_play", title: "Playlists",
    body: "A playlist is an ordered list of videos, designs, and images with per-item durations. Assign a playlist to a screen or group; the item count and total runtime show on each playlist." },
  { icon: "group_work", title: "Groups & sync",
    body: "Groups keep multiple screens playing in lockstep. Set an Active Playlist and a Content Fill mode per group. Use Re-sync to restart everyone together, or Update to push the latest content. Click a group's screen count to see its devices." },
  { icon: "ios_share", title: "Publish & export",
    body: "From the editor, Save stores the design in your library; Export builds a ZIP (one per screen for walls) containing the rendered HTML with all media, text, and animations baked in, ready to load on the player." },
];

export default function HelpGuide({ onClose }) {
  return (
    <div className="sweet-pop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      style={{ position: "fixed", inset: 0, background: "rgba(16,24,40,0.45)", backdropFilter: "blur(2px)", display: "grid", placeItems: "center", zIndex: 1200, padding: 20 }}>
      <div style={{ width: 640, maxWidth: "100%", maxHeight: "86vh", background: "var(--bg2)", border: "1px solid var(--border)", borderRadius: 18, boxShadow: "var(--shadow-lg)", display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "20px 24px", borderBottom: "1px solid var(--border)" }}>
          <span style={{ width: 40, height: 40, borderRadius: 11, background: "var(--accent-soft)", display: "grid", placeItems: "center" }}>
            <MI name="help" size={22} />
          </span>
          <div style={{ flex: 1 }}>
            <div style={{ fontFamily: "var(--font-display)", fontSize: 18, fontWeight: 700 }}>Guidelines & guidance</div>
            <div style={{ fontSize: 12.5, color: "var(--text3)" }}>Everything you need to run SignageCraft</div>
          </div>
          <button onClick={onClose} style={{ width: 34, height: 34, borderRadius: 9, border: "none", background: "transparent", cursor: "pointer", color: "var(--text2)", display: "grid", placeItems: "center" }}>
            <MI name="close" size={20} color="var(--text2)" />
          </button>
        </div>
        <div style={{ overflowY: "auto", padding: 24, display: "flex", flexDirection: "column", gap: 18 }}>
          {SECTIONS.map((s) => (
            <div key={s.title} style={{ display: "flex", gap: 14 }}>
              <span style={{ width: 38, height: 38, borderRadius: 10, background: "var(--accent-soft)", display: "grid", placeItems: "center", flexShrink: 0 }}>
                <MI name={s.icon} size={20} />
              </span>
              <div>
                <div style={{ fontWeight: 700, fontSize: 14.5, marginBottom: 3 }}>{s.title}</div>
                <div style={{ fontSize: 13.5, color: "var(--text2)", lineHeight: 1.55 }}>{s.body}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
