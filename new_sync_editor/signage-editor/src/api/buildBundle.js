// src/api/buildBundle.js
// Produces the published HTML bundle (index.html + assets) for a design.
//
// Phase 8: ONE full design = ONE bundle. The bundle always contains the WHOLE
// design (canvasW × canvasH). Slicing happens at RUNTIME from URL params the
// player injects:
//
//   index.html?col=<c>&row=<r>&cols=<C>&rows=<R>
//
//   • No params            → show the whole design (single screen).
//   • col/row/cols/rows set → show only that screen's slice of the wall.
//
// Mechanism (unchanged reference structure): .sc-canvas is the full design size;
// a per-screen translate offset + screen-fit scale reveal just this screen's
// slice; visibility:hidden → reveal at the next 1-second boundary so screens
// loaded in the same second start together.

import {
  buildTreeHTML,
  buildTextLayersHTML,
  buildFontImports,
  buildAnimationKeyframes,
  VIDEO_KICK_SCRIPT,
} from "../utils/exportHTML.js";

function escapeAttr(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function guessVideoMime(name) {
  const ext = (name || "").split(".").pop().toLowerCase();
  if (ext === "webm") return "video/webm";
  if (ext === "ogg" || ext === "ogv") return "video/ogg";
  if (ext === "mov") return "video/quicktime";
  return "video/mp4";
}

// ── Phase 13: HTML sync via the design's own first <video> ────────────────────
// The dashboard preview reads {type:'sc-meta'} for the true aspect ratio.
// Issue 4: we NO LONGER seek the design's own <video> for sync. A hard
// currentTime= seek froze the decoder on weaker screens (one tile played, the
// other stuck). The video now just plays/loops freely; the player aligns screens
// by loading + revealing every tile on the same shared-clock boundary.
const SYNC_RECEIVER_SCRIPT = `
<script>
(function(){
  if (window.parent === window) return;   // only when embedded by the player
  function firstVideo(){ return document.querySelector('video'); }
  function announce(){
    var v = firstVideo();
    var dur = (v && isFinite(v.duration) && v.duration > 0) ? Math.round(v.duration*1000) : 0;
    try { window.parent.postMessage({ type:'sc-ready', durationMs: dur }, '*'); } catch(e){}
  }
  // Phase 3: tell the parent (e.g. the dashboard preview) the design's real
  // pixel size so it can render the thumbnail at the true aspect ratio.
  function announceMeta(){
    try {
      var mw = document.querySelector('meta[name="sc-design-width"]');
      var mh = document.querySelector('meta[name="sc-design-height"]');
      var w = mw ? parseInt(mw.content, 10) : 0;
      var h = mh ? parseInt(mh.content, 10) : 0;
      if (w > 0 && h > 0) window.parent.postMessage({ type:'sc-meta', w:w, h:h }, '*');
    } catch(e){}
  }
  // Issue 4: ignore sc-sync entirely — never seek. Just make sure the video is
  // playing (autoplay can be blocked until the iframe is interactive/visible).
  window.addEventListener('message', function(ev){
    var d = ev && ev.data; if (!d || d.type !== 'sc-sync') return;
    var v = firstVideo();
    if (v && v.paused) { try { var p=v.play(); if(p&&p.catch)p.catch(function(){}); } catch(e){} }
  });
  var v = firstVideo();
  if (v) {
    if (isFinite(v.duration) && v.duration > 0) announce();
    else { v.addEventListener('loadedmetadata', announce); v.addEventListener('durationchange', announce); }
  }
  if (document.readyState === 'complete') { setTimeout(announce, 0); setTimeout(announceMeta, 0); }
  else window.addEventListener('load', function(){ setTimeout(announce, 0); setTimeout(announceMeta, 0); });
})();
</script>`;

/**
 * @param {Object} design
 *   { projectName, canvasW, canvasH, rotationDeg, divisionTree, panels, textLayers,
 *     wallMedia? }   // wallMedia = { file, type, name, fit } in Full-Wall mode
 * @returns {{ html, assets:[{name,file}] }}
 *
 * Note: the bundle is NOT pre-sliced. cols/rows/col/row are decided at runtime
 * by the player via URL params (see header). One bundle serves every screen.
 */
export function buildBundle(design) {
  const {
    projectName,
    canvasW,
    canvasH,
    rotationDeg,
    divisionTree,
    panels,
    textLayers,
    wallMedia,
  } = design;
  const deg = (((rotationDeg || 0) % 360) + 360) % 360;

  // ── Build the canvas CONTENT + assets (full-wall media OR panel tree) ──────
  const assets = [];
  let contentHTML = "";
  let fontsHTML = "";
  let animKF = "";
  let hasVideos = false;

  if (wallMedia && wallMedia.file) {
    // Full-wall media fills the entire design canvas; the per-screen translate
    // (set at runtime) reveals just this screen's slice.
    const ext = (wallMedia.file.name.split(".").pop() || "bin").toLowerCase();
    const wallAssetName = `wall.${ext}`;
    assets.push({ name: `assets/${wallAssetName}`, file: wallMedia.file });
    const isVideo = wallMedia.type === "video";
    const fit = wallMedia.fit || "cover";
    const mediaStyle = `width:100%;height:100%;object-fit:${fit};display:block;`;
    const mediaHTML = isVideo
      ? `<video src="assets/${wallAssetName}" autoplay muted loop playsinline webkit-playsinline preload="auto" style="${mediaStyle}"><source src="assets/${wallAssetName}" type="${guessVideoMime(wallMedia.file.name)}" /></video>`
      : `<img src="assets/${wallAssetName}" alt="" style="${mediaStyle}" />`;
    contentHTML =
      `<div style="position:absolute;inset:0;overflow:hidden;">${mediaHTML}</div>` +
      buildTextLayersHTML(textLayers || [], canvasW, canvasH);
    fontsHTML = buildFontImports(textLayers || [], {});
    animKF = buildAnimationKeyframes(textLayers || [], {});
    hasVideos = isVideo;
  } else {
    // Panel design: the tree fills the full design canvas at canvasW × canvasH.
    const assetNames = {};
    for (const [id, p] of Object.entries(panels || {})) {
      if (p.file && p.mode !== "text") {
        const ext = (p.file.name.split(".").pop() || "bin").toLowerCase();
        const safeId = id.replace(/[^a-z0-9_\-]/gi, "-");
        assetNames[id] = `${safeId}.${ext}`;
        assets.push({ name: `assets/${safeId}.${ext}`, file: p.file });
      }
    }
    contentHTML =
      buildTreeHTML(divisionTree, panels, assetNames, canvasW, canvasH) +
      buildTextLayersHTML(textLayers || [], canvasW, canvasH);
    fontsHTML = buildFontImports(textLayers || [], panels || {});
    animKF = buildAnimationKeyframes(textLayers || [], panels || {});
    hasVideos = Object.values(panels || {}).some(
      (p) => p?.type === "video" && p?.mode !== "text",
    );
  }

  // ── Emit the full-design structure (slice computed at runtime) ─────────────
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no" />
  <meta name="sc-design-width" content="${canvasW}" />
  <meta name="sc-design-height" content="${canvasH}" />
  <meta name="sc-physical-rotation" content="${deg}" />
  <title>${escapeAttr(projectName)}</title>
  ${fontsHTML}
  <style>
    *, *::before, *::after { margin:0; padding:0; box-sizing:border-box; }
    html, body { width:100vw; height:100vh; overflow:hidden; background:#000; }
    .sc-canvas {
      position: absolute;
      top: 0; left: 0;
      width: ${canvasW}px;
      height: ${canvasH}px;
      transform-origin: top left;
      transform: translate(calc(var(--sc-ox,0px) * -1), calc(var(--sc-oy,0px) * -1)) scale(var(--sc-scale,1));
      overflow: hidden;
      visibility: hidden;
    }
    ${animKF}
  </style>
</head>
<body>
  <div class="sc-canvas" data-physical-rotation="${deg}">
    ${contentHTML}
  </div>
  <script>
    (function(){
      var DW=${canvasW}, DH=${canvasH};
      // Slice from URL params the player injects; defaults = whole design.
      var q;
      try { q = new URLSearchParams(location.search); } catch(e) { q = null; }
      function num(k, d){ var v = q && q.get(k); v = parseInt(v, 10); return (isFinite(v) && v > 0) ? v : d; }
      function idx(k){ var v = q && q.get(k); v = parseInt(v, 10); return (isFinite(v) && v >= 0) ? v : 0; }
      var COLS=num('cols',1), ROWS=num('rows',1);
      var COL=Math.min(idx('col'), COLS-1), ROW=Math.min(idx('row'), ROWS-1);
      var SCR_W=DW/COLS, SCR_H=DH/ROWS;
      var SHIFT_X=COL*SCR_W, SHIFT_Y=ROW*SCR_H;
      var canvas=document.querySelector('.sc-canvas');
      function fit(){
        var s=Math.min(window.innerWidth/SCR_W, window.innerHeight/SCR_H);
        canvas.style.setProperty('--sc-scale', s);
        canvas.style.setProperty('--sc-ox', (SHIFT_X*s)+'px');
        canvas.style.setProperty('--sc-oy', (SHIFT_Y*s)+'px');
      }
      fit();
      window.addEventListener('resize', fit);

      // Reveal at the next exact second boundary so all screens loaded within
      // the same second start their animations together.
      var msUntilNextSecond = 1000 - (Date.now() % 1000);
      setTimeout(function(){ canvas.style.visibility = 'visible'; }, msUntilNextSecond);
    })();
  </script>
  ${hasVideos ? VIDEO_KICK_SCRIPT : ""}
  ${SYNC_RECEIVER_SCRIPT}
</body>
</html>`;

  return { html, assets };
}
