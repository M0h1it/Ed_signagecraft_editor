// src/util/syncAsset.js
// The ONE global sync asset (image or video), set by the operator — NOT by end
// users. Drop a single file into  uploads/sync/  and it becomes the locked first
// item of EVERY playlist (drives the shared loop). Replace the file to change it.
// Optional: name it "sync.<ext>" to make it the chosen one if several files exist.
const fs = require('fs');
const path = require('path');
const { probeDuration } = require('./transcode');

const SYNC_DIR = path.join(__dirname, '..', '..', 'uploads', 'sync');
const IMG_EXT = /\.(jpg|jpeg|png|gif|webp|bmp)$/i;
const VID_EXT = /\.(mp4|webm|mov|m4v|ogv|ogg)$/i;
// How long a sync IMAGE shows before the loop advances (seconds).
const IMAGE_SECONDS = Math.max(1, parseInt(process.env.SYNC_IMAGE_SECONDS, 10) || 10);

let cache = null; // { file, mtimeMs, type, duration }

function pickFile() {
  let entries;
  try { entries = fs.readdirSync(SYNC_DIR); } catch (e) { return null; } // folder absent = no sync asset
  const media = entries
    .filter((n) => !n.startsWith('.') && (IMG_EXT.test(n) || VID_EXT.test(n)))
    .sort((a, b) => {
      // prefer a file literally named sync.* , then alphabetical (deterministic)
      const ar = /^sync\./i.test(a) ? 0 : 1, br = /^sync\./i.test(b) ? 0 : 1;
      return ar - br || a.localeCompare(b);
    });
  return media.length ? media[0] : null;
}

// Returns { filename, type:'video'|'image', duration, url } or null if none set.
function getSyncAsset(baseUrl) {
  const file = pickFile();
  if (!file) { cache = null; return null; }
  const full = path.join(SYNC_DIR, file);
  let mtimeMs = 0;
  try { mtimeMs = fs.statSync(full).mtimeMs; } catch (e) {}
  if (!cache || cache.file !== file || cache.mtimeMs !== mtimeMs) {
    const type = VID_EXT.test(file) ? 'video' : 'image';
    const duration = type === 'video' ? (probeDuration(full) || 0) : IMAGE_SECONDS;
    cache = { file, mtimeMs, type, duration };
  }
  return {
    filename: file,
    type: cache.type,
    duration: cache.duration,
    url: `${baseUrl}/uploads/sync/${encodeURIComponent(file)}`,
  };
}

module.exports = { getSyncAsset, SYNC_DIR };