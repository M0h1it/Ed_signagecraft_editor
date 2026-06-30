// src/util/transcode.js
// Normalizes uploaded videos to a universally-decodable format so cheap Android
// boxes can actually play them (fixes "playing but frozen frames"). Re-encodes
// to H.264 Baseline, 8-bit yuv420p, max 1080p, +faststart. Falls back to the
// original file if ffmpeg isn't installed or transcoding fails — never throws.
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

function ffmpegAvailable() {
  try {
    execFileSync("ffmpeg", ["-version"], { timeout: 5000, stdio: "ignore" });
    return true;
  } catch (e) {
    return false;
  }
}

function probeDuration(filePath) {
  try {
    const out = execFileSync(
      "ffprobe",
      [
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "default=noprint_wrappers=1:nokey=1",
        filePath,
      ],
      { timeout: 8000 },
    )
      .toString()
      .trim();
    const n = parseFloat(out);
    return isNaN(n) ? 0 : Math.round(n);
  } catch (e) {
    return 0;
  }
}

/**
 * Transcode `srcPath` to a compatible .mp4. Returns the FINAL filename to store
 * (may differ from input if the extension changed to .mp4). If ffmpeg is
 * missing/fails, returns the original filename unchanged.
 *
 * @param {string} dir       uploads dir
 * @param {string} filename  stored filename (e.g. "abc123.mov")
 * @returns {{ filename: string, transcoded: boolean }}
 */
function makeCompatible(dir, filename) {
  const src = path.join(dir, filename);
  if (!ffmpegAvailable()) return { filename, transcoded: false };

  const base = filename.replace(/\.[^.]+$/, "");
  const outName = base + ".mp4";
  const out = path.join(dir, outName);
  const tmp = out + ".tmp.mp4";

  try {
    execFileSync(
      "ffmpeg",
      [
        "-y",
        "-i",
        src,
        "-c:v",
        "libx264",
        "-profile:v",
        "baseline", // most compatible H.264 profile
        "-level",
        "4.0", // up to 1080p30
        "-pix_fmt",
        "yuv420p", // 8-bit (cheap decoders can't do 10-bit)
        // fit within 1920x1080, keep aspect, ensure even dimensions
        "-vf",
        "scale=1920:1080:force_original_aspect_ratio=decrease:force_divisible_by=2",
        "-r",
        "30",
        "-preset",
        "veryfast",
        "-b:v",
        "5M",
        "-maxrate",
        "5M",
        "-bufsize",
        "10M",
        "-c:a",
        "aac",
        "-b:a",
        "128k",
        "-movflags",
        "+faststart", // moov atom up front for instant start/seek
        tmp,
      ],
      { timeout: 600000, stdio: "ignore" },
    );

    if (fs.existsSync(tmp) && fs.statSync(tmp).size > 0) {
      // Replace: remove the original, put the .mp4 in place.
      try {
        if (path.join(dir, filename) !== out && fs.existsSync(src))
          fs.unlinkSync(src);
      } catch (e) {}
      fs.renameSync(tmp, out);
      return { filename: outName, transcoded: true };
    }
  } catch (e) {
    try {
      if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
    } catch (_) {}
  }
  return { filename, transcoded: false };
}

// Transcode every video asset inside a published bundle directory to Baseline
// H.264 (same normalization as uploaded media), so a design's embedded video
// plays on cheap Android decoders. If a transcode changes a file's extension
// (e.g. .webm/.mov -> .mp4), the reference in index.html is rewritten to match.
// Idempotent (.mp4 in -> .mp4 out, same name) and never throws.
function makeBundleCompatible(bundleDir) {
  const result = { transcoded: 0, rewroteIndex: false };
  if (!ffmpegAvailable()) return result;

  const VIDEO_EXT = /\.(mp4|webm|mov|m4v|ogv|ogg|avi|mkv|3gp|3gpp)$/i;
  const indexPath = path.join(bundleDir, "index.html");
  let html = null;

  // Collect video assets (recursively, relative to the bundle root).
  const vids = [];
  (function walk(dir, rel) {
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (e) {
      return;
    }
    for (const e of entries) {
      const childRel = rel ? rel + "/" + e.name : e.name;
      if (e.isDirectory()) walk(path.join(dir, e.name), childRel);
      else if (VIDEO_EXT.test(e.name)) vids.push(childRel);
    }
  })(bundleDir, "");

  for (const rel of vids) {
    const full = path.join(bundleDir, rel);
    let r;
    try {
      r = makeCompatible(path.dirname(full), path.basename(full));
    } catch (e) {
      continue;
    }
    if (r && r.transcoded) result.transcoded++;
    if (r && r.filename && r.filename !== path.basename(rel)) {
      if (html == null) {
        try {
          html = fs.readFileSync(indexPath, "utf8");
        } catch (e) {
          html = "";
        }
      }
      const dir = path.dirname(rel);
      const newRel = (dir === "." ? "" : dir + "/") + r.filename;
      html = html.split(rel).join(newRel);
    }
  }
  if (html != null && html !== "") {
    // Every bundle video is mp4 now — correct any stale <source type="…">.
    html = html.replace(
      /type="video\/(webm|quicktime|ogg|x-matroska|avi|3gpp|x-m4v)"/gi,
      'type="video/mp4"',
    );
    try {
      fs.writeFileSync(indexPath, html);
      result.rewroteIndex = true;
    } catch (e) {}
  }
  return result;
}

module.exports = {
  ffmpegAvailable,
  probeDuration,
  makeCompatible,
  makeBundleCompatible,
};
