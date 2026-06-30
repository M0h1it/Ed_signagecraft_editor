const express = require("express");
const pool = require("../db");
const { requireUser } = require("../auth");

const router = express.Router();

// When a playlist's items change, bump the content version (refresh_at) on every
// device and group that plays it, so players re-download and the dashboard can
// confirm delivery.
async function bumpContentVersion(playlistId) {
  const now = Date.now();
  await pool.query('UPDATE devices SET refresh_at = ? WHERE playlist_id = ?', [now, playlistId]);
  await pool.query('UPDATE device_groups SET refresh_at = ? WHERE playlist_id = ?', [now, playlistId]);
}


// POST /api/playlists  { name, layout? }
router.post("/", requireUser, async (req, res) => {
  const { name, layout, screen_type } = req.body || {};
  if (!name) return res.status(400).json({ error: "name required" });
  const st = screen_type === "video_wall" ? "video_wall" : "single";
  const [r] = await pool.query(
    "INSERT INTO playlists (user_id, name, screen_type, layout) VALUES (?, ?, ?, ?)",
    [req.user.id, name, st, layout ? JSON.stringify(layout) : null],
  );
  res.json({ id: r.insertId, name, screen_type: st });
});

// GET /api/playlists
router.get("/", requireUser, async (req, res) => {
  const [rows] = await pool.query(
    "SELECT id, name, screen_type, updated_at, created_at FROM playlists WHERE user_id = ? ORDER BY id DESC",
    [req.user.id],
  );
  res.json(rows);
});

// GET /api/playlists/:id   (includes ordered items)
router.get("/:id", requireUser, async (req, res) => {
  const [pl] = await pool.query(
    "SELECT * FROM playlists WHERE id = ? AND user_id = ?",
    [req.params.id, req.user.id],
  );
  if (!pl.length) return res.status(404).json({ error: "not found" });
  const [items] = await pool.query(
    `SELECT pi.id, pi.kind, pi.media_id, pi.html_url, pi.position, pi.duration,
            m.filename, m.original, m.type
     FROM playlist_items pi
     LEFT JOIN media m ON m.id = pi.media_id
     WHERE pi.playlist_id = ?
     ORDER BY pi.position ASC, pi.id ASC`,
    [req.params.id],
  );
  // Attach a friendly design name for html items (from the bundle whose
  // index_url matches), so the UI shows "Design" names not raw URLs.
  for (const it of items) {
    if (it.kind === "html" && it.html_url) {
      const m = it.html_url.match(/bundles\/([^/]+)\//);
      if (m) {
        const [b] = await pool.query(
          "SELECT name FROM bundles WHERE folder = ? AND user_id = ?",
          [m[1], req.user.id],
        );
        if (b.length) it.name = b[0].name;
      }
    }
  }
  // Issue 1: the sync asset is no longer a playlist item (it was replaying every
  // loop). It is the resync cover, shown by the player only on drift. So the
  // editor lists only real content now.

  // Phase 6: group by type for a clean, predictable editor order — videos, then
  // designs, then images (stable within each group).
  function typeRank(i) {
    if (i.kind === "html") return 1;
    if (i.type === "video") return 0;
    return 2;
  }
  items.forEach((i, idx) => {
    i._ord = idx;
  });
  items.sort((a, b) => typeRank(a) - typeRank(b) || a._ord - b._ord);
  items.forEach((i) => {
    delete i._ord;
  });

  res.json({ ...pl[0], items });
});

// POST /api/playlists/:id/items
//   media item: { media_id, duration?, position? }
//   html bundle item: { kind:'html', html_url, duration?, position? }
router.post("/:id/items", requireUser, async (req, res) => {
  const { media_id, html_url, duration, position } = req.body || {};
  const kind = req.body.kind === "html" ? "html" : "media";
  if (kind === "media" && !media_id)
    return res.status(400).json({ error: "media_id required" });
  if (kind === "html" && !html_url)
    return res.status(400).json({ error: "html_url required" });
  // ownership check
  const [pl] = await pool.query(
    "SELECT id FROM playlists WHERE id = ? AND user_id = ?",
    [req.params.id, req.user.id],
  );
  if (!pl.length) return res.status(404).json({ error: "playlist not found" });
  const [r] = await pool.query(
    "INSERT INTO playlist_items (playlist_id, kind, media_id, html_url, duration, position) VALUES (?, ?, ?, ?, ?, ?)",
    [
      req.params.id,
      kind,
      kind === "media" ? media_id : null,
      kind === "html" ? html_url : null,
      duration ?? 10,
      position ?? 0,
    ],
  );
  // touch playlist so devices notice the change on next poll
  await pool.query("UPDATE playlists SET updated_at = NOW() WHERE id = ?", [
    req.params.id,
  ]);
  await bumpContentVersion(req.params.id);
  res.json({ id: r.insertId });
});

// DELETE /api/playlists/:id/items/:itemId
router.delete("/:id/items/:itemId", requireUser, async (req, res) => {
  const [pl] = await pool.query(
    "SELECT id FROM playlists WHERE id = ? AND user_id = ?",
    [req.params.id, req.user.id],
  );
  if (!pl.length) return res.status(404).json({ error: "playlist not found" });
  await pool.query(
    "DELETE FROM playlist_items WHERE id = ? AND playlist_id = ?",
    [req.params.itemId, req.params.id],
  );
  await pool.query("UPDATE playlists SET updated_at = NOW() WHERE id = ?", [
    req.params.id,
  ]);
  await bumpContentVersion(req.params.id);
  res.json({ ok: true });
});

// PATCH /api/playlists/:id  { name }  -> rename
router.patch("/:id", requireUser, async (req, res) => {
  const { name } = req.body || {};
  if (!name || !name.trim())
    return res.status(400).json({ error: "name required" });
  const [r] = await pool.query(
    "UPDATE playlists SET name = ? WHERE id = ? AND user_id = ?",
    [name.trim(), req.params.id, req.user.id],
  );
  if (!r.affectedRows) return res.status(404).json({ error: "not found" });
  res.json({ ok: true });
});

// DELETE /api/playlists/:id  -> delete playlist (items cascade)
router.delete("/:id", requireUser, async (req, res) => {
  const [r] = await pool.query(
    "DELETE FROM playlists WHERE id = ? AND user_id = ?",
    [req.params.id, req.user.id],
  );
  if (!r.affectedRows) return res.status(404).json({ error: "not found" });
  res.json({ ok: true });
});

module.exports = router;
