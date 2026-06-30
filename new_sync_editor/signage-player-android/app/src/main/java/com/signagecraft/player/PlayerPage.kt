package com.signagecraft.player

import org.json.JSONArray
import org.json.JSONObject

/**
 * Rotation page for the WebView. Download-then-play model: MainActivity ensures
 * every item is on disk before this page is shown, so playback is fully local.
 *
 * v26 — METHOD 1 SYNC (shared clock / anchor). When the server sends a sync
 * block (anchor_ms, loop_duration_ms, server_time_ms), a 1s tick drives which
 * item shows from pos = (serverNow − anchor) mod loop, so every screen in a
 * group stays locked together. With no sync block, playback is purely
 * sequential (videos advance on 'ended', images/designs on a timer). A LARGE
 * on-screen SYNC overlay shows item / loop position / clock skew and flashes
 * on each jump/correction.
 *
 * Single persistent <video>/<img>/<iframe> (one hardware decoder for the whole
 * session) + opacity cross-fades for gap-free swaps.
 *
 * This page also hosts a DOWNLOAD-PROGRESS overlay that MainActivity drives via
 * window.__dl(...) — "Downloading content…", per-item progress, and a final
 * "All content downloaded" before it fades away.
 */
object PlayerPage {

    fun build(items: JSONArray, sync: JSONObject?, tile: JSONObject?, fit: String?, cover: JSONObject?): String {
        val fitMode = if (fit == "contain") "contain" else "cover"
        return TEMPLATE
            .replace("/*__ITEMS__*/", items.toString())
            .replace("/*__SYNC__*/", (sync ?: JSONObject()).toString())
            .replace("/*__TILE__*/", (tile ?: JSONObject()).toString())
            .replace("/*__FIT__*/", "\"$fitMode\"")
            .replace("/*__COVER__*/", (cover ?: JSONObject()).toString())
    }

