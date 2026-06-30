/**
 * exportHTML.js
 * ---------------------------------------------------------------------------
 * Design model (revised per user discussion):
 *
 *   1. The exported HTML renders at the EXACT design pixel dimensions
 *      (canvasW × canvasH). No scaling, no responsive fit. The signage player
 *      is expected to run the HTML at the screen's native resolution, which
 *      is the same resolution the user designed for. No vh, no vw, no
 *      percentages on positions or font sizes — pure px.
 *
 *   2. Physical rotation is applied at EXPORT time. If the user picks
 *      "1920×1080 + 90° physical rotation", the editor preview displays
 *      1080×1920 (portrait view of rotated content). The exported HTML
 *      produces the same portrait visual: <body> is sized to the rotated
 *      footprint (1080×1920), and the inner canvas is the original design
 *      size (1920×1080) rotated 90° via CSS transform. The signage player
 *      sees portrait content, matching the editor.
 *
 *   3. Each panel can hold either media OR text (mutually exclusive). Empty
 *      panels just render as the panel's background color.
 *
 *   4. Floating text layers (positioned freely on the canvas) still exist
 *      separately and are rendered in absolute px on top of the panel grid.
 *
 *   5. Video robustness: per-element attributes for all known signage WebView
 *      quirks (Tizen, WebOS, ReactNative WebView, Tencent X5, etc.) PLUS a
 *      bounded retry kick script that re-tries .play() up to 20 times if the
 *      WebView blocks autoplay.
 */

import { buildGoogleFontsUrl, getFontMeta } from "./fonts.js";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function escapeHTML(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/\n/g, "<br>");
}

