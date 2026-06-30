# SignageCraft — Digital Signage Suite

A complete, self-hosted **digital signage system**: design multi-panel layouts in a browser, publish them to screens over your own network, and play them unattended on cheap Android boxes/TVs. It does the three things a signage platform needs — **content delivery**, **synced playback** across grouped screens, and **remote management** — without depending on any third-party SaaS.

> Built from scratch as three cooperating pieces: a Node + MySQL backend, a React visual editor with a management dashboard, and a native Kotlin Android player. It's **local-first** — everything runs on your own LAN, and moving to a hosted server later is just a config change.

---

## Table of Contents

- [What it is](#what-it-is)
- [How the pieces fit together](#how-the-pieces-fit-together)
- [Repository layout](#repository-layout)
- [Tech stack](#tech-stack)
- [Prerequisites](#prerequisites)
- [Setup: 1) Backend](#setup-1-backend)
- [Setup: 2) Editor + Dashboard](#setup-2-editor--dashboard)
- [Setup: 3) Android player](#setup-3-android-player)
- [End-to-end: from design to screen](#end-to-end-from-design-to-screen)
- [Key features](#key-features)
- [How sync & remote updates work](#how-sync--remote-updates-work)
- [Database](#database)
- [Going from local to hosted](#going-from-local-to-hosted)
- [Author](#author)

---

## What it is

Three components work together:

1. **Backend (`signage-backend`)** — a Node/Express + MySQL server. It stores users, media, designs (HTML bundles), playlists, groups, and devices; serves media for download; transcodes uploaded videos so low-end players can decode them; and exposes a REST API for both the dashboard (JWT auth) and the screens (per-device tokens).
2. **Editor + Dashboard (`signage-editor`)** — a React/Vite web app. A step-by-step **layout editor** lets you split a screen into panels, drop an image or video into each, add styled/animated text, and design **video walls**. A **dashboard** then manages everything remotely: media library, playlists, screens (pairing), and groups. Designs can be **exported as a self-contained HTML + ZIP** (works offline on any screen) or **published to the backend** and assigned to real devices.
3. **Android player (`signage-player-android`)** — a small Kotlin app for Android 10+ boxes/TVs/tablets. On first launch you enter the server address; it registers and shows a 6-digit pairing code. Once paired in the dashboard, it polls for its assigned content, plays it fullscreen in a WebView, sends heartbeats so the dashboard shows it online, reloads only when content changes, keeps the screen awake, and relaunches after a reboot.

A nice property: **the management side works before you build the APK.** You can log in, design, publish, and even open a published design's URL in any browser to verify it. The player is the final step that puts real screens into unattended service.

---

## How the pieces fit together

```
   ┌───────────────────────────┐         design / manage          ┌──────────────────────┐
   │   Editor + Dashboard      │  ───────────────────────────────▶ │      Backend         │
   │   (React, in browser)     │   JWT · upload media & bundles    │  Node + Express      │
   │                           │ ◀───────────────────────────────  │  MySQL · /uploads    │
   └───────────────────────────┘        playlists / groups         │  video transcode     │
                                                                    └──────────┬───────────┘
                                                                               │ poll every ~7s
                                                                               │ X-Device-Token
                                                                    ┌──────────▼───────────┐
                                                                    │  Android Player(s)    │
                                                                    │  fullscreen WebView   │
                                                                    │  cache · boot · sync  │
                                                                    └──────────────────────┘
```

All three live on the same WiFi/LAN. The backend serves media and bundles; the player downloads and plays them; the dashboard changes what each screen shows, and screens pick it up on their next poll.

---

## Repository layout

```
.
└── new_sync_editor/
    ├── signage-backend/          # Node + Express + MySQL API (content, sync, management)
    │   ├── src/
    │   │   ├── server.js         # app entry; mounts routes; serves /uploads
    │   │   ├── routes/           # auth, media, bundles, playlists, groups, devices
    │   │   └── util/             # transcode (ffmpeg), syncAsset
    │   ├── db.sql                # schema (used by `npm run init-db`)
    │   ├── DATABASE.md           # step-by-step MySQL setup guide
    │   └── README.md             # backend-specific docs + full API reference
    │
    ├── signage-editor/           # React + Vite editor & management dashboard
    │   ├── src/
    │   │   ├── App.jsx           # the layout editor wizard
    │   │   ├── components/       # canvas editor, panel tree, text/video-wall tools
    │   │   ├── dashboard/        # Designs, Media, Playlists, Screens, Groups tabs
    │   │   ├── api/              # client, publish, buildBundle
    │   │   └── utils/            # HTML export, fonts, video-wall ZIPs, undo/redo
    │   └── README.md             # editor-specific docs + usage walkthrough
    │
    ├── signage-player-android/   # Native Kotlin player (fullscreen WebView)
    │   ├── app/src/main/java/com/signagecraft/player/   # MainActivity, Api, MediaCache, BootReceiver…
    │   └── README.md             # build (Android Studio / gradlew) + install guide
    │
    └── signagecraft_editor_databasae.sql   # full DB dump (alternative to db.sql)
```

> Each subfolder has its **own detailed README** — this top-level file is the overview that connects them. For deep details (full API endpoint list, editor usage steps, APK build options), see those.

---

## Tech stack

**Backend** — Node.js, **Express 4**, **MySQL 8** (`mysql2`), JWT auth (`jsonwebtoken`) + `bcryptjs`, `multer` uploads, `express-async-errors`, `cors`, `dotenv`. Optional **ffmpeg** for video transcoding (degrades gracefully if absent).

**Editor + Dashboard** — **React 18**, **Vite 5**, `jszip` + `file-saver` for in-browser ZIP export, CSS-variable dark theme, Google Fonts integration, Object URLs for in-memory media.

**Android player** — **Kotlin**, native Android (min Android 10), fullscreen/immersive WebView, local media cache, boot receiver, Gradle build. Deliberately dependency-light for reliability on low-end hardware.

---

## Prerequisites

- **Node.js 18+** (20 LTS recommended) and **npm**
- **MySQL 8+**
- **ffmpeg** on the backend host (optional, for video transcoding — without it, originals are served as-is)
- **Android Studio** (recommended) to build the player APK
- All devices on the **same WiFi / LAN** for local use

---

## Setup: 1) Backend

```bash
cd new_sync_editor/signage-backend
npm install
```

Create a `.env` file with your settings (the backend reads these via `dotenv`):

```env
PORT=3000
JWT_SECRET=<a-long-random-string>
DB_HOST=localhost
DB_PORT=3306
DB_USER=signage_app
DB_PASSWORD=<your-db-password>
DB_NAME=signage
# Your machine's LAN IP so Android devices can download media, e.g.
# BASE_URL=http://192.168.1.50:3000   (leave blank while testing on one machine)
BASE_URL=
```

Initialize the database and start the server:

```bash
npm run init-db     # creates the `signage` DB + tables from db.sql
npm start           # http://0.0.0.0:3000   (use `npm run dev` for auto-restart)
```

Find your LAN IP so screens can reach this machine:

- macOS/Linux: `hostname -I` (or `ipconfig getifaddr en0`)
- Windows: `ipconfig` → IPv4 Address

See `signage-backend/README.md` for the **complete API reference** and `signage-backend/DATABASE.md` for a copy-paste MySQL setup walkthrough.

---

## Setup: 2) Editor + Dashboard

```bash
cd new_sync_editor/signage-editor
npm install
npm run dev        # http://localhost:5173
```

Build for production (static output to `dist/`, deployable to any static host):

```bash
npm run build
npm run preview
```

The app opens to a login/register screen (talking to your backend), then the **dashboard**. From there you can open the **editor** to design, manage your **media / playlists / screens / groups**, and **publish** designs to devices.

---

## Setup: 3) Android player

The simplest path is **Android Studio**:

1. *Open* the `new_sync_editor/signage-player-android` folder (the one with `settings.gradle`).
2. Let Gradle sync finish (first time downloads the SDK + Gradle).
3. *Build → Build Bundle(s) / APK(s) → Build APK(s)*.
4. APK lands at `app/build/outputs/apk/debug/app-debug.apk`.

Or from the command line (Android SDK + `ANDROID_HOME` required):

```bash
cd new_sync_editor/signage-player-android
./gradlew assembleDebug          # Windows: .\gradlew.bat assembleDebug
```

Install the APK on the box, open it, enter your server URL (e.g. `http://192.168.1.50:3000`), and a pairing code appears. Full details and troubleshooting are in `signage-player-android/README.md`.

---

## End-to-end: from design to screen

1. **Start the backend** and **register/log in** on the dashboard.
2. **Design** a layout in the editor — pick screen size and orientation, choose single screen or video wall, split into panels, drop in images/videos, add text. **Publish** it (or export the HTML+ZIP to run a screen standalone).
3. **Make a playlist** and add your design/media to it; optionally put screens into a **group** so they sync.
4. **Boot the player** on a screen, note its 6-digit pairing code, and **pair it** in the dashboard (Screens → Pair).
5. **Assign** the playlist/group to that screen. On its next poll (~7s) the screen downloads and starts playing. Change the assignment anytime — screens pick it up automatically.

---

## Key features

- **Visual layout editor** — a guided wizard: screen size → orientation → single/wall → panel division (1–4 panels, horizontal or vertical split) → canvas. Drag handles resize panel ratios live; toggle **Cover/Contain** fit per panel.
- **Per-panel media** — drop an image or video into any panel; videos export muted, autoplaying, and looped.
- **Styled, animated text layers** — fonts (Google Fonts), size, weight, italic/underline, color, alignment, padding, rotation, and entrance/loop animations.
- **Video walls** — design one layout across a `cols × rows` wall; the published bundle contains the whole design and **each screen renders only its slice at runtime** (via URL params the player injects), kept aligned to a shared clock.
- **Two ways to ship** — **export** a zero-dependency HTML+ZIP that runs offline on any screen, or **publish** a bundle to the backend and assign it to devices.
- **Management dashboard** — media library, playlists, screen pairing/status, and groups.
- **Video transcoding** — uploaded videos are normalized to H.264 Baseline / yuv420p / ≤1080p with faststart so cheap Android decoders don't freeze (falls back to the original if ffmpeg isn't installed).
- **Offline-resilient player** — caches media, keeps showing the last content if the network drops, and relaunches after reboot.

---

## How sync & remote updates work

Both are intentionally simple and fully local, using **polling** instead of push:

- **Remote updates** — each screen caches its playlist's `updated_at`. When the dashboard changes the assignment, the next poll sees a new timestamp and the screen re-downloads and refreshes (no flicker on unchanged content).
- **Group sync** — the backend sends `anchor_ms`, `server_time_ms`, and `loop_duration_ms`. Every screen computes the same position in the loop:

  ```
  positionInLoop = (server_time_ms − anchor_ms) % loop_duration_ms
  ```

  and corrects its clock against `server_time_ms` each poll, so grouped screens stay aligned. (WebSockets/FCM could later replace polling for instant push without changing this math.)

---

## Database

Engine: **MySQL 8+**. The schema is in `signage-backend/db.sql` (applied by `npm run init-db`), with a full dump also at `signagecraft_editor_databasae.sql`. Main tables:

- `users` — dashboard accounts (JWT auth)
- `media` — uploaded images/videos
- `bundles` — published editor designs (HTML + assets)
- `playlists`, `playlist_items` — what plays and for how long
- `devices` — registered screens (per-device tokens, pairing codes, online status)
- `device_groups` — groups of screens that share a synced clock

`signage-backend/DATABASE.md` is a complete, ordered MySQL setup guide (install → create user → create DB → load schema).

---

## Going from local to hosted

The system is local-first by design. To move it onto a real host later, you only change configuration — not code:

- Point the backend `.env` at your hosted MySQL and set `BASE_URL` to the public URL.
- Rebuild/redeploy the editor with the backend's public URL.
- Set each player's server address to the public URL.

---

## Author

Built by [**@M0h1it**](https://github.com/M0h1it).
Organization - Experiences Digital Pvt Ltd
