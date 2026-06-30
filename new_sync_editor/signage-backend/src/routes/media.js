const express = require("express");
const multer = require("multer");
const path = require("path");
const crypto = require("crypto");
const fs = require("fs");
const pool = require("../db");
const { requireUser } = require("../auth");
const { makeCompatible, probeDuration } = require("../util/transcode");
const { getSyncAsset } = require("../util/syncAsset");

const router = express.Router();

function baseUrl(req) {
  return process.env.BASE_URL || `${req.protocol}://${req.get("host")}`;
}

// GET /api/media/sync-asset -> { url, type } | null
// The single operator sync image/video in uploads/sync, used by the editor as the
// reference preview that flows into split panels.
router.get("/sync-asset", requireUser, (req, res) => {
  const a = getSyncAsset(baseUrl(req));
  res.json(a ? { url: a.url, type: a.type } : null);
});
const UPLOAD_DIR = path.join(__dirname, "..", "..", "uploads");

const storage = multer.diskStorage({
  destination: UPLOAD_DIR,
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, crypto.randomBytes(12).toString("hex") + ext);
  },
});
const upload = multer({ storage, limits: { fileSize: 500 * 1024 * 1024 } });

function mediaType(mime) {
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("image/")) return "image";
  return null;
}

// POST /api/media  (multipart "file"; optional "duration" measured in browser)
router.post("/", requireUser, upload.single("file"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "no file" });
  const type = mediaType(req.file.mimetype);
  if (!type) return res.status(400).json({ error: "only image or video" });

  let filename = req.file.filename;
  let duration = 0;

  if (type === "video") {
    // Normalize to a format cheap Android boxes can decode (baseline H.264,
    // 8-bit, <=1080p). If ffmpeg is missing, keeps the original file.
    try {
      const r = makeCompatible(UPLOAD_DIR, filename);
      filename = r.filename;
    } catch (e) {
      /* keep original */
    }

    // Duration: prefer the (possibly transcoded) file; else the browser value.
    duration = probeDuration(path.join(UPLOAD_DIR, filename));
    if (!duration) {
      const sent = parseFloat(req.body && req.body.duration);
      if (!isNaN(sent) && sent > 0) duration = Math.round(sent);
    }
  }

  const [result] = await pool.query(
    "INSERT INTO media (user_id, filename, original, type, duration) VALUES (?, ?, ?, ?, ?)",
    [req.user.id, filename, req.file.originalname, type, duration],
  );
  res.json({
    id: result.insertId,
    filename,
    original: req.file.originalname,
    type,
    duration,
  });
});

// GET /api/media
router.get("/", requireUser, async (req, res) => {
  const [rows] = await pool.query(
    "SELECT id, filename, original, type, duration, created_at FROM media WHERE user_id = ? ORDER BY id DESC",
    [req.user.id],
  );
  res.json(rows);
});

// DELETE /api/media/:id  (blocked if used by a playlist)
router.delete("/:id", requireUser, async (req, res) => {
  const [rows] = await pool.query(
    "SELECT filename FROM media WHERE id = ? AND user_id = ?",
    [req.params.id, req.user.id],
  );
  if (!rows.length) return res.status(404).json({ error: "not found" });
  const [used] = await pool.query(
    "SELECT COUNT(*) AS n FROM playlist_items WHERE media_id = ?",
    [req.params.id],
  );
  if (used[0].n > 0)
    return res
      .status(409)
      .json({ error: "in use by a playlist — remove it there first" });
  await pool.query("DELETE FROM media WHERE id = ? AND user_id = ?", [
    req.params.id,
    req.user.id,
  ]);
  try {
    fs.unlinkSync(path.join(UPLOAD_DIR, rows[0].filename));
  } catch (e) {}
  res.json({ ok: true });
});

module.exports = router;