function escapeAttr(str) {
  // For HTML attribute values — no <br> conversion, just safe escaping.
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

/**
 * Cover-fill scale for a panelW × panelH rectangle whose CONTENT is rotated
 * by `deg`. Returns a scale factor that, when applied AFTER rotation, makes
 * the rotated content fully cover the panel with no exposed corners.
 */

/** Guess MIME from extension. Helps signage WebViews pick a decoder. */
function guessVideoMime(src) {
  const ext = (src.split(".").pop() || "").toLowerCase();
  if (ext === "mp4" || ext === "m4v") return "video/mp4";
  if (ext === "webm") return "video/webm";
  if (ext === "ogg" || ext === "ogv") return "video/ogg";
  if (ext === "mov") return "video/quicktime";
  return "video/mp4";
}

// ─── Media HTML ───────────────────────────────────────────────────────────────

function buildImageHTML(src, p, panelW, panelH) {
  const fit = p.fit || "cover";
  const zoom = p.zoom || 1;
  const panX = p.panX ?? 50;
  const panY = p.panY ?? 50;
  const cRot = p.contentRotation ?? 0;
  const cropCSS = p.crop
    ? `clip-path:inset(${p.crop.top}% ${p.crop.right}% ${p.crop.bottom}% ${p.crop.left}%);`
    : "";

  const hasRot = cRot !== 0;
  const hasZoom = zoom !== 1;
  const imgBase = `width:100%;height:100%;object-fit:${fit};display:block;`;

  // REPLACE WITH:
  const animCSS = buildMediaAnimationCSS(p.mediaAnimation);

  if (!hasRot && !hasZoom) {
    return `<div style="width:100%;height:100%;overflow:hidden;${animCSS}"><img src="${src}" alt="" style="${imgBase}object-position:${panX}% ${panY}%;${cropCSS}" /></div>`;
  }
  if (!hasRot && hasZoom) {
    return `<div style="width:100%;height:100%;overflow:hidden;${animCSS}"><img src="${src}" alt="" style="${imgBase}transform:scale(${zoom});transform-origin:${panX}% ${panY}%;${cropCSS}" /></div>`;
  }

  // Rotation case — wrap so the rotated inner box fully covers the panel.
  const rotated = cRot === 90 || cRot === 270;

  // REPLACE WITH:
  if (rotated) {
    const innerW = panelH;
    const innerH = panelW;
    const offsetL = (panelW - innerW) / 2;
    const offsetT = (panelH - innerH) / 2;
    return `
  <div style="
    width:100%;
    height:100%;
    overflow:hidden;
    position:relative;
    ${animCSS}
  ">
    <div style="
      position:absolute;
      left:${offsetL}px;
      top:${offsetT}px;
      width:${innerW}px;
      height:${innerH}px;
      transform:rotate(${cRot}deg);
      transform-origin:center center;
      overflow:hidden;
    ">
      <img
        src="${src}"
        alt=""
        style="
          width:100%;
          height:100%;
          object-fit:${fit};
          object-position:${panX}% ${panY}%;
          display:block;
          ${cropCSS}
        "
      />
    </div>
  </div>`;
  }

  return `
<img
  src="${src}"
  alt=""
  style="
    ${imgBase}
    object-position:${panX}% ${panY}%;
    ${cropCSS}
  "
/>`;
}

/**
 * Build the <video> tag. We emit MAXIMUM compatibility attributes because
 * signage WebViews (Tizen, WebOS, RN WebView on Android, Tencent X5, BrightSign)
 * each have their own quirks:
 *
 *  - src= directly on <video> AND a <source> child — some honour only one.
 *  - autoplay/muted/loop/playsinline as HTML ATTRIBUTES (not just JS props) —
 *    declarative is more reliable on Android WebView.
 *  - webkit-playsinline for older WebKit-based set-top boxes.
 *  - preload="auto" because default "metadata" sometimes results in black.
 *  - disablepictureinpicture / disableremoteplayback so the player can't
 *    accidentally pop the video out.
 *  - x5-video-* attributes for Tencent X5 WebView used on Chinese signage.
 */
function buildVideoHTML(src, p, panelW, panelH) {
  const fit = p.fit || "cover";
  const zoom = p.zoom || 1;
  const panX = p.panX ?? 50;
  const panY = p.panY ?? 50;
  const cRot = p.contentRotation ?? 0;
  const hasRot = cRot !== 0;
  const hasZoom = zoom !== 1;
  const mime = guessVideoMime(src);

  const videoBase = `width:100%;height:100%;object-fit:${fit};display:block;background:#000;`;
  const videoStyle = hasZoom
    ? `${videoBase}transform:scale(${zoom});transform-origin:${panX}% ${panY}%;`
    : `${videoBase}object-position:${panX}% ${panY}%;`;

  const videoAttrs = [
    `src="${src}"`,
    `autoplay`,
    `muted`,
    `loop`,
    `playsinline`,
    `webkit-playsinline`,
    `preload="auto"`,
    `disablepictureinpicture`,
    `disableremoteplayback`,
    `x5-video-player-type="h5"`,
    `x5-video-player-fullscreen="false"`,
  ].join(" ");

  const sourceTag = `<source src="${src}" type="${mime}" />`;
  const videoTag = `<video ${videoAttrs} style="${videoStyle}">${sourceTag}</video>`;

  if (!hasRot) return videoTag;

  const rotated = cRot === 90 || cRot === 270;

  // REPLACE WITH:
  if (rotated) {
    const innerW = panelH;
    const innerH = panelW;
    const offsetL = (panelW - innerW) / 2;
    const offsetT = (panelH - innerH) / 2;
    return `
  <div style="
    width:100%;
    height:100%;
    overflow:hidden;
    position:relative;
  ">
    <div style="
      position:absolute;
      left:${offsetL}px;
      top:${offsetT}px;
      width:${innerW}px;
      height:${innerH}px;
      transform:rotate(${cRot}deg);
      transform-origin:center center;
      overflow:hidden;
    ">
      <video
        ${videoAttrs}
        style="
          width:100%;
          height:100%;
          object-fit:${fit};
          object-position:${panX}% ${panY}%;
          display:block;
          background:#000;
        "
      >
        ${sourceTag}
      </video>
    </div>
  </div>`;
  }

  return videoTag;
}

// ─── Panel text content ──────────────────────────────────────────────────────
//
// When a panel has `mode: 'text'`, it renders inline panel text using the
// panel's flex box as the container. No absolute positioning — the panel
// itself is the box, so there's no drift between editor and export.
//
// Supports the same features as floating text layers: font, size, weight,
// italic/underline, color, alignment (H + V), padding, rotation, animation.
function buildPanelTextHTML(p, panelW, panelH) {
  const text = p.text || "";
  const ff = p.textFontFamily || "Inter";
  const fs = p.textFontSize || 48;
  const col = p.textColor || "#ffffff";
  const aln = p.textAlign || "center";
  const valn = p.textVAlign || "center"; // top | center | bottom
  const lh = p.textLineHeight || 1.3;
  const ls = p.textLetterSpacing || 0;
  const bold = !!p.textBold;
  const ital = !!p.textItalic;
  const und = !!p.textUnderline;
  const pad = p.textPadding ?? 24;
  const txtRot = p.textRotation ?? 0;
  const animCSS = buildTextAnimationCSS(p.textAnimation);

  const justify =
    valn === "top" ? "flex-start" : valn === "bottom" ? "flex-end" : "center";

  // Combine rotation transform with any animation-set transform carefully.
  // If both are present, the animation's transform takes over during the
  // animation; the static rotation is applied via a wrapper instead so it
  // composes correctly.
  const hasAnim = !!animCSS;
  const hasRot = txtRot !== 0;

  const innerStyleBits = [
    `width:100%`,
    `height:100%`,
    `display:flex`,
    `flex-direction:column`,
    `justify-content:${justify}`,
    `align-items:stretch`,
    `padding:${pad}px`,
    `font-family:'${ff}',sans-serif`,
    `font-size:${fs}px`,
    `color:${col}`,
    `text-align:${aln}`,
    `line-height:${lh}`,
    ls ? `letter-spacing:${ls}px` : "",
    `font-weight:${bold ? 700 : 400}`,
    ital ? `font-style:italic` : "",
    und ? `text-decoration:underline` : "",
    `word-break:break-word`,
    `white-space:pre-wrap`,
    `overflow:hidden`,
    `box-sizing:border-box`,
    // Apply animation here so it can modify opacity/transform freely.
    animCSS,
  ]
    .filter(Boolean)
    .join(";");

  // If rotated, wrap the animated text block in a non-animated rotated outer
  // so the animation transform doesn't conflict with the rotation.
  if (hasRot && hasAnim) {
    return (
      `<div style="width:100%;height:100%;transform:rotate(${txtRot}deg);transform-origin:center center;overflow:hidden;">` +
      `<div style="${innerStyleBits}">${escapeHTML(text)}</div>` +
      `</div>`
    );
  }
  if (hasRot) {
    return `<div style="${innerStyleBits};transform:rotate(${txtRot}deg);transform-origin:center center;">${escapeHTML(text)}</div>`;
  }
  return `<div style="${innerStyleBits}">${escapeHTML(text)}</div>`;
}

// ─── Tree HTML — fixed-pixel nested flex (px throughout) ─────────────────────
//
// Each split is a flex container; each child is sized in px (not %) so the
// player renders at the exact design layout with no rounding drift.
// We pass panelW/panelH down so the leaf builders compute correct content sizes.
function buildTreeHTML(node, panels, assetNames, panelW, panelH) {
  if (node.type === "leaf") {
    const p = panels[node.id] || {};
    const assetName = assetNames[node.id];
    const bg = p.bgColor || "#111111";

    let content = "";
    if (p.mode === "text") {
      content = buildPanelTextHTML(p, panelW, panelH);
    } else if (p.url && assetName) {
      const src = `assets/${assetName}`;
      content =
        p.type === "video"
          ? buildVideoHTML(src, p, panelW, panelH)
          : buildImageHTML(src, p, panelW, panelH);
    }

    return `<div style="width:${panelW}px;height:${panelH}px;overflow:hidden;position:relative;background:${bg};flex:0 0 auto;">${content}</div>`;
  }

  const { direction, ratios, children } = node;
  const flexDir = direction === "horizontal" ? "row" : "column";

  let usedW = 0;
  let usedH = 0;

  const childrenHTML = children
    .map((child, i) => {
      let childW = panelW;
      let childH = panelH;

      if (direction === "horizontal") {
        childW =
          i === children.length - 1
            ? panelW - usedW
            : Math.round(panelW * ratios[i]);

        usedW += childW;
      }

      if (direction === "vertical") {
        childH =
          i === children.length - 1
            ? panelH - usedH
            : Math.round(panelH * ratios[i]);

        usedH += childH;
      }

      return buildTreeHTML(child, panels, assetNames, childW, childH);
    })
    .join("");

  return `<div style="display:flex;flex-direction:${flexDir};width:${panelW}px;height:${panelH}px;">${childrenHTML}</div>`;
}

// ─── Floating text layers — absolute px positioned over the panel grid ──────
function buildTextLayersHTML(textLayers, canvasW, canvasH) {
  if (!textLayers?.length) return "";
  return textLayers
    .map((t) => {
      const left = Math.max(0, Math.round(t.x));
      const top = Math.max(0, Math.round(t.y));
      const width = Math.round(t.w);
      const height = t.h ? Math.round(t.h) : null;
      const fs = Math.round(t.fontSize || 48);

      const ff = t.fontFamily || "sans-serif";
      const col = t.color || "#ffffff";
      const aln = t.align || "left";
      const lh = t.lineHeight || 1.3;
      const ls = t.letterSpacing ? `letter-spacing:${t.letterSpacing}px;` : "";
      const fw = `font-weight:${t.bold ? 700 : t.fontWeight || 400};`;
      const fi = t.italic ? "font-style:italic;" : "";
      const td = t.underline ? "text-decoration:underline;" : "";
      const rot =
        t.rotation && t.rotation !== 0
          ? `transform:rotate(${t.rotation}deg);transform-origin:center center;`
          : "";
      const animCSS = buildTextAnimationCSS(t.animation);
      const hStyle = height ? `height:${height}px;` : "";

      // REPLACE WITH:
      // Rotation and animation must NOT be on the same element — animation's
      // transform overwrites rotation. Outer div handles position+rotation,
      // inner div handles animation.
      if (rot && animCSS) {
        return (
          `<div style="position:absolute;left:${left}px;top:${top}px;width:${width}px;${hStyle}pointer-events:none;z-index:10;overflow:hidden;${rot}">` +
          `<div style="width:100%;height:100%;word-break:break-word;white-space:pre-wrap;font-family:'${ff}',sans-serif;font-size:${fs}px;color:${col};text-align:${aln};line-height:${lh};${ls}${fw}${fi}${td}${animCSS}">${escapeHTML(t.text || "")}</div>` +
          `</div>`
        );
      }
      return `<div style="position:absolute;left:${left}px;top:${top}px;width:${width}px;${hStyle}pointer-events:none;z-index:10;overflow:hidden;word-break:break-word;white-space:pre-wrap;font-family:'${ff}',sans-serif;font-size:${fs}px;color:${col};text-align:${aln};line-height:${lh};${ls}${fw}${fi}${td}${rot}${animCSS}">${escapeHTML(t.text || "")}</div>`;
    })
    .join("\n      ");
}

// ─── Animations ───────────────────────────────────────────────────────────────

const ANIM_KEYFRAMES = {
  fadeIn: "@keyframes sc-fadeIn{from{opacity:0}to{opacity:1}}",
  slideUp:
    "@keyframes sc-slideUp{from{opacity:0;transform:translateY(40px)}to{opacity:1;transform:translateY(0)}}",
  slideDown:
    "@keyframes sc-slideDown{from{opacity:0;transform:translateY(-40px)}to{opacity:1;transform:translateY(0)}}",
  slideLeft:
    "@keyframes sc-slideLeft{from{opacity:0;transform:translateX(60px)}to{opacity:1;transform:translateX(0)}}",
  slideRight:
    "@keyframes sc-slideRight{from{opacity:0;transform:translateX(-60px)}to{opacity:1;transform:translateX(0)}}",
  zoomIn:
    "@keyframes sc-zoomIn{from{opacity:0;transform:scale(0.6)}to{opacity:1;transform:scale(1)}}",
  typewriter: "@keyframes sc-typewriter{from{width:0}to{width:100%}}",
  blink: "@keyframes sc-blink{0%,100%{opacity:1}50%{opacity:0}}",
  bounce:
    "@keyframes sc-bounce{0%,100%{transform:translateY(0)}40%{transform:translateY(-18px)}60%{transform:translateY(-9px)}}",
  pulse:
    "@keyframes sc-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.08)}}",
};

// ADD BEFORE buildTextAnimationCSS:
function buildMediaAnimationCSS(anim) {
  if (!anim || anim.type === "none" || !anim.type) return "";
  const dur = anim.duration || 1;
  const delay = anim.delay || 0;
  const iter = anim.loop ? "infinite" : "1";
  const fill = anim.loop ? "none" : "forwards";
  const map = {
    fadeIn: `animation:sc-fadeIn ${dur}s ${delay}s ${iter} ${fill} ease;`,
    zoomIn: `animation:sc-zoomIn ${dur}s ${delay}s ${iter} ${fill} ease;`,
    slideUp: `animation:sc-slideUp ${dur}s ${delay}s ${iter} ${fill} ease;`,
    slideDown: `animation:sc-slideDown ${dur}s ${delay}s ${iter} ${fill} ease;`,
    slideLeft: `animation:sc-slideLeft ${dur}s ${delay}s ${iter} ${fill} ease;`,
    slideRight: `animation:sc-slideRight ${dur}s ${delay}s ${iter} ${fill} ease;`,
    pulse: `animation:sc-pulse ${dur}s ${delay}s ${iter} ease;`,
    blink: `animation:sc-blink ${dur}s ${delay}s ${iter} ease;`,
  };
  return map[anim.type] || "";
}
function buildTextAnimationCSS(anim) {
  if (!anim || anim.type === "none" || !anim.type) return "";
  const dur = anim.duration || 1;
  const delay = anim.delay || 0;
  const iter = anim.loop ? "infinite" : "1";
  const fill = anim.loop ? "none" : "forwards";
  const map = {
    fadeIn: `animation:sc-fadeIn ${dur}s ${delay}s ${iter} ${fill} ease;`,
    slideUp: `animation:sc-slideUp ${dur}s ${delay}s ${iter} ${fill} ease;`,
    slideDown: `animation:sc-slideDown ${dur}s ${delay}s ${iter} ${fill} ease;`,
    slideLeft: `animation:sc-slideLeft ${dur}s ${delay}s ${iter} ${fill} ease;`,
    slideRight: `animation:sc-slideRight ${dur}s ${delay}s ${iter} ${fill} ease;`,
    zoomIn: `animation:sc-zoomIn ${dur}s ${delay}s ${iter} ${fill} ease;`,
    typewriter: `overflow:hidden;white-space:nowrap;animation:sc-typewriter ${dur}s ${delay}s steps(40,end) ${iter} ${fill};`,
    blink: `animation:sc-blink ${dur}s ${delay}s ${iter} ease;`,
    bounce: `animation:sc-bounce ${dur}s ${delay}s ${iter} ease;`,
    pulse: `animation:sc-pulse ${dur}s ${delay}s ${iter} ease;`,
  };
  return map[anim.type] || "";
}

// REPLACE WITH:
function buildAnimationKeyframes(textLayers, panels) {
  const fromLayers = (textLayers || []).map((t) => t.animation?.type);
  const fromPanels = Object.values(panels || {})
    .filter((p) => p?.mode === "text")
    .map((p) => p.textAnimation?.type);
  const fromMedia = Object.values(panels || {})
    .filter((p) => p?.mode !== "text")
    .map((p) => p.mediaAnimation?.type);
  const types = [
    ...new Set(
      [...fromLayers, ...fromPanels, ...fromMedia].filter(
        (t) => t && t !== "none",
      ),
    ),
  ];
  return types
    .map((t) => ANIM_KEYFRAMES[t] || "")
    .filter(Boolean)
    .join("\n    ");
}

// ─── Font loading ─────────────────────────────────────────────────────────────

function buildFontImports(textLayers, panels) {
  const families = new Set();
  (textLayers || []).forEach((t) => {
    if (t.fontFamily) families.add(t.fontFamily);
  });
  Object.values(panels || {}).forEach((p) => {
    if (p?.mode === "text" && p.textFontFamily) families.add(p.textFontFamily);
  });
  if (!families.size) return "";

  const known = [...families].filter((f) => !!getFontMeta(f));
  if (!known.length) return "";

  const url = buildGoogleFontsUrl(known);
  if (!url) return "";

  return `<link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="${url}" rel="stylesheet">`;
}

// ─── Video-kick script (restored from pre-audit version) ─────────────────────
//
// Solves the three common signage WebView blank-video failure modes:
//   1. Autoplay attribute ignored — fix: explicit JS .play() with retry.
//   2. preload="auto" ignored / metadata never loads — fix: explicit .load().
//   3. Decoder fails silently on first attempt — fix: retry on error event.
//
// Only emitted if at least one panel actually contains a video, so we don't
// bloat HTML for image-only signage.
// REPLACE WITH:
const VIDEO_KICK_SCRIPT = `
<script>
(function () {
  // FIX: call v.load() before v.play() — Android WebView requires this when
  // src is set as an HTML attribute. Without load(), the decoder never starts
  // and play() resolves immediately but renders nothing.
  // kickPlay: resume playback WITHOUT tearing down the decoder. Safe to call
  // often — it never calls v.load(). Used for stalls and the periodic watchdog.
  function kickPlay(v) {
    var p = v.play();
    if (p && p.catch) {
      p.catch(function () {
        setTimeout(function () {
          var r = v.play();
          if (r && r.catch) r.catch(function () {});
        }, 1200);
      });
    }
  }

  // startVideo: ONE-TIME full (re)initialisation. Calls v.load(), which on
  // Android WebView is required to actually start the decoder when src is an
  // attribute — but load() also REBUILDS the codec, so it must NOT be called
  // on every stall. On weak SoCs (e.g. Qualcomm/Adreno) a struggling, frame-
  // dropping video fires "stalled" constantly; calling load() each time tore
  // the decoder down and back up in a loop (renderFps collapses, screen looks
  // blank). So load() now happens only here and in the rate-limited hardReset.
  function startVideo(v) {
    v.muted        = true;
    v.defaultMuted = true;
    v.loop         = true;
    v.playsInline  = true;
    v.setAttribute("playsinline", "");
    v.setAttribute("webkit-playsinline", "");
    v.setAttribute("muted", "");
    v.load();
    kickPlay(v);
  }

  // hardReset: a real decoder rebuild, but rate-limited so it can never become
  // the churn loop described above. At most once per 20s and 3 times total per
  // video; after that we stop reloading and just keep nudging play().
  function makeHardReset(v) {
    var last = 0, count = 0;
    return function () {
      var now = Date.now();
      if (count >= 3 || (now - last) < 20000) { kickPlay(v); return; }
      last = now; count++;
      startVideo(v);
    };
  }

  function initVideos() {
    // SC_SHOW is called by the player app at syncAt — but call it here too
    // as a safety net for video content in case onLoadEnd injection is slow
    if (typeof window.SC_SHOW === 'function') window.SC_SHOW();
    var vids = document.querySelectorAll("video");
    for (var i = 0; i < vids.length; i++) {
      (function (v) {
        var hardReset = makeHardReset(v);
        startVideo(v);
        v.addEventListener("canplay", function () {
          if (v.paused) kickPlay(v);
        });
        // Stall: just resume — do NOT reload (no decoder teardown).
        v.addEventListener("stalled", function () { kickPlay(v); });
        v.addEventListener("waiting", function () { kickPlay(v); });
        // Genuine error: rate-limited hard reset only.
        v.addEventListener("error", function () {
          console.warn("[signage] video error code:", v.error && v.error.code, v.currentSrc);
          hardReset();
        });
      })(vids[i]);
    }
  }

  // Watchdog: nudge any paused video every 3 seconds (handles post-resume
  // blank). play() only — never load() — so it cannot cause codec churn.
  setInterval(function () {
    var vids = document.querySelectorAll("video");
    for (var i = 0; i < vids.length; i++) {
      if (vids[i].paused && !vids[i].ended) {
        kickPlay(vids[i]);
      }
    }
  }, 3000);

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initVideos);
  } else {
    initVideos();
  }
})();
</script>`;

// ─── Main export ──────────────────────────────────────────────────────────────

export async function generateExportZip(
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
  },
) {
  const zip = new JSZip();
  const folderName = sanitizeFilename(projectName);
  const projectFolder = zip.folder(folderName);
  const assetsFolder = projectFolder.folder("assets");

  // Save asset files using stable, predictable names.
  const assetNames = {};
  for (const [id, p] of Object.entries(panels)) {
    if (p.file && p.mode !== "text") {
      const ext = (p.file.name.split(".").pop() || "bin").toLowerCase();
      const safeId = id.replace(/[^a-z0-9_\-]/gi, "-");
      assetNames[id] = `${safeId}.${ext}`;
      assetsFolder.file(assetNames[id], p.file);
    }
  }

  const treeHTML = buildTreeHTML(
    divisionTree,
    panels,
    assetNames,
    canvasW,
    canvasH,
  );
  const textHTML = buildTextLayersHTML(textLayers, canvasW, canvasH);
  const fontsHTML = buildFontImports(textLayers, panels);
  const animKF = buildAnimationKeyframes(textLayers, panels);

  // Embed the video-kick script only if at least one panel has a video.
  const hasVideos = Object.values(panels).some(
    (p) => p?.type === "video" && p?.mode !== "text",
  );

  // ─── Rotation policy ──────────────────────────────────────────────────────
  // `rotationDeg` is PREVIEW-ONLY metadata. The editor uses it to visualize
  // what the design will look like on a physically-rotated screen. The
  // EXPORTED HTML always renders at the user-chosen design dimensions —
  // because the user physically rotates the screen hardware themselves, the
  // HTML does NOT need to rotate. The signage player just renders at the
  // screen's native resolution and the hardware rotation does the rest.
  //
  // We record the rotation value in meta tags so external tools can read it
  // if they need to, but the document itself never rotates.
  const deg = (((rotationDeg || 0) % 360) + 360) % 360;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=${canvasW}, height=${canvasH}, initial-scale=1.0, user-scalable=no" />
  <meta name="sc-design-width" content="${canvasW}" />
  <meta name="sc-design-height" content="${canvasH}" />
  <meta name="sc-physical-rotation" content="${deg}" />
  <title>${escapeAttr(projectName)}</title>
  ${fontsHTML}
  <style>
    *, *::before, *::after { margin:0; padding:0; box-sizing:border-box; }
    html, body {
      width: 100vw;
      height: 100vh;
      overflow: hidden;
      background: #000;
    }
    .sc-canvas {
      position: absolute;
      top: 50%;
      left: 50%;
      width: ${canvasW}px;
      height: ${canvasH}px;
      transform-origin: top left;
      transform: translate(-50%, -50%) scale(var(--sc-scale, 1));
      overflow: hidden;
    }
    ${animKF}
  </style>
</head>
<body>
  <div class="sc-canvas" data-physical-rotation="${deg}">
    ${treeHTML}
    ${textHTML}
  </div>
    <script>
    (function(){
      var W=${canvasW}, H=${canvasH};
      function fit(){ var s=Math.min(window.innerWidth/W, window.innerHeight/H); document.querySelector('.sc-canvas').style.setProperty('--sc-scale',s); }
      fit(); window.addEventListener('resize', fit);
    })();
  </script>
  ${hasVideos ? VIDEO_KICK_SCRIPT : ""}
</body>
</html>`;

  projectFolder.file("index.html", html);

  const blob = await zip.generateAsync({ type: "blob" });

  // Direct download only — NO server/DB storage. (Designs are stored only via
  // the editor's "Save to Designs" action, never by the ZIP button.)
  saveAs(blob, `${folderName}.zip`);
}

// Named exports so generateVideoWallZips can reuse the same builders
export {
  buildTreeHTML,
  buildTextLayersHTML,
  buildFontImports,
  buildAnimationKeyframes,
  VIDEO_KICK_SCRIPT,
};

export const TEXT_ANIMATION_OPTIONS = [
  { val: "none", label: "None" },
  { val: "fadeIn", label: "Fade In" },
  { val: "slideUp", label: "Slide Up" },
  { val: "slideDown", label: "Slide Down" },
  { val: "slideLeft", label: "Slide Left" },
  { val: "slideRight", label: "Slide Right" },
  { val: "zoomIn", label: "Zoom In" },
  { val: "typewriter", label: "Typewriter" },
  { val: "blink", label: "Blink" },
  { val: "bounce", label: "Bounce" },
  { val: "pulse", label: "Pulse" },
];
export const IMAGE_ANIMATION_OPTIONS = [
  { val: "none", label: "None" },
  { val: "fadeIn", label: "Fade In" },
  { val: "zoomIn", label: "Zoom In" },
  { val: "slideUp", label: "Slide Up" },
  { val: "slideDown", label: "Slide Down" },
  { val: "slideLeft", label: "Slide Left" },
  { val: "slideRight", label: "Slide Right" },
  { val: "pulse", label: "Pulse" },
  { val: "blink", label: "Blink" },
];
