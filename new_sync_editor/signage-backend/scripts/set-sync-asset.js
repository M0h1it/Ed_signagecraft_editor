// scripts/set-sync-asset.js
// Install the ONE global sync asset (image or video) used as the locked first
// item of every playlist. Videos are transcoded to Baseline H.264 so cheap
// Android screens can decode them; images are copied as-is.
//
// Usage (from the backend folder):
//   node scripts/set-sync-asset.js /path/to/sync.mp4
//   node scripts/set-sync-asset.js /path/to/sync.jpg
//
const fs = require('fs');
const path = require('path');
const { makeCompatible } = require('../src/util/transcode');
const { SYNC_DIR } = require('../src/util/syncAsset');

const IMG_EXT = /\.(jpg|jpeg|png|gif|webp|bmp)$/i;
const VID_EXT = /\.(mp4|webm|mov|m4v|ogv|ogg)$/i;

(function main() {
  const src = process.argv[2];
  if (!src) { console.error('Usage: node scripts/set-sync-asset.js <file>'); process.exit(1); }
  if (!fs.existsSync(src)) { console.error('File not found:', src); process.exit(1); }
  const ext = path.extname(src).toLowerCase();
  const isVideo = VID_EXT.test(ext);
  const isImage = IMG_EXT.test(ext);
  if (!isVideo && !isImage) { console.error('Unsupported type. Use an image or video.'); process.exit(1); }

  fs.mkdirSync(SYNC_DIR, { recursive: true });
  // Clear any previous sync media (keep README / dotfiles).
  for (const f of fs.readdirSync(SYNC_DIR)) {
    if (!f.startsWith('.') && (IMG_EXT.test(f) || VID_EXT.test(f))) {
      try { fs.unlinkSync(path.join(SYNC_DIR, f)); } catch (e) {}
    }
  }

  const destName = 'sync' + (isVideo ? ext : ext);
  const dest = path.join(SYNC_DIR, destName);
  fs.copyFileSync(src, dest);
  console.log('Installed', dest);

  if (isVideo) {
    const r = makeCompatible(SYNC_DIR, destName);
    if (r.transcoded) console.log('Transcoded to', r.filename, '(Baseline H.264)');
    else console.log('Kept original (ffmpeg missing or already compatible).');
  }
  console.log('Done. It is now the first item in every playlist. Screens update on next check-in.');
})();