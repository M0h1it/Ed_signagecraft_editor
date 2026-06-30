const express = require('express');
const path = require('path');
const fs = require('fs');
const pool = require('../db');
const {
  requireUser,
  requireDevice,
  newDeviceToken,
  newPairingCode,
} = require('../auth');
const { getSyncAsset } = require('../util/syncAsset');

const router = express.Router();

function baseUrl(req) {
  return process.env.BASE_URL || `${req.protocol}://${req.get('host')}`;
}

const BUNDLES_DIR = path.join(__dirname, '..', '..', 'uploads', 'bundles');

// Given an html_url like ".../uploads/bundles/<folder>/index.html", return the
// folder name, or null if it isn't a bundle URL.
function bundleFolderFromUrl(htmlUrl) {
  const m = /\/uploads\/bundles\/([^/]+)\//.exec(htmlUrl || '');
  return m ? m[1] : null;
}

// List every file in a bundle folder as relative paths (e.g. "index.html",
// "assets/wall.mp4"), so the player can download the whole bundle for offline.
function listBundleFiles(folder) {
  const root = path.join(BUNDLES_DIR, folder);
  const out = [];
  function walk(abs, rel) {
    let entries;
    try { entries = fs.readdirSync(abs, { withFileTypes: true }); }
    catch (e) { return; }
    for (const e of entries) {
      const childAbs = path.join(abs, e.name);
      const childRel = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(childAbs, childRel);
      else out.push(childRel);
    }
  }
  walk(root, '');
  return out;
}

// ---------- DEVICE-FACING (no user login) ----------

// POST /api/devices/register   { name? }
// Called by the player on first launch. Returns a token it stores forever
// and a pairing code it shows on screen until an owner claims it.
router.post('/register', async (req, res) => {
  const { name } = req.body || {};
  const token = newDeviceToken();
  const code = newPairingCode();
  const [r] = await pool.query(
    'INSERT INTO devices (name, pairing_code, api_token, paired) VALUES (?, ?, ?, 0)',
    [name || 'New screen', code, token]
  );
  res.json({ device_id: r.insertId, api_token: token, pairing_code: code });
});

