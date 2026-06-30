const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const pool = require("../db");
const { requireUser } = require("../auth");
const { makeBundleCompatible } = require("../util/transcode");

const router = express.Router();

const BUNDLES_DIR = path.join(__dirname, "..", "..", "uploads", "bundles");

// Each upload gets a fresh folder. Files keep their relative path via the
// "paths" field so index.html + assets/<file> land in the right place.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 500 * 1024 * 1024 },
});

function baseUrl(req) {
  return process.env.BASE_URL || `${req.protocol}://${req.get("host")}`;
}

// POST /api/bundles
// multipart: files[] (the bundle files), paths[] (relative path for each file,
// same order), name (optional). index.html must be one of the files.
router.post("/", requireUser, upload.array("files"), async (req, res) => {
  const files = req.files || [];
  if (!files.length) return res.status(400).json({ error: "no files" });

  let paths = req.body.paths;
  if (!Array.isArray(paths)) paths = paths ? [paths] : [];
  if (paths.length !== files.length)
    return res.status(400).json({ error: "paths/files length mismatch" });

  const folder = crypto.randomBytes(8).toString("hex");
  const dest = path.join(BUNDLES_DIR, folder);

  // Write each file at its relative path, guarding against path traversal.
  for (let i = 0; i < files.length; i++) {
    const rel = String(paths[i]).replace(/\\/g, "/");
    if (rel.includes("..") || rel.startsWith("/"))
      return res.status(400).json({ error: "bad path" });
    const full = path.join(dest, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, files[i].buffer);
  }

  if (!fs.existsSync(path.join(dest, "index.html")))
    return res.status(400).json({ error: "bundle must contain index.html" });

  // Phase 4: normalize any video baked into this design to Baseline H.264 (same
  // as uploaded media) so cheap Android decoders can play it — fixes the blank
  // wall tile. Best-effort: never blocks publish if ffmpeg is missing/slow.
  try {
    makeBundleCompatible(dest);
  } catch (e) {
    /* keep originals */
  }

  // Phase 7: design kind + wall grid. Defaults keep old callers working.
  // Accept both the new "video_wall" value (sent by the editor) and the legacy
  // "full"; store the canonical "full" so the DB column and the player (which
  // both understand "full") keep working without a migration.
  const isWall = req.body.screen_type === "full" || req.body.screen_type === "video_wall";
  const screenType = isWall ? "full" : "single";
  let cols = parseInt(req.body.cols, 10);
  let rows = parseInt(req.body.rows, 10);
  if (!Number.isFinite(cols) || cols < 1) cols = 1;
  if (!Number.isFinite(rows) || rows < 1) rows = 1;
  if (screenType === "single") {
    cols = 1;
    rows = 1;
  }

  // Auto-duration: the design's first-video length in seconds (0 = static).
  let videoSec = parseInt(req.body.video_sec, 10);
  if (!Number.isFinite(videoSec) || videoSec < 0) videoSec = 0;

  const [r] = await pool.query(
    "INSERT INTO bundles (user_id, name, folder, screen_type, `cols`, `rows`, video_sec) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [
      req.user.id,
      req.body.name || null,
      folder,
      screenType,
      cols,
      rows,
      videoSec,
    ],
  );

  res.json({
    bundle_id: r.insertId,
    folder,
    screen_type: screenType,
    cols,
    rows,
    video_sec: videoSec,
    index_url: `${baseUrl(req)}/uploads/bundles/${folder}/index.html`,
  });
});

// GET /api/bundles  -> list the user's published designs (templates)
router.get("/", requireUser, async (req, res) => {
  const [rows] = await pool.query(
    "SELECT id, name, folder, screen_type, `cols`, `rows`, video_sec, created_at FROM bundles WHERE user_id = ? ORDER BY id DESC",
    [req.user.id],
  );
  const base = baseUrl(req);
  res.json(
    rows.map((b) => ({
      ...b,
      index_url: `${base}/uploads/bundles/${b.folder}/index.html`,
    })),
  );
});

