// src/api/publish.js
// Publishes an editor design to a screen as an HTML bundle (matches the editor's
// ZIP export), then assigns it via a one-item playlist so groups/sync/remote
// update all keep working. Also supports a simple media-rotation publish.

import { api } from "./client.js";
import { buildBundle } from "./buildBundle.js";

const BASE = api.base;

// Build a human name with optional 1-based row/col, e.g. "Menu r2c1".
export function wallName(projectName, tile) {
  const base = projectName || "Untitled";
  if (tile && tile.cols && tile.rows) {
    return `${base} r${(tile.row || 0) + 1}c${(tile.col || 0) + 1}`;
  }
  return base;
}

// Upload a bundle (index.html + assets) and return the server's response
// ({ bundle_id, folder, screen_type, cols, rows, index_url }).
async function uploadBundle({ projectName, name, html, assets, screenType = "single", cols = 1, rows = 1, videoSec = 0 }) {
  const fd = new FormData();
  fd.append("name", name || projectName || "Untitled");
  fd.append("screen_type", screenType);
  fd.append("cols", String(cols));
  fd.append("rows", String(rows));
  fd.append("video_sec", String(Math.max(0, videoSec | 0)));
  // index.html first
  fd.append("files", new File([html], "index.html", { type: "text/html" }));
  fd.append("paths", "index.html");
  for (const a of assets) {
    fd.append("files", a.file, a.file.name);
    fd.append("paths", a.name); // e.g. assets/panel-1.mp4
  }
  const res = await fetch(`${BASE}/api/bundles`, {
    method: "POST",
    headers: { Authorization: `Bearer ${localStorage.getItem("signage_token")}` },
    body: fd,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "bundle upload failed");
  return data;
}

/**
 * publishTemplate — save a SINGLE-screen design to the Designs dashboard only.
 * @returns {{ bundleId:number, indexUrl:string, screenType:'single', cols:1, rows:1 }}
 */
export async function publishTemplate({ design, videoSec = 0 }) {
  const { html, assets } = buildBundle(design);
  const data = await uploadBundle({
    name: design.projectName, html, assets,
    screenType: "single", cols: 1, rows: 1, videoSec,
  });
  return { bundleId: data.bundle_id, indexUrl: data.index_url, screenType: "single", cols: 1, rows: 1 };
}

/**
 * publishFullTemplate — save a FULL-screen (video wall) design as ONE full
 * bundle to the Designs dashboard only. The bundle contains the whole wall and
 * is sliced per-screen at runtime by the player. Tagged screen_type='video_wall' with
 * its cols×rows so the dashboard can restrict it to groups.
 * @returns {{ bundleId, indexUrl, screenType:'video_wall', cols, rows }}
 */
export async function publishFullTemplate({ design, cols, rows, videoSec = 0 }) {
  const C = Math.max(1, cols | 0), R = Math.max(1, rows | 0);
  const { html, assets } = buildBundle(design); // whole design, runtime slicing
  const data = await uploadBundle({
    name: design.projectName, html, assets,
    screenType: "video_wall", cols: C, rows: R, videoSec,
  });
  return { bundleId: data.bundle_id, indexUrl: data.index_url, screenType: "video_wall", cols: C, rows: R };
}