// GET /api/devices/me/playlist   (header: X-Device-Token)
// The main poll endpoint: returns what to play + how to stay in sync.
router.get('/me/playlist', requireDevice, async (req, res) => {
  const d = req.device;

  // Resolve effective playlist + sync anchor (group overrides solo).
  let playlistId = d.playlist_id;
  let anchor = d.sync_anchor;
  let refreshAt = d.refresh_at;
  let fitMode = d.fit_mode || 'cover';
  if (d.group_id) {
    const [g] = await pool.query('SELECT * FROM device_groups WHERE id = ?', [
      d.group_id,
    ]);
    if (g.length) {
      playlistId = g[0].playlist_id;
      anchor = g[0].sync_anchor;
      refreshAt = g[0].refresh_at;
      if (g[0].fit_mode) fitMode = g[0].fit_mode;   // group fit wins when grouped
    }
  }

  const tileObj = d.tile_cols
    ? { cols: d.tile_cols, rows: d.tile_rows, col: d.tile_col, row: d.tile_row }
    : null;

  if (!playlistId) {
    return res.json({ paired: !!d.paired, playlist: null, tile: tileObj, fit: fitMode });
  }

  const [pl] = await pool.query('SELECT * FROM playlists WHERE id = ?', [
    playlistId,
  ]);
  if (!pl.length) return res.json({ paired: !!d.paired, playlist: null, tile: tileObj, fit: fitMode });

  const [items] = await pool.query(
    `SELECT pi.kind, pi.position, pi.duration, pi.html_url, m.filename, m.type, m.duration AS media_duration
     FROM playlist_items pi
     LEFT JOIN media m ON m.id = pi.media_id
     WHERE pi.playlist_id = ?
     ORDER BY pi.position ASC, pi.id ASC`,
    [playlistId]
  );

  const base = baseUrl(req);

  // Phase 7: look up the design kind + wall grid for any html bundles in this
  // playlist, so the player knows whether to slice (full) and at what cols×rows.
  const htmlFolders = items
    .filter((i) => i.kind === 'html')
    .map((i) => bundleFolderFromUrl(i.html_url))
    .filter(Boolean);
  const bundleMeta = {}; // folder -> { screen_type, cols, rows }
  if (htmlFolders.length) {
    const [brows] = await pool.query(
      'SELECT folder, screen_type, `cols`, `rows` FROM bundles WHERE folder IN (?)',
      [htmlFolders]
    );
    for (const r of brows) {
      bundleMeta[r.folder] = {
        screen_type: r.screen_type || 'single',
        cols: r.cols || 1,
        rows: r.rows || 1,
      };
    }
  }

  // Issue 1: the sync asset is NO LONGER a loop item (it would replay every
  // loop). It's the operator's resync COVER — sent separately below and shown by
  // the player only when a screen drifts and needs to realign.
  const syncAsset = getSyncAsset(base);

  // Phase 6: separate content by type so playback is grouped and predictable —
  // videos first, then designs, then images. Order within a group is preserved.
  function typeRank(i) {
    if (i.kind === 'html') return 1;
    if (i.type === 'video') return 0;
    return 2; // image / other
  }
  items.forEach((i, idx) => { i._ord = idx; });
  items.sort((a, b) => (typeRank(a) - typeRank(b)) || (a._ord - b._ord));

  // Effective per-item dwell time. A 0 ("forever") item is fine only when it's
  // the SOLE item; in a multi-item playlist every item needs a finite time or
  // the loop can't advance. Videos fall back to their measured length, images
  // to 10s, with a final safety default.
  const DEFAULT_IMAGE = 10;
  const single = items.length <= 1;
  function effDuration(i) {
    if (single) return i.duration; // single item may be "forever" (0)
    if (i.duration && i.duration > 0) return i.duration;
    if (i.kind !== 'html' && i.type === 'video' && i.media_duration > 0) return i.media_duration;
    if (i.kind === 'html') return DEFAULT_IMAGE; // a design with no set time
    return DEFAULT_IMAGE; // image / unknown
  }
  items.forEach((i) => { i.eff = effDuration(i); });
  const loopSeconds = items.reduce((s, i) => s + (i.eff || 0), 0);

  res.json({
    paired: true,
    playlist: {
      id: pl[0].id,
      name: pl[0].name,
      updated_at: pl[0].updated_at, // device compares this to detect changes
      layout: pl[0].layout || null,
      items: items.map((i) => {
        if (i.kind === 'html') {
          const folder = bundleFolderFromUrl(i.html_url);
          // Tell the player the whole bundle's files + base so it can download
          // index.html + assets/* for offline playback (served locally on-device).
          const bundle = folder
            ? {
                folder,
                base: `${base}/uploads/bundles/${folder}/`,
                files: listBundleFiles(folder),
              }
            : null;
          const meta = (folder && bundleMeta[folder]) || { screen_type: 'single', cols: 1, rows: 1 };
          return {
            kind: 'html',
            url: i.html_url, // load this in a WebView
            bundle,          // { folder, base, files[] } when it's a stored bundle
            screen_type: meta.screen_type, // 'single' | 'full'
            cols: meta.cols,               // wall grid (1×1 for single)
            rows: meta.rows,
            duration: i.eff,
            position: i.position,
          };
        }
        return {
          kind: 'media',
          url: i.url || `${base}/uploads/${i.filename}`,
          type: i.type,
          duration: i.eff,
          position: i.position,
          sync: i.sync || false,
        };
      })
    },
    refresh_at: refreshAt || null,
    sync: {
      anchor_ms: anchor || null,        // shared loop-start time
      server_time_ms: Date.now(),       // device corrects its clock against this
      loop_duration_ms: loopSeconds * 1000,
    },
    // Video-wall tile for this screen (null = show full content).
    tile: tileObj,
    // How the player should fit media to the screen ('cover' | 'contain').
    fit: fitMode,
    // Issue 1: the resync cover (operator's uploads/sync asset). Shown by the
    // player only when a screen drifts and needs to realign — NOT a loop item.
    sync_cover: syncAsset
      ? { url: syncAsset.url, type: syncAsset.type, seconds: syncAsset.duration || 6 }
      : null,
  });
});

// POST /api/devices/me/heartbeat   (header: X-Device-Token)
router.post('/me/heartbeat', requireDevice, async (req, res) => {
  // The player reports the content version (refresh_at) it has finished
  // downloading + applying. We only move applied_refresh_at forward, never back.
  const applied = parseInt((req.body || {}).applied_refresh_at, 10);
  if (Number.isFinite(applied) && applied > 0) {
    await pool.query(
      'UPDATE devices SET last_seen = NOW(), applied_refresh_at = GREATEST(COALESCE(applied_refresh_at,0), ?) WHERE id = ?',
      [applied, req.device.id]
    );
  } else {
    await pool.query('UPDATE devices SET last_seen = NOW() WHERE id = ?', [req.device.id]);
  }
  res.json({ ok: true });
});

// ---------- DASHBOARD-FACING (user login) ----------

// POST /api/devices/pair   { pairing_code }
router.post('/pair', requireUser, async (req, res) => {
  const { pairing_code } = req.body || {};
  if (!pairing_code)
    return res.status(400).json({ error: 'pairing_code required' });
  const [rows] = await pool.query(
    'SELECT * FROM devices WHERE pairing_code = ? AND paired = 0',
    [pairing_code]
  );
  if (!rows.length)
    return res.status(404).json({ error: 'no unpaired device with that code' });
  await pool.query(
    'UPDATE devices SET user_id = ?, paired = 1, pairing_code = NULL WHERE id = ?',
    [req.user.id, rows[0].id]
  );
  res.json({ ok: true, device_id: rows[0].id });
});