// POST /api/bundles/:id/assign  { deviceId? , groupId? }
// Wraps the design in a one-item playlist and assigns it to a screen or group.
router.post("/:id/assign", requireUser, async (req, res) => {
  const { deviceId, groupId } = req.body || {};
  const [b] = await pool.query(
    "SELECT * FROM bundles WHERE id = ? AND user_id = ?",
    [req.params.id, req.user.id],
  );
  if (!b.length) return res.status(404).json({ error: "design not found" });
  const design = b[0];
  const screenType = design.screen_type || "single";

  // Phase 7 scheduling rules:
  //   full   → must go to a GROUP (its screens each render a tile)
  //   single → must go to a single SCREEN
  if (screenType === "full" && !groupId) {
    return res.status(400).json({
      error: "A full-screen (wall) design can only be assigned to a group.",
    });
  }
  if (screenType === "full" && deviceId) {
    return res.status(400).json({
      error:
        "A full-screen (wall) design cannot be assigned to a single screen — pick a group.",
    });
  }
  if (screenType === "single" && groupId) {
    return res.status(400).json({
      error:
        "A single-screen design cannot be assigned to a group — pick one screen.",
    });
  }

  const indexUrl = `${baseUrl(req)}/uploads/bundles/${design.folder}/index.html`;

  // create the playlist + single html item.
  // Auto-duration: a video-backed design gets its item time from the video's
  // length (so it loops correctly and the group's sync loop math is right);
  // a static design stays 0 (∞ until the user sets it).
  const itemDuration = Math.max(0, parseInt(design.video_sec, 10) || 0);
  const [pl] = await pool.query(
    "INSERT INTO playlists (user_id, name) VALUES (?, ?)",
    [req.user.id, design.name || "Design"],
  );
  await pool.query(
    "INSERT INTO playlist_items (playlist_id, kind, html_url, duration, position) VALUES (?, 'html', ?, ?, 0)",
    [pl.insertId, indexUrl, itemDuration],
  );

  // assign (resets sync anchor so screens restart together)
  if (groupId) {
    await pool.query(
      "UPDATE device_groups SET playlist_id = ?, sync_anchor = ? WHERE id = ? AND user_id = ?",
      [pl.insertId, Date.now(), groupId, req.user.id],
    );
  } else if (deviceId) {
    await pool.query(
      "UPDATE devices SET playlist_id = ?, sync_anchor = ? WHERE id = ? AND user_id = ?",
      [pl.insertId, Date.now(), deviceId, req.user.id],
    );
  } else {
    return res.status(400).json({ error: "deviceId or groupId required" });
  }

  res.json({ ok: true, playlist_id: pl.insertId });
});

// PATCH /api/bundles/:id  { name }  -> rename a design
router.patch("/:id", requireUser, async (req, res) => {
  const { name } = req.body || {};
  if (!name || !name.trim())
    return res.status(400).json({ error: "name required" });
  const [r] = await pool.query(
    "UPDATE bundles SET name = ? WHERE id = ? AND user_id = ?",
    [name.trim(), req.params.id, req.user.id],
  );
  if (!r.affectedRows) return res.status(404).json({ error: "not found" });
  res.json({ ok: true });
});

// DELETE /api/bundles/:id  -> remove the design row + its folder on disk
router.delete("/:id", requireUser, async (req, res) => {
  const [rows] = await pool.query(
    "SELECT folder FROM bundles WHERE id = ? AND user_id = ?",
    [req.params.id, req.user.id],
  );
  if (!rows.length) return res.status(404).json({ error: "not found" });
  await pool.query("DELETE FROM bundles WHERE id = ? AND user_id = ?", [
    req.params.id,
    req.user.id,
  ]);
  try {
    fs.rmSync(path.join(BUNDLES_DIR, rows[0].folder), {
      recursive: true,
      force: true,
    });
  } catch (e) {}
  res.json({ ok: true });
});

// GET /api/bundles/:id/files -> { folder, base, files[] } so the dashboard
// Library can fetch + zip a stored design client-side for download.
router.get("/:id/files", requireUser, async (req, res) => {
  const [rows] = await pool.query(
    "SELECT folder FROM bundles WHERE id = ? AND user_id = ?",
    [req.params.id, req.user.id]
  );
  if (!rows.length) return res.status(404).json({ error: "not found" });
  const folder = rows[0].folder;
  const root = path.join(BUNDLES_DIR, folder);
  const out = [];
  (function walk(abs, rel) {
    let entries;
    try { entries = fs.readdirSync(abs, { withFileTypes: true }); } catch (e) { return; }
    for (const e of entries) {
      const childAbs = path.join(abs, e.name);
      const childRel = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(childAbs, childRel);
      else out.push(childRel);
    }
  })(root, "");
  res.json({
    folder,
    base: `${baseUrl(req)}/uploads/bundles/${folder}/`,
    files: out,
  });
});

module.exports = router;