    private val TEMPLATE = """
<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, user-scalable=no" />
<style>
  html, body { margin:0; padding:0; width:100%; height:100%; background:#000; overflow:hidden; }
  #stage { position:absolute; top:0; left:0; right:0; bottom:0; width:100%; height:100%; background:#000; }
  #v, #im, #fr {
    position:absolute; top:0; left:0; right:0; bottom:0;
    width:100%; height:100%; border:0;
    background:#000;
    opacity:0;
    transition:opacity 320ms ease-in-out;
    will-change:opacity;
  }
  #v.show, #im.show, #fr.show { opacity:1; }
  body.fit-cover #v, body.fit-cover #im { object-fit:cover; object-position:center center; }
  body.fit-contain #v, body.fit-contain #im { object-fit:contain; }
  body.wall #v, body.wall #im { object-fit:cover; object-position:center center; }
  /* Issue 2: the wall tile transform on #stage must NOT slice the design iframe.
     A SINGLE-screen design must show whole on every screen (not divided), and a
     FULL (wall) design slices itself via its ?col/row/cols/rows params — not via
     the stage. So pin #fr to exactly one screen, escaping the enlarged/shifted
     stage. (Plain video/image still fill the wall stage and slice as before.) */
  body.wall #fr { position:fixed; left:0; top:0; right:auto; bottom:auto; width:100vw; height:100vh; }
  /* Issue 1: full-screen resync cover, shown only when this screen has drifted
     and needs to jump — masks the correction and gives the group time to realign. */
  #syncCover {
    position:fixed; inset:0; z-index:40; background:#000;
    background-size:cover; background-position:center center; background-repeat:no-repeat;
    opacity:0; pointer-events:none; transition:opacity 200ms ease-in-out;
  }
  #syncCover.show { opacity:1; }

  #status {
    position:absolute; left:8px; bottom:8px; z-index:20;
    font-family:monospace; font-size:11px; line-height:1.4;
    color:#cfe; background:rgba(0,0,0,0.45); padding:4px 8px; border-radius:6px;
    max-width:80vw; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;
    pointer-events:none;
  }
  #status.err { color:#ff6b6b; background:rgba(40,0,0,0.6); }
  #ver {
    position:absolute; right:8px; top:8px; z-index:30;
    font-family:monospace; font-size:11px;
    color:#e8ff47; background:rgba(0,0,0,0.5); padding:3px 7px; border-radius:6px;
    pointer-events:none;
  }

  /* ── Download-progress popup ─────────────────────────────────────────────
     Centered card over a dimmed backdrop. Shown while content downloads,
     hidden (with a short fade) once everything is on disk. */
  #dl {
    position:absolute; inset:0; z-index:50;
    display:flex; align-items:center; justify-content:center;
    background:rgba(0,0,0,0.72);
    opacity:0; visibility:hidden;
    transition:opacity 300ms ease-in-out;
    font-family:-apple-system,Segoe UI,Roboto,sans-serif;
  }
  #dl.show { opacity:1; visibility:visible; }
  #dlCard {
    min-width:280px; max-width:80vw;
    background:#15171c; border:1px solid #2a2e37; border-radius:14px;
    padding:26px 30px; text-align:center; color:#eef;
    box-shadow:0 10px 40px rgba(0,0,0,0.5);
  }
  #dlTitle { font-size:18px; font-weight:700; margin:0 0 6px; }
  #dlSub   { font-size:13px; color:#9aa3b2; margin:0 0 18px; }
  #dlBarWrap { height:10px; border-radius:6px; background:#262b34; overflow:hidden; }
  #dlBar { height:100%; width:0%; border-radius:6px; background:#4da3ff;
           transition:width 250ms ease-out; }
  #dlCount { font-size:13px; color:#cdd5e2; margin-top:12px; font-variant-numeric:tabular-nums; }
  #dl.done #dlBar { background:#43d17a; }
  #dl.done #dlTitle { color:#43d17a; }
  #dlSpin {
    width:18px; height:18px; border-radius:50%;
    border:2px solid #3a4150; border-top-color:#4da3ff;
    display:inline-block; vertical-align:middle; margin-right:8px;
    animation:dlspin 0.8s linear infinite;
  }
  #dl.done #dlSpin { display:none; }
  @keyframes dlspin { to { transform:rotate(360deg); } }

  /* ── Persistent corner download chip ─────────────────────────────────────
     Always-visible small pill (bottom-right) showing download/working state.
     Separate from the big #dl popup; this never blocks the screen. */
  #dlChip {
    position:absolute; right:8px; bottom:8px; z-index:40;
    display:flex; align-items:center; gap:7px;
    font-family:-apple-system,Segoe UI,Roboto,sans-serif; font-size:12px;
    color:#dfe7f2; background:rgba(0,0,0,0.55); border:1px solid #2a2e37;
    padding:5px 10px; border-radius:20px; pointer-events:none;
    max-width:60vw; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;
  }
  #dlChipDot {
    width:9px; height:9px; border-radius:50%; background:#4da3ff; flex:0 0 auto;
  }
  #dlChip.working #dlChipDot { animation:chippulse 1s ease-in-out infinite; }
  #dlChip.done #dlChipDot { background:#43d17a; animation:none; }
  #dlChip.idle #dlChipDot { background:#5a6477; animation:none; }
  @keyframes chippulse { 0%,100%{opacity:1;} 50%{opacity:0.25;} }

  /* ── Video timeline (bottom edge) — how much of the clip has played ───── */
  #tl {
    position:absolute; left:0; right:0; bottom:0; z-index:35;
    height:4px; background:rgba(255,255,255,0.12);
    opacity:0; transition:opacity 250ms ease-in-out;
  }
  #tl.show { opacity:1; }
  #tlBar { height:100%; width:0%; background:#4da3ff; }

  /* ── Large error popup ───────────────────────────────────────────────────
     Big centered card for playback/codec errors (replaces the tiny corner
     text for errors so problems are clearly visible on the wall). */
  #err {
    position:absolute; inset:0; z-index:60;
    display:flex; align-items:center; justify-content:center;
    background:rgba(20,0,0,0.78);
    opacity:0; visibility:hidden; transition:opacity 250ms ease-in-out;
    font-family:-apple-system,Segoe UI,Roboto,sans-serif;
  }
  #err.show { opacity:1; visibility:visible; }
  #errCard {
    min-width:300px; max-width:82vw;
    background:#1c1416; border:1px solid #5a2a2e; border-radius:14px;
    padding:26px 30px; text-align:center; color:#ffe9e9;
    box-shadow:0 10px 40px rgba(0,0,0,0.55);
  }
  #errIcon { font-size:34px; line-height:1; margin-bottom:10px; }
  #errTitle { font-size:19px; font-weight:700; margin:0 0 8px; color:#ff8080; }
  #errMsg { font-size:14px; color:#e9c7c7; word-break:break-word; }

  /* ── LARGE SYNC DIAGNOSTICS overlay ──────────────────────────────────────
     Big, always-visible panel (top-center) so you can SEE sync happening:
     which item, position in the loop, clock skew, and a flash when the screen
     JUMPS/CORRECTS to a different item. Only shown when sync is active. */
  #sync {
    position:absolute; top:0; left:0; right:0; z-index:45;
    display:none; flex-direction:column; gap:6px;
    padding:14px 18px;
    background:linear-gradient(180deg, rgba(0,0,0,0.82), rgba(0,0,0,0.0));
    font-family:-apple-system,Segoe UI,Roboto,sans-serif; color:#eaf2ff;
    pointer-events:none;
  }
  #sync.on { display:flex; }
  #syncTop { display:flex; align-items:center; gap:10px; }
  #syncDot { width:14px; height:14px; border-radius:50%; background:#43d17a; flex:0 0 auto;
             box-shadow:0 0 0 0 rgba(67,209,122,0.6); }
  #syncTitle { font-size:20px; font-weight:800; letter-spacing:0.3px; }
  #syncGrid { display:grid; grid-template-columns:repeat(3, 1fr); gap:8px; margin-top:4px; }
  .syncCell { background:rgba(255,255,255,0.08); border-radius:10px; padding:8px 10px; }
  .syncCell .k { font-size:11px; color:#9db4d6; text-transform:uppercase; letter-spacing:0.5px; }
  .syncCell .val { font-size:22px; font-weight:800; font-variant-numeric:tabular-nums; }
  /* progress bar showing position within the WHOLE loop */
  #syncLoopWrap { height:8px; border-radius:5px; background:rgba(255,255,255,0.12); overflow:hidden; margin-top:6px; }
  #syncLoopBar { height:100%; width:0%; background:#4da3ff; }
  /* big flash + label when a JUMP / CORRECTION happens */
  #sync.jump #syncDot { background:#ffd23f; box-shadow:0 0 0 10px rgba(255,210,63,0.0); animation:syncpulse 0.6s ease-out; }
  #syncEvent { font-size:14px; font-weight:700; color:#ffd23f; min-height:18px; }
  @keyframes syncpulse { 0%{box-shadow:0 0 0 0 rgba(255,210,63,0.55);} 100%{box-shadow:0 0 0 22px rgba(255,210,63,0.0);} }
</style>
</head>
<body>
<div id="stage">
  <video id="v" muted playsinline webkit-playsinline preload="metadata"></video>
  <img id="im" alt="" />
  <iframe id="fr"></iframe>
</div>

<!-- Issue 1: resync cover (shown only while this screen re-aligns) -->
<div id="syncCover"></div>

<!-- LARGE sync diagnostics (top) -->
<div id="sync">
  <div id="syncTop"><span id="syncDot"></span><span id="syncTitle">SYNC</span></div>
  <div id="syncGrid">
    <div class="syncCell"><div class="k">Item</div><div class="val" id="syncItem">–</div></div>
    <div class="syncCell"><div class="k">Loop pos</div><div class="val" id="syncPos">–</div></div>
    <div class="syncCell"><div class="k">Clock skew</div><div class="val" id="syncSkew">–</div></div>
  </div>
  <div id="syncLoopWrap"><div id="syncLoopBar"></div></div>
  <div id="syncEvent"></div>
</div>

<!-- Video timeline: fills as the current clip plays -->
<div id="tl"><div id="tlBar"></div></div>

<!-- Download-progress popup (big, first download / playlist change) -->
<div id="dl">
  <div id="dlCard">
    <div id="dlTitle"><span id="dlSpin"></span><span id="dlTitleText">Downloading content…</span></div>
    <div id="dlSub">Getting this screen ready to play offline</div>
    <div id="dlBarWrap"><div id="dlBar"></div></div>
    <div id="dlCount">0 / 0 downloaded</div>
  </div>
</div>

<!-- Persistent corner chip: always shows the download/working state -->
<div id="dlChip" class="idle"><span id="dlChipDot"></span><span id="dlChipText">Ready</span></div>

<!-- Large error popup -->
<div id="err">
  <div id="errCard">
    <div id="errIcon">⚠️</div>
    <div id="errTitle">Playback error</div>
    <div id="errMsg">—</div>
  </div>
</div>

<div id="status">starting…</div>
<div id="ver">v33-clocksync</div>
<script>
(function () {
  var ITEMS = /*__ITEMS__*/;
  var SYNC  = /*__SYNC__*/;
  var TILE  = /*__TILE__*/;
  var FIT   = /*__FIT__*/;
  var COVER = /*__COVER__*/;   // Issue 1: { url, type, seconds } | {} resync cover

  try { console.log('SIGNAGE_BUILD=phase33-clocksync items=' + ITEMS.length); } catch(e){}

  document.body.classList.add(FIT === 'contain' ? 'fit-contain' : 'fit-cover');

  var stage = document.getElementById('stage');
  var statusEl = document.getElementById('status');
  var vEl  = document.getElementById('v');
  var imEl = document.getElementById('im');
  var frEl = document.getElementById('fr');

  // ── Issue 4: DO NOT seek the design's internal <video> for sync. ──────────
  // Hard currentTime= seeks froze the decoder on weaker screens (one tile played,
  // the other stuck). We no longer push the position into the bundle. The design's
  // video plays/loops freely; alignment comes from every tile loading & revealing
  // on the same shared-clock boundary (and reloading together each appearance).
  function postHtmlSync(t) { /* intentionally disabled — Issue 4 */ }

  // Persistent corner chip (always visible).
  var chipEl = document.getElementById('dlChip');
  var chipDot = document.getElementById('dlChipDot');
  var chipText = document.getElementById('dlChipText');
  function setChip(mode, text) {
    chipEl.className = mode;        // 'working' | 'done' | 'idle'
    chipText.textContent = text;
  }
  // While a download is running, __dl owns the chip text. Otherwise the chip
  // reflects what's currently playing (local vs streamed) so it's never stuck.
  var downloading = false;
  function reflectChip(url) {
    if (downloading) return;
    var isLocal = (typeof url === 'string') && url.indexOf('appassets.androidplatform.net') >= 0;
    if (isLocal) setChip('done', 'Playing offline');
    else setChip('working', 'Streaming online');
  }

  // Video timeline.
  var tlEl = document.getElementById('tl');
  var tlBar = document.getElementById('tlBar');
  function showTimeline(on) { if (on) tlEl.classList.add('show'); else tlEl.classList.remove('show'); }
  function setTimeline(frac) {
    var p = Math.max(0, Math.min(1, frac || 0));
    tlBar.style.width = (p * 100) + '%';
  }

  // Large error popup.
  var errEl = document.getElementById('err');
  var errMsgEl = document.getElementById('errMsg');
  var errTitleEl = document.getElementById('errTitle');
  var errHideTimer = null;
  function showError(title, msg) {
    if (errHideTimer) { clearTimeout(errHideTimer); errHideTimer = null; }
    errTitleEl.textContent = title || 'Playback error';
    errMsgEl.textContent = msg || '';
    errEl.classList.add('show');
  }
  function hideError() {
    errEl.classList.remove('show');
    if (errHideTimer) { clearTimeout(errHideTimer); errHideTimer = null; }
  }

  // ── Download popup elements + control function ────────────────────────────
  var dlEl = document.getElementById('dl');
  var dlBar = document.getElementById('dlBar');
  var dlCount = document.getElementById('dlCount');
  var dlTitleText = document.getElementById('dlTitleText');
  var dlSub = document.getElementById('dlSub');
  var dlHideTimer = null;

  // state: 'start' | 'progress' | 'done' | 'hide'
  // MainActivity calls window.__dl(state, done, total). Drives BOTH the big
  // popup AND the always-on corner chip.
  window.__dl = function (state, done, total) {
    try {
      if (dlHideTimer) { clearTimeout(dlHideTimer); dlHideTimer = null; }
      done = done || 0; total = total || 0;

      if (state === 'hide') {
        downloading = false;
        dlEl.classList.remove('show');
        reflectChip(ITEMS[current] ? ITEMS[current].url : null);
        return;
      }

      dlEl.classList.add('show');

      if (state === 'done' || (total > 0 && done >= total)) {
        downloading = false;
        dlEl.classList.add('done');
        dlBar.style.width = '100%';
        dlTitleText.textContent = 'All content downloaded';
        dlSub.textContent = 'Ready to play';
        dlCount.textContent = total + ' / ' + total + ' downloaded';
        setChip('done', 'All content downloaded');
        dlHideTimer = setTimeout(function () {
          dlEl.classList.remove('show');
          reflectChip(ITEMS[current] ? ITEMS[current].url : null);
        }, 1200);
        return;
      }

      // 'start' or 'progress'
      downloading = true;
      dlEl.classList.remove('done');
      var pct = total > 0 ? Math.round((done / total) * 100) : 0;
      dlBar.style.width = pct + '%';
      dlTitleText.textContent = 'Downloading content…';
      dlSub.textContent = 'Getting this screen ready to play offline';
      dlCount.textContent = done + ' / ' + total + ' downloaded (' + pct + '%)';
      setChip('working', 'Downloading ' + done + '/' + total + ' (' + pct + '%)');
    } catch (e) {
      try { console.log('dl error ' + e); } catch(_){}
    }
  };

  // v22: one helper that BOTH applies and REMOVES the video-wall tile.
  function applyTile(t) {
    if (t && t.cols && t.rows) {
      document.body.classList.add('wall');
      stage.style.width  = (t.cols * 100) + 'vw';
      stage.style.height = (t.rows * 100) + 'vh';
      stage.style.left   = '-' + ((t.col || 0) * 100) + 'vw';
      stage.style.top    = '-' + ((t.row || 0) * 100) + 'vh';
    } else {
      document.body.classList.remove('wall');
      stage.style.width  = '100%';
      stage.style.height = '100%';
      stage.style.left   = '0';
      stage.style.top    = '0';
    }
  }
  applyTile(TILE);

  // ── Resync cover: shown while this screen is OUT of sync, held until it is
  // back in sync (at least its seconds, and only dropped once realigned). ──────
  var coverEl = document.getElementById('syncCover');
  var coverShowing = false, coverShownAt = 0;
  function coverReady() { return !!(COVER && COVER.url); }
  function coverSeconds() { var s = Number(COVER && COVER.seconds) || 6; return s < 2 ? 2 : s; }
  if (coverReady()) coverEl.style.backgroundImage = "url('" + COVER.url + "')";
  function showCover() {
    if (!coverReady() || coverShowing) return;
    coverShowing = true; coverShownAt = Date.now();
    coverEl.classList.add('show');
  }
  function hideCover() {
    if (!coverShowing) return;
    coverShowing = false;
    coverEl.classList.remove('show');
  }

  function setStatus(msg, isErr) {
    if (!statusEl) return;
    statusEl.textContent = msg;
    statusEl.className = isErr ? 'err' : '';
  }
  function mediaErrText(v) {
    var e = v && v.error;
    if (!e) return 'unknown';
    var map = {1:'ABORTED',2:'NETWORK',3:'DECODE',4:'SRC_NOT_SUPPORTED'};
    return (map[e.code] || ('code ' + e.code)) + (e.message ? (': ' + e.message) : '');
  }

  function reveal(el) {
    [vEl, imEl, frEl].forEach(function (n) {
      if (n === el) n.classList.add('show'); else n.classList.remove('show');
    });
  }

  var current = -1;
  var loopCount = 0;
  var lastLoopPos = 0;

  // ═══════════════════════════════════════════════════════════════════════════
  // METHOD 1 — SHARED CLOCK / ANCHOR
  // Every screen computes the SAME position from a shared anchor + the server's
  // time, correcting its own clock skew. pos = (serverNow − anchor) mod loop.
  // A 1s tick switches to the item the clock dictates. No screen-to-screen
  // networking. Requires content local (done) and the SAME playlist per group.
  // ═══════════════════════════════════════════════════════════════════════════
  var SYNC_ENABLED = !!(SYNC && SYNC.anchor_ms && SYNC.loop_duration_ms);
  var clock = {
    anchor: SYNC.anchor_ms || 0,
    loop:   SYNC.loop_duration_ms || 0,
    // skew = device wall clock − server wall clock. MainActivity measures it with
    // round-trip compensation and passes skew_ms; we only fall back to the naive
    // (latency-biased) form if it's missing.
    skew:   (SYNC.skew_ms !== undefined && SYNC.skew_ms !== null)
              ? SYNC.skew_ms
              : (SYNC.server_time_ms ? (Date.now() - SYNC.server_time_ms) : 0)
  };
  function serverNow() { return Date.now() - clock.skew; }
  function target() {
    if (ITEMS.length === 0 || !(clock.loop > 0) || !clock.anchor) return null;
    var pos = ((serverNow() - clock.anchor) % clock.loop + clock.loop) % clock.loop;
    if (pos < lastLoopPos) loopCount++;
    lastLoopPos = pos;
    var acc = 0;
    for (var i = 0; i < ITEMS.length; i++) {
      var d = (ITEMS[i].duration || 0) * 1000;
      if (d <= 0) { if (ITEMS.length === 1) return { index:i, offset:0, pos:pos }; d = 10000; }
      if (pos < acc + d) return { index:i, offset:pos - acc, pos:pos };
      acc += d;
    }
    return { index:0, offset:0, pos:pos };
  }

  // ── Large sync diagnostics overlay (so you can SEE sync happening) ─────────
  var syncEl = document.getElementById('sync');
  var syncItemEl = document.getElementById('syncItem');
  var syncPosEl = document.getElementById('syncPos');
  var syncSkewEl = document.getElementById('syncSkew');
  var syncLoopBar = document.getElementById('syncLoopBar');
  var syncEventEl = document.getElementById('syncEvent');
  var syncEventTimer = null;
  function syncOverlayOn(on) { if (on) syncEl.classList.add('on'); else syncEl.classList.remove('on'); }
  function syncFlash(text) {
    syncEl.classList.remove('jump'); void syncEl.offsetWidth; syncEl.classList.add('jump');
    syncEventEl.textContent = text;
    if (syncEventTimer) clearTimeout(syncEventTimer);
    syncEventTimer = setTimeout(function(){ syncEl.classList.remove('jump'); syncEventEl.textContent=''; }, 1500);
  }
  function syncRender(t) {
    if (!t) return;
    syncItemEl.textContent = (t.index + 1) + '/' + ITEMS.length;
    syncPosEl.textContent = (t.pos/1000).toFixed(1) + 's / ' + (clock.loop/1000).toFixed(0) + 's';
    syncSkewEl.textContent = (clock.skew >= 0 ? '+' : '') + clock.skew + 'ms';
    syncLoopBar.style.width = (clock.loop > 0 ? (t.pos/clock.loop*100) : 0) + '%';
  }

  // ── Sequential playback (used when SYNC is OFF) ───────────────────────────
  var advanceTimer = null;
  var pendingItems = null;   // new playlist waiting to apply at the loop edge
  function clearAdvance() { if (advanceTimer) { clearTimeout(advanceTimer); advanceTimer = null; } }
  function scheduleAdvance(ms) { clearAdvance(); advanceTimer = setTimeout(goNext, ms); }
  function goNext() {
    if (SYNC_ENABLED) return;   // clock drives switching when sync is on
    if (ITEMS.length === 0) return;
    var nextIdx = (ITEMS.length === 1) ? 0 : (current + 1) % ITEMS.length;
    // Apply a queued playlist only at the loop edge (added content after loop).
    if (nextIdx === 0 && pendingItems) {
      ITEMS = pendingItems;
      pendingItems = null;
      current = -1;
      loopCount++;
    }
    playIndex((ITEMS.length === 1) ? 0 : ((current + 1) % ITEMS.length));
  }

  // ── Stall watchdog ────────────────────────────────────────────────────────
  var stallTimer = null;
  function clearWatchdog() { if (stallTimer) { clearTimeout(stallTimer); stallTimer = null; } }
  function armWatchdog() {
    clearWatchdog();
    stallTimer = setTimeout(function () {
      if (ITEMS.length > 1) goNext();
    }, 12000);
  }

  // ── HTML-bundle load watchdog (Phase 12) ──────────────────────────────────
  // iframe onerror is unreliable across WebView versions, so we also time the
  // load: if onload hasn't fired in time, surface a visible error (and advance
  // when not synced) instead of silently sitting on a blank/broken bundle.
  var htmlWatch = null;
  function clearHtmlWatch() { if (htmlWatch) { clearTimeout(htmlWatch); htmlWatch = null; } }

  // ── The ONE place that drives the single <video> / <img> / <iframe> ───────
  // offsetMs (sync only): how far INTO the item the shared clock says we are.
  function playIndex(i, offsetMs) {
    var it = ITEMS[i];
    if (!it) return;
    current = i;
    clearAdvance();
    clearHtmlWatch();
    reflectChip(it.url);   // keep the corner chip showing the true state
    var label = (it.name ? it.name : (it.type || it.kind)) + ' (' + (i+1) + '/' + ITEMS.length + ')';
    var durMs = (Number(it.duration) || 0) * 1000;
    offsetMs = offsetMs || 0;

    if (it.kind === 'html') {
      showTimeline(false);
      clearWatchdog();
      frEl.classList.remove('show');
      var htmlLoaded = false;
      setStatus('loading design ' + label, false);   // mirrors video's loading→playing
      frEl.onload = function () {
        htmlLoaded = true;
        clearHtmlWatch();
        reveal(frEl); hideError();
        setStatus('design ' + label, false);
        try { vEl.pause(); vEl.removeAttribute('src'); vEl.load(); } catch(e){}
      };
      frEl.onerror = function () {
        clearHtmlWatch();
        setStatus('DESIGN ERR ' + label, true);
        showError('Design failed to load', (it.name || it.url || ''));
        if (!SYNC_ENABLED && ITEMS.length > 1) scheduleAdvance(1500);
      };
      // Load-timeout safety net (onerror is unreliable for iframes).
      htmlWatch = setTimeout(function () {
        if (!htmlLoaded) {
          setStatus('DESIGN TIMEOUT ' + label, true);
          showError('Design failed to load', (it.name || it.url || '') + ' — no response');
          if (!SYNC_ENABLED && ITEMS.length > 1) goNext();
        }
      }, 12000);
      // Issue 3: ALWAYS load the design fresh on each appearance. Re-selecting
      // the same URL used to skip the reload ("reveal now"), but on cheap WebViews
      // the embedded video's surface is freed while hidden, so the repeat showed
      // black on one tile. A unique cache-buster forces a real reload on every
      // appearance; all tiles reload together on the same clock boundary and the
      // video restarts from 0, so they stay aligned without any seeking.
      var bust = it.url + (it.url.indexOf('?') >= 0 ? '&' : '?') + 'r=' + Date.now() + '_' + loopCount;
      frEl.src = bust;
      if (!SYNC_ENABLED && ITEMS.length > 1) scheduleAdvance(durMs > 0 ? durMs : 10000);
      return;
    }

    if (it.type === 'video') {
      showTimeline(true); setTimeline(0);
      vEl.loop = (!SYNC_ENABLED && ITEMS.length === 1);   // clock re-arms loops when sync on
      // Pause BEFORE swapping src so a pending play() promise can't throw
      // AbortError and wedge the MediaTek codec.
      if (vEl.getAttribute('src') !== it.url) {
        try { vEl.pause(); } catch(e){}
        vEl.setAttribute('src', it.url);
        try { vEl.load(); } catch(e){}
      }
      var startPlay = function () {
        // SYNC: seek into the clip only if meaningfully behind (>1s) — Method 2
        // territory; small offsets start at top to avoid MTK seek stutter.
        try {
          if (SYNC_ENABLED && offsetMs > 1000) vEl.currentTime = offsetMs / 1000;
          else vEl.currentTime = 0;
        } catch(e){}
        var p = vEl.play();
        if (p && p.catch) p.catch(function(){ setTimeout(function(){ try{vEl.play();}catch(e){} }, 300); });
      };
      if (vEl.readyState >= 1) startPlay();
      else { vEl.onloadedmetadata = function(){ vEl.onloadedmetadata = null; startPlay(); }; }
      setStatus('loading ' + label, false);
      armWatchdog();
      if (!SYNC_ENABLED && ITEMS.length > 1) {
        var safety = (durMs > 0 ? durMs : 30000) + 5000;
        scheduleAdvance(safety);
      }
      return;
    }

    // image — no timeline (not a video)
    showTimeline(false);
    clearWatchdog();
    imEl.classList.remove('show');
    imEl.onload = function () {
      reveal(imEl); hideError();
      try { vEl.pause(); vEl.removeAttribute('src'); vEl.load(); } catch(e){}
    };
    imEl.onerror = function () {
      setStatus('IMG ERR ' + label, true);
      showError('Image failed to load', (it.name || it.url || ''));
      if (!SYNC_ENABLED && ITEMS.length > 1) scheduleAdvance(1500);
    };
    imEl.src = it.url;
    setStatus('image ' + label, false);
    if (!SYNC_ENABLED && ITEMS.length > 1) scheduleAdvance(durMs > 0 ? durMs : 10000);
  }

  // <video> events bound ONCE on the persistent element.
  vEl.oncanplay = function () {
    clearWatchdog();
    try { vEl.playbackRate = 1; } catch(e){}
    var ci = current >= 0 ? current : 0;
    var it = ITEMS[ci] || {};
    setStatus('playing ' + (it.name || it.type || 'video') + ' (' + (ci+1) + '/' + ITEMS.length + ')', false);
  };
  vEl.onplaying = function () { reveal(vEl); hideError(); };   // a good frame -> clear any error popup
  // Fill the timeline as the clip plays (currentTime / duration).
  vEl.ontimeupdate = function () {
    var d = vEl.duration;
    if (d && isFinite(d) && d > 0) setTimeline(vEl.currentTime / d);
  };
  vEl.onended   = function () { setTimeline(1); if (!SYNC_ENABLED && ITEMS.length > 1) goNext(); };
  vEl.onstalled = function () { setStatus('stalled (' + (current+1) + '/' + ITEMS.length + ')', true); armWatchdog(); };
  vEl.onerror   = function () {
    var msg = mediaErrText(vEl);
    setStatus('VIDEO ERR (' + (current+1) + '/' + ITEMS.length + ') - ' + msg, true);
    // Big, clearly-visible popup for playback/codec errors.
    var it = ITEMS[current] || {};
    showError('Playback error', (it.name ? it.name + ' — ' : '') + msg);
    try { vEl.pause(); } catch(e){}
    try { vEl.removeAttribute('src'); vEl.load(); } catch(e){}
    armWatchdog();
  };

  window.__loopCount = function () { return loopCount; };

  // ── HOT CONTENT SWAP — applied AFTER the current loop ─────────────────────
  // MainActivity calls window.__update(...) on a playlist change. We do NOT
  // interrupt what's playing; the new list is queued and applied at the loop
  // edge (added content appears after the loop). Exceptions apply immediately:
  // nothing playing yet, single item, current item removed, or force == true
  // (an explicit "Update all screens" / tile / fit change).
  window.__update = function (itemsJson, tileObj, fitStr, force, syncObj, coverObj) {
    try {
      var newItems = (typeof itemsJson === 'string') ? JSON.parse(itemsJson) : itemsJson;
      if (!newItems || !newItems.length) return;

      // Issue 1: refresh the resync cover descriptor (rare; operator-set).
      if (coverObj && typeof coverObj === 'object') {
        COVER = coverObj;
        if (COVER.url) coverEl.style.backgroundImage = "url('" + COVER.url + "')";
        else { coverEl.style.backgroundImage = ''; coverEl.classList.remove('show'); }
      }

      // fit + tile are visual-only; apply them right away.
      if (fitStr) {
        document.body.classList.remove('fit-cover','fit-contain');
        document.body.classList.add(fitStr === 'contain' ? 'fit-contain' : 'fit-cover');
      }
      applyTile(tileObj);

      // Refresh the shared clock if a sync object came with the update.
      if (syncObj) {
        if (syncObj.skew_ms !== undefined && syncObj.skew_ms !== null) clock.skew = syncObj.skew_ms;
        else if (syncObj.server_time_ms) clock.skew = Date.now() - syncObj.server_time_ms;
        if (syncObj.anchor_ms) clock.anchor = syncObj.anchor_ms;
        if (syncObj.loop_duration_ms != null) clock.loop = syncObj.loop_duration_ms;
        SYNC_ENABLED = !!(clock.anchor && clock.loop);
      }

      // SYNC ON: just swap the list; the clock picks the right item on next tick.
      if (SYNC_ENABLED) {
        pendingItems = null;
        ITEMS = newItems;
        syncOverlayOn(true);
        tick(true);   // content swap = clean placement, not a drift → no cover
        return;
      }

      var prevUrl = (current >= 0 && ITEMS[current]) ? ITEMS[current].url : null;
      var nothingPlaying = (current < 0 || ITEMS.length === 0);
      var currentStillExists = prevUrl && newItems.some(function (it) { return it.url === prevUrl; });

      if (force || nothingPlaying || newItems.length === 1 || !currentStillExists) {
        pendingItems = null;
        ITEMS = newItems;
        current = -1;
        playIndex(0);
      } else {
        pendingItems = newItems;
        setStatus('update queued (' + newItems.length + ' items) — applies after loop', false);
      }
    } catch (e) {
      try { console.log('update error ' + e); } catch(_){}
    }
  };

  // ── SYNC ENGINE — shared clock + PRECISE BOUNDARY SCHEDULING ──────────────
  // The 1s tick is a correction watchdog. The real switching is driven by a
  // timer scheduled to fire at the EXACT instant the current item ends
  // (remaining = item_duration − offset), computed from the shared clock. Every
  // screen computes the same end-time, so they flip together — not whenever
  // their 1s tick happens to fire (that was the Method-1 item-change desync).
  var syncBoundaryTimer = null;
  function clearSyncBoundary() { if (syncBoundaryTimer) { clearTimeout(syncBoundaryTimer); syncBoundaryTimer = null; } }
  function scheduleSyncBoundary(t) {
    clearSyncBoundary();
    if (!SYNC_ENABLED || !t || ITEMS.length < 2) return;
    var d = (ITEMS[t.index] && (Number(ITEMS[t.index].duration) || 0) * 1000) || 10000;
    if (d <= 0) d = 10000;
    var remaining = d - t.offset;
    if (remaining < 30) remaining = 30;     // guard against 0/negative
    // +15ms cushion so we land just past the boundary, never just before it.
    syncBoundaryTimer = setTimeout(function () { tick(true); }, remaining + 15);
  }

  function tick(fromBoundary) {
    if (!SYNC_ENABLED) { syncOverlayOn(false); clearSyncBoundary(); hideCover(); return; }
    var t = target();
    if (!t) return;
    syncOverlayOn(true);

    // Switching is driven ENTIRELY by playlist time (the shared clock over the
    // sum of playlist durations) — never by any inner video's own timeline.
    if (t.index !== current) {
      // A change caught by the 1s WATCHDOG (not a clean scheduled boundary) means
      // this screen had drifted — it's out of sync. Raise the cover (if one is
      // configured) and place onto the item the clock dictates right now.
      if (!fromBoundary) { syncFlash('RESYNC'); showCover(); }
      else syncFlash('\u2192 item ' + (t.index+1));
      playIndex(t.index, t.offset);
    }

    // Keep the cover up until we are genuinely back in sync: held at least its
    // seconds AND now on the item the clock wants (with a 30s safety cap so a
    // permanently-struggling screen can't sit black forever).
    if (coverShowing) {
      var held = Date.now() - coverShownAt;
      var aligned = (t.index === current);
      if ((held >= coverSeconds() * 1000 && aligned) || held >= 30000) hideCover();
    }

    syncRender(t);
    scheduleSyncBoundary(t);   // re-arm the precise switch from the live clock
  }
  setInterval(function () { tick(false); }, 1000);   // correction watchdog

  // ── __resync — MainActivity calls this each poll to re-correct the clock ──
  // (no reload, no flicker) so every screen in the group stays locked together.
  window.__resync = function (skewMs, anchorMs, loopMs) {
    try {
      if (skewMs != null) clock.skew = skewMs;
      if (anchorMs) clock.anchor = anchorMs;
      if (loopMs != null) clock.loop = loopMs;
      SYNC_ENABLED = !!(clock.anchor && clock.loop);
      tick(false);
    } catch (e) { try { console.log('resync error ' + e); } catch(_){} }
  };

  // Start: if sync is configured, let the clock place us; else play first item.
  if (SYNC_ENABLED) { syncOverlayOn(true); tick(false); } else { playIndex(0); }
})();
</script>
</body>
</html>
""".trimIndent()
}