// GET /api/devices
router.get('/', requireUser, async (req, res) => {
  const [rows] = await pool.query(
    `SELECT d.id, d.name, d.paired, d.playlist_id, d.group_id, d.last_seen,
            d.tile_cols, d.tile_rows, d.tile_col, d.tile_row, d.fit_mode,
            d.applied_refresh_at,
            COALESCE(g.refresh_at, d.refresh_at, 0) AS target_refresh_at,
            (d.last_seen IS NOT NULL AND d.last_seen > (NOW() - INTERVAL 60 SECOND)) AS online,
            (COALESCE(d.applied_refresh_at,0) >= COALESCE(g.refresh_at, d.refresh_at, 0)
              OR (d.last_seen IS NOT NULL AND UNIX_TIMESTAMP(d.last_seen)*1000 >= COALESCE(g.refresh_at, d.refresh_at, 0))) AS content_synced
     FROM devices d
     LEFT JOIN device_groups g ON g.id = d.group_id
     WHERE d.user_id = ? ORDER BY d.id DESC`,
    [req.user.id]
  );
  res.json(rows);
});

// PATCH /api/devices/:id   { name?, playlist_id?, group_id?, tile?, fit? }
// Assigning a solo playlist resets the device's own sync anchor.
router.patch('/:id', requireUser, async (req, res) => {
  const { name, playlist_id, group_id, tile, fit } = req.body || {};
  const [d] = await pool.query(
    'SELECT * FROM devices WHERE id = ? AND user_id = ?',
    [req.params.id, req.user.id]
  );
  if (!d.length) return res.status(404).json({ error: 'not found' });

  const fields = [];
  const vals = [];
  let bumpRefresh = false;   // tile/fit are visual; force the player to re-apply
  if (name !== undefined) {
    fields.push('name = ?');
    vals.push(name);
  }
  if (group_id !== undefined) {
    fields.push('group_id = ?');
    vals.push(group_id);
  }
  if (playlist_id !== undefined) {
    // new content for this screen → bump version so the player re-downloads and
    // we can confirm delivery.
    fields.push('playlist_id = ?', 'sync_anchor = ?', 'refresh_at = ?');
    vals.push(playlist_id, Date.now(), Date.now());
  }
  if (tile !== undefined) {
    if (tile === null) {
      fields.push('tile_cols = NULL', 'tile_rows = NULL', 'tile_col = NULL', 'tile_row = NULL');
    } else {
      fields.push('tile_cols = ?', 'tile_rows = ?', 'tile_col = ?', 'tile_row = ?');
      vals.push(tile.cols, tile.rows, tile.col, tile.row);
    }
    bumpRefresh = true;
  }
  if (fit !== undefined) {
    const f = ['contain', 'fill'].includes(fit) ? fit : 'cover';
    fields.push('fit_mode = ?');
    vals.push(f);
    bumpRefresh = true;
  }
  // refresh_at is part of the player's change signature; bumping it guarantees
  // the screen re-applies a tile removal or a fit change on its next poll
  // (without it, removing a tile or flipping fit might not trigger a reload).
  if (bumpRefresh) {
    fields.push('refresh_at = ?');
    vals.push(Date.now());
  }
  if (!fields.length) return res.json({ ok: true });
  vals.push(req.params.id, req.user.id);
  await pool.query(`UPDATE devices SET ${fields.join(', ')} WHERE id = ? AND user_id = ?`, vals);
  res.json({ ok: true });
});

// POST /api/devices/:id/update  -> bump content version so this ONE screen
// re-downloads + re-applies on next poll (solo-screen "Update", not "all").
router.post('/:id/update', requireUser, async (req, res) => {
  const now = Date.now();
  const [r] = await pool.query(
    'UPDATE devices SET refresh_at = ?, sync_anchor = ? WHERE id = ? AND user_id = ?',
    [now, now, req.params.id, req.user.id]
  );
  if (!r.affectedRows) return res.status(404).json({ error: 'not found' });
  res.json({ ok: true });
});

// POST /api/devices/:id/resync  -> realign this ONE screen's loop (no reload).
router.post('/:id/resync', requireUser, async (req, res) => {
  const [r] = await pool.query(
    'UPDATE devices SET sync_anchor = ? WHERE id = ? AND user_id = ?',
    [Date.now(), req.params.id, req.user.id]
  );
  if (!r.affectedRows) return res.status(404).json({ error: 'not found' });
  res.json({ ok: true });
});

// DELETE /api/devices/:id  -> unpair/remove a screen
router.delete('/:id', requireUser, async (req, res) => {
  const [r] = await pool.query(
    'DELETE FROM devices WHERE id = ? AND user_id = ?',
    [req.params.id, req.user.id]
  );
  if (!r.affectedRows) return res.status(404).json({ error: 'not found' });
  res.json({ ok: true });
});

module.exports = router;