const express = require('express');
const pool = require('../db');
const { requireUser } = require('../auth');

const router = express.Router();

// POST /api/groups  { name }
router.post('/', requireUser, async (req, res) => {
  const { name } = req.body || {};
  if (!name) return res.status(400).json({ error: 'name required' });
  const [r] = await pool.query(
    'INSERT INTO device_groups (user_id, name) VALUES (?, ?)',
    [req.user.id, name]
  );
  res.json({ id: r.insertId, name });
});

// GET /api/groups
router.get('/', requireUser, async (req, res) => {
  const [rows] = await pool.query(
    'SELECT id, name, playlist_id, sync_anchor, fit_mode, created_at FROM device_groups WHERE user_id = ? ORDER BY id DESC',
    [req.user.id]
  );
  res.json(rows);
});

// PATCH /api/groups/:id  { name?, playlist_id?, fit? }
// Assigning a playlist (re)sets the sync anchor so all screens restart together.
// fit is the group-level fill mode; it wins over device fit for grouped screens.
router.patch('/:id', requireUser, async (req, res) => {
  const { name, playlist_id, fit } = req.body || {};
  const [g] = await pool.query(
    'SELECT * FROM device_groups WHERE id = ? AND user_id = ?',
    [req.params.id, req.user.id]
  );
  if (!g.length) return res.status(404).json({ error: 'not found' });

  const fields = [];
  const vals = [];
  if (name !== undefined) {
    fields.push('name = ?');
    vals.push(name);
  }
  if (playlist_id !== undefined) {
    // new content for the group → bump version for delivery confirmation
    fields.push('playlist_id = ?', 'sync_anchor = ?', 'refresh_at = ?');
    vals.push(playlist_id, Date.now(), Date.now());
  }
  if (fit !== undefined) {
    const f = ['contain', 'fill'].includes(fit) ? fit : 'cover';
    // bump refresh_at so every screen in the group re-applies the fill on next poll
    fields.push('fit_mode = ?', 'refresh_at = ?');
    vals.push(f, Date.now());
  }
  if (!fields.length) return res.json({ ok: true });
  vals.push(req.params.id, req.user.id);
  await pool.query(
    `UPDATE device_groups SET ${fields.join(', ')} WHERE id = ? AND user_id = ?`,
    vals
  );
  res.json({ ok: true });
});

// DELETE /api/groups/:id
router.delete('/:id', requireUser, async (req, res) => {
  const [r] = await pool.query(
    'DELETE FROM device_groups WHERE id = ? AND user_id = ?',
    [req.params.id, req.user.id]
  );
  if (!r.affectedRows) return res.status(404).json({ error: 'not found' });
  res.json({ ok: true });
});

// POST /api/groups/:id/resync  -> reset the shared anchor; screens restart the
// loop together on their next poll (no content reload). PosterBooking "sync".
router.post('/:id/resync', requireUser, async (req, res) => {
  const [r] = await pool.query(
    'UPDATE device_groups SET sync_anchor = ? WHERE id = ? AND user_id = ?',
    [Date.now(), req.params.id, req.user.id]
  );
  if (!r.affectedRows) return res.status(404).json({ error: 'not found' });
  res.json({ ok: true, sync_anchor: Date.now() });
});

// POST /api/groups/:id/update  -> bump a refresh marker AND the anchor, so every
// screen in the group reloads its content and re-syncs on the next poll.
router.post('/:id/update', requireUser, async (req, res) => {
  const now = Date.now();
  const [r] = await pool.query(
    'UPDATE device_groups SET sync_anchor = ?, refresh_at = ? WHERE id = ? AND user_id = ?',
    [now, now, req.params.id, req.user.id]
  );
  if (!r.affectedRows) return res.status(404).json({ error: 'not found' });
  res.json({ ok: true });
});

// POST /api/groups/resync-all   -> re-sync every group the user owns.
router.post('/resync-all', requireUser, async (req, res) => {
  await pool.query('UPDATE device_groups SET sync_anchor = ? WHERE user_id = ?', [Date.now(), req.user.id]);
  res.json({ ok: true });
});

// POST /api/groups/update-all   -> force content refresh + re-sync for ALL the
// user's groups AND solo devices.
router.post('/update-all', requireUser, async (req, res) => {
  const now = Date.now();
  await pool.query('UPDATE device_groups SET sync_anchor = ?, refresh_at = ? WHERE user_id = ?', [now, now, req.user.id]);
  await pool.query('UPDATE devices SET sync_anchor = ?, refresh_at = ? WHERE user_id = ?', [now, now, req.user.id]);
  res.json({ ok: true });
});

module.exports = router;