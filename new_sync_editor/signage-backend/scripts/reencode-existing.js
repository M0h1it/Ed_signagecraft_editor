// scripts/reencode-existing.js
// One-time fix for videos uploaded BEFORE transcoding existed. Re-encodes every
// video in the media table to baseline-compatible H.264 (<=1080p, 8-bit),
// updates its stored filename + duration. Safe to re-run; skips images.
//
// Usage (from the backend folder, with ffmpeg installed + on PATH):
//   node scripts/reencode-existing.js
//
const path = require("path");
const fs = require("fs");
const pool = require("../src/db");
const {
  ffmpegAvailable,
  makeCompatible,
  makeBundleCompatible,
  probeDuration,
} = require("../src/util/transcode");

const UPLOAD_DIR = path.join(__dirname, "..", "uploads");
const BUNDLES_DIR = path.join(UPLOAD_DIR, "bundles");

(async () => {
  if (!ffmpegAvailable()) {
    console.error("ffmpeg not found on PATH. Install it first, then re-run.");
    process.exit(1);
  }
  const [vids] = await pool.query(
    "SELECT id, filename FROM media WHERE type = 'video'",
  );
  console.log(`Found ${vids.length} video(s) to process.`);
  for (const v of vids) {
    process.stdout.write(`#${v.id} ${v.filename} … `);
    try {
      const r = makeCompatible(UPLOAD_DIR, v.filename);
      const dur = probeDuration(path.join(UPLOAD_DIR, r.filename));
      if (r.filename !== v.filename || dur) {
        await pool.query(
          "UPDATE media SET filename = ?, duration = ? WHERE id = ?",
          [r.filename, dur, v.id],
        );
      }
      console.log(
        r.transcoded
          ? `done -> ${r.filename} (${dur}s)`
          : `kept (ffmpeg failed?)`,
      );
    } catch (e) {
      console.log("ERROR", e.message);
    }
  }
  console.log(
    "All done. Re-publish/re-assign is NOT needed — playlists reference media by id.",
  );

  // Bundles: re-encode videos baked into published DESIGNS (the blank-wall-tile
  // fix). index.html references are rewritten in place if an extension changes.
  const [bundles] = await pool.query("SELECT id, folder FROM bundles");
  console.log(`\nFound ${bundles.length} design bundle(s) to process.`);
  for (const b of bundles) {
    process.stdout.write(`bundle #${b.id} ${b.folder} … `);
    const dir = path.join(BUNDLES_DIR, b.folder);
    if (!fs.existsSync(dir)) {
      console.log("missing folder, skipped");
      continue;
    }
    try {
      const r = makeBundleCompatible(dir);
      console.log(
        `done (videos: ${r.transcoded}${r.rewroteIndex ? ", index rewritten" : ""})`,
      );
    } catch (e) {
      console.log("ERROR", e.message);
    }
  }
  console.log(
    "\nBundles done. Designs already on screens update on the next poll (same URLs).",
  );
  process.exit(0);
})();
