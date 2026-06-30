# SignageCraft — Digital Signage Layout Editor

A browser-based editor to design multi-panel digital signage layouts,
upload media per panel, and export a self-contained HTML + ZIP project.

---

## Prerequisites

Before you start, install these on your computer:

### 1. Install Node.js
Node.js is the runtime that powers the dev tools.

- Go to: https://nodejs.org
- Download the **LTS version** (e.g. 20.x or 22.x)
- Run the installer — it also installs `npm` automatically
- Verify install by opening Terminal (Mac/Linux) or Command Prompt (Windows):

```bash
node -v     # should print something like v20.11.0
npm -v      # should print something like 10.2.4
```

---

## Project Setup

### Step 1 — Create the project folder

Open your Terminal / Command Prompt and run:

```bash
mkdir signage-editor
cd signage-editor
```

### Step 2 — Copy all the source files

Copy the provided files into the folder so the structure looks like this:

```
signage-editor/
├── index.html
├── package.json
├── vite.config.js
└── src/
    ├── main.jsx
    ├── App.jsx
    ├── App.css
    └── components/
        ├── ScreenSelector.jsx
        ├── OrientationSelector.jsx
        ├── DivisionSelector.jsx
        └── CanvasEditor.jsx
```

### Step 3 — Install dependencies

Inside the `signage-editor` folder, run:

```bash
npm install
```

This installs:
- `react` and `react-dom` — the UI framework
- `jszip` — creates ZIP files in the browser
- `file-saver` — triggers the browser download
- `vite` — the fast dev server and build tool

### Step 4 — Start the development server

```bash
npm run dev
```

You'll see output like:

```
  VITE v5.4.2  ready in 300ms

  ➜  Local:   http://localhost:5173/
  ➜  Network: use --host to expose
```

Open your browser and go to: **http://localhost:5173**

The app is live! Any file you save will instantly hot-reload in the browser.

---

## How to Use the Editor

### Step 1 — Screen Size
- Enter a project name (e.g. "Lobby Display")
- Pick a preset resolution or enter a custom width × height

### Step 2 — Orientation
- Choose Landscape or Portrait
- The canvas dimensions update accordingly

### Step 3 — Division
- Choose how many panels: 1, 2, 3, or 4
- Choose split direction: Side by Side (horizontal) or Top to Bottom (vertical)
- See a live preview before proceeding

### Step 4 — Editor
- Click any panel to select it
- Use the sidebar to upload an image or video to that panel
- Drag the yellow handles between panels to resize ratios live
- Toggle Cover / Contain fit mode per panel
- When ready, click **Download ZIP**

### Exported ZIP Structure
```
your-project-name.zip
├── index.html        ← ready to run on any screen
└── assets/
    ├── panel1.jpg
    ├── panel2.mp4
    └── panel3.png
```

The exported HTML:
- Has exact pixel dimensions of your chosen screen
- Videos autoplay, muted, looped
- Images are static with your chosen fit mode
- Zero external dependencies — works offline

---

## Build for Production

To create an optimized build:

```bash
npm run build
```

Output goes into the `dist/` folder. You can deploy this to any static host.

---

## Tech Stack

| Tool | Purpose |
|---|---|
| React 18 | UI components |
| Vite 5 | Dev server + build |
| JSZip | ZIP generation in browser |
| FileSaver.js | Browser download trigger |
| CSS Variables | Dark theme design system |
| Object URLs | In-memory media handling |

---

## Troubleshooting

**Port already in use?**
```bash
npm run dev -- --port 3000
```

**node_modules missing after cloning?**
```bash
npm install
```

**White screen / JS errors?**
Check the browser console (F12) for error messages.

**Video not playing in exported HTML?**
Make sure your video is MP4 (H.264 codec) or WebM for broadest browser support.
