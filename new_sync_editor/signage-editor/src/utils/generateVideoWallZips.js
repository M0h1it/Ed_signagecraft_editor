/**
 * generateVideoWallZips.js
 * Generates N separate ZIP files — one per screen in a video wall.
 * Supports:
 *  - Per-panel media (existing)
 *  - Full-wall media: one file, CSS-cropped per screen
 */

function escapeAttr(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function sanitizeFilename(name) {
  return (
    String(name || "signage")
      .replace(/[^a-z0-9_\-]/gi, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .toLowerCase() || "signage"
  );
}

function guessVideoMime(name) {
  const ext = (name.split(".").pop() || "").toLowerCase();
  if (ext === "mp4" || ext === "m4v") return "video/mp4";
  if (ext === "webm") return "video/webm";
  return "video/mp4";
}

export async function generateVideoWallZips(
  JSZip,
  saveAs,
  {
    projectName,
    canvasW,
    canvasH,
    rotationDeg,
    divisionTree,
    panels,
    textLayers,
    videoWall,
    wallMedia, // { file, url, type, name } — null if per-panel mode
    buildTreeHTML,
    buildTextLayersHTML,
    buildFontImports,
    buildAnimationKeyframes,
    VIDEO_KICK_SCRIPT,
  },
) {
  const { cols, rows, screenW, screenH } = videoWall;
  const folderName = sanitizeFilename(projectName);
  const deg = (((rotationDeg || 0) % 360) + 360) % 360;

  // ── Shared panel assets (per-panel mode) ──────────────────
  const assetNames = {};
  const assetFiles = {};
  if (!wallMedia) {
    for (const [id, p] of Object.entries(panels)) {
      if (p.file && p.mode !== "text") {
        const ext = (p.file.name.split(".").pop() || "bin").toLowerCase();
        const safeId = id.replace(/[^a-z0-9_\-]/gi, "-");
        assetNames[id] = `${safeId}.${ext}`;
        assetFiles[id] = p.file;
      }
    }
  }

  // ── Wall media asset name ──────────────────────────────────
  let wallAssetName = null;
  if (wallMedia) {
    const ext = (wallMedia.name.split(".").pop() || "bin").toLowerCase();
    wallAssetName = `wall-media.${ext}`;
  }

  const treeHTML = !wallMedia
    ? buildTreeHTML(divisionTree, panels, assetNames, canvasW, canvasH)
    : "";
  const textHTML = buildTextLayersHTML(textLayers, canvasW, canvasH);
  const fontsHTML = buildFontImports(textLayers, panels);
  const animKF = buildAnimationKeyframes(textLayers, panels);
  const hasVideos =
    wallMedia?.type === "video" ||
    (!wallMedia &&
      Object.values(panels).some(
        (p) => p?.type === "video" && p?.mode !== "text",
      ));

  const allBlobs = [];

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const screenNum = row * cols + col + 1;
      const screenName = `${folderName}-screen-${row + 1}-${col + 1}`;
      const shiftX = col * screenW;
      const shiftY = row * screenH;

      // ── Wall media HTML for this screen ───────────────────
      // The full-canvas image/video is positioned so only this screen's
      // portion is visible. No actual image cropping needed — pure CSS.
      let wallMediaHTML = "";
      if (wallMedia && wallAssetName) {
        const isVideo = wallMedia.type === "video";
        // Full canvas rendered at screen size: scale factor
        // The image is canvasW×canvasH, we want it to fill screenW×screenH
        // showing only the slice at [shiftX, shiftY]
        const mediaStyle = [
          `width:100%`,
          `height:100%`,
          `object-fit:${wallMedia.fit || "cover"}`,
          `display:block`,
        ].join(";");

        if (isVideo) {
          const mime = guessVideoMime(wallMedia.name);
          wallMediaHTML = `
  <div style="position:absolute;inset:0;overflow:hidden;">
    <video src="assets/${wallAssetName}"
      autoplay muted loop playsinline webkit-playsinline
      preload="auto" disablepictureinpicture disableremoteplayback
      style="${mediaStyle}">
      <source src="assets/${wallAssetName}" type="${mime}" />
    </video>
  </div>`;
        } else {
          wallMediaHTML = `
  <div style="position:absolute;inset:0;overflow:hidden;">
    <img src="assets/${wallAssetName}" alt="" style="${mediaStyle}" />
  </div>`;
        }
      }

      const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=${screenW}, height=${screenH}, initial-scale=1.0, user-scalable=no" />
  <meta name="sc-design-width" content="${canvasW}" />
  <meta name="sc-design-height" content="${canvasH}" />
  <meta name="sc-screen-col" content="${col}" />
  <meta name="sc-screen-row" content="${row}" />
  <meta name="sc-screen-w" content="${screenW}" />
  <meta name="sc-screen-h" content="${screenH}" />
  <meta name="sc-physical-rotation" content="${deg}" />
  <title>${escapeAttr(projectName)} — Screen ${screenNum}</title>
  ${fontsHTML}
  <style>
    *, *::before, *::after { margin:0; padding:0; box-sizing:border-box; }
    html, body { width:100vw; height:100vh; margin:0; padding:0; overflow:hidden; background:#000; }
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
    /* sc-clip: clips to exactly one screen's viewport, preventing text layers
       from bleeding into adjacent screens. overflow:hidden on a non-transformed
       element is reliable in all Android WebViews. */
    .sc-clip {
      position: absolute;
      top: 0;
      left: 0;
      width: ${screenW}px;
      height: ${screenH}px;
      overflow: hidden;
    }
    ${animKF}
  </style>
</head>
<body>
  <!-- sc-canvas: full canvasW x canvasH, gets CSS-translated to pan to this screen -->
  <div class="sc-canvas" data-screen-col="${col}" data-screen-row="${row}">
    <!-- sc-clip: viewport-sized mask — clips text/content that overflows this screen -->
    <div class="sc-clip">
      ${wallMediaHTML}
      ${wallMedia ? "" : treeHTML}
      ${textHTML}
    </div>
  </div>
  <script>
    (function(){
      var SCR_W=${screenW}, SCR_H=${screenH};
      var SHIFT_X=${shiftX}, SHIFT_Y=${shiftY};
      function fit(){
        var vw=screen.width||window.innerWidth, vh=screen.height||window.innerHeight;
        var s=Math.min(vw/SCR_W, vh/SCR_H);
        var ox=(vw-SCR_W*s)/2, oy=(vh-SCR_H*s)/2;
        var el=document.querySelector('.sc-canvas');
        el.style.setProperty('--sc-scale', s);
        el.style.setProperty('--sc-ox', (SHIFT_X*s-ox)+'px');
        el.style.setProperty('--sc-oy', (SHIFT_Y*s-oy)+'px');
      }
      fit();
      window.addEventListener('resize', fit);

      // SC_READY: visibility is controlled by the player app via window.SC_SHOW().
      // Player injects SC_SHOW() at the syncAt moment so all screens reveal together.
      // Fallback: show after 3s max in case player never injects (e.g. cached content).
      var canvas = document.querySelector('.sc-canvas');
      window.SC_SHOW = function() {
        canvas.style.visibility = 'visible';
      };
      // Absolute fallback — always show within 3 seconds
      setTimeout(function(){ canvas.style.visibility = 'visible'; }, 3000);
    })();
  </script>
  ${hasVideos ? VIDEO_KICK_SCRIPT : ""}
</body>
</html>`;

      const zip = new JSZip();
      const folder = zip.folder(screenName);
      const assets = folder.folder("assets");

      if (wallMedia) {
        // Same file in every ZIP
        assets.file(wallAssetName, wallMedia.file);
      } else {
        for (const [id, file] of Object.entries(assetFiles)) {
          assets.file(assetNames[id], file);
        }
      }
      folder.file("index.html", html);

      const blob = await zip.generateAsync({ type: "blob" });
      allBlobs.push({ blob, filename: `${screenName}.zip`, screenNum });
    }
  }

  // Download all ZIPs directly — NO server/DB storage (the ZIP button is a
  // local download only; designs are stored only via "Save to Designs").
  for (const { blob, filename } of allBlobs) {
    saveAs(blob, filename);
    await new Promise((r) => setTimeout(r, 400));
  }

  return allBlobs.length;
